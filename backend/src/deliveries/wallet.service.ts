import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BusinessPayoutsService } from './business-payouts.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomBytes, randomUUID } from 'crypto';
import { resolvePublicWebUrl } from '../config/public-web-url';
import { SmsService } from '../sms/sms.service';
import { keepAlive } from '../common/utils/background.util';
import { DeliveryOrder, DeliveryOrderDocument } from './delivery-order.schema';
import { DeliveryRider, DeliveryRiderDocument } from './delivery-rider.schema';
import { DeliverySettings, DeliverySettingsDocument } from './delivery-settings.schema';
import { PaystackService, PaystackUnreachableError } from './paystack.service';
import { amountDue, goodsToCollect } from './order-money';
import { PushService } from './push.service';
import { findRiderByPhone } from './rider-lookup';
import { phoneKey } from './rider-steps';
import {
  RiderWalletEntry,
  RiderWalletEntryDocument,
  type WalletEntryStatus,
  type WalletEntryType,
} from './wallet.schema';

/** Parcela's share of each delivery fee, in percent. The rider gets the rest. */
export const DEFAULT_COMMISSION = 10;
/** Smallest withdrawal, GHS. */
export const MIN_WITHDRAWAL = 10;
/** Automatic payouts send anything from this amount up (Paystack Ghana's smallest transfer is GHS 10). */
const MIN_AUTO_PAYOUT = 10;
/** Most cash a rider may hold for Parcela, GHS. */
export const CASH_LIMIT = 500;
/** Ask Paystack about a withdrawal still "being sent" after this long. */
const RECHECK_AFTER_MS = 2 * 60_000;

type RiderSource = DeliveryRider & { createdAt?: Date };
type OrderSource = DeliveryOrder & { createdAt?: Date; updatedAt?: Date };
type EntrySource = RiderWalletEntry & { createdAt?: Date; updatedAt?: Date };

const round = (n: number) => Math.round(n * 100) / 100;
const counts = (e: EntrySource) => e.status !== 'failed';
const isDuplicate = (err: unknown) => (err as { code?: number })?.code === 11000;
/** Only one withdrawal per rider can be in progress: this key is unique while it is. */
const openWithdrawalKey = (riderId: string) => `withdrawal-open:${riderId}`;

/**
 * Riders' wallets: 90% of each delivery fee in, cash held out, cash handed in,
 * withdrawals to MoMo out. Every change is a line in rider_wallet_entries.
 */
@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectModel(RiderWalletEntry.name) private readonly entries: Model<RiderWalletEntryDocument>,
    @InjectModel(DeliveryRider.name) private readonly riders: Model<DeliveryRiderDocument>,
    @InjectModel(DeliveryOrder.name) private readonly orders: Model<DeliveryOrderDocument>,
    @InjectModel(DeliverySettings.name) private readonly settings: Model<DeliverySettingsDocument>,
    private readonly paystack: PaystackService,
    private readonly sms: SmsService,
    private readonly push: PushService,
    private readonly businessPayouts: BusinessPayoutsService,
  ) {}

  /* ------------------------------ split ------------------------------ */

  async commissionPercent() {
    const row = await this.settings.findOne({ key: 'default' }).lean<DeliverySettings | null>();
    return row?.commissionPercent ?? DEFAULT_COMMISSION;
  }

  static split(price: number, commissionPercent: number) {
    const parcelaShare = round((price * commissionPercent) / 100);
    return { commissionPercent, parcelaShare, riderShare: round(price - parcelaShare) };
  }

  /* ------------------------------ ledger ------------------------------ */

  private async add(input: {
    key: string;
    riderId: string;
    type: WalletEntryType;
    amount: number;
    status?: WalletEntryStatus;
    orderId?: string;
    reference?: string;
    note?: string;
    paystackRef?: string;
    by?: string;
  }) {
    if (await this.entries.exists({ key: input.key })) return false;
    try {
      await this.entries.create({ entryId: randomUUID(), status: 'done', ...input, amount: round(input.amount) });
      return true;
    } catch (err) {
      // Two requests raced to add the same line: the unique key kept only one.
      if (isDuplicate(err)) return false;
      throw err;
    }
  }

  private riderByPhone(phone: string) {
    return findRiderByPhone<RiderSource>(this.riders, phone);
  }

  /** A withdrawal finished (sent or failed): free the rider to withdraw again. */
  private async settle(entryId: string, reference: string | undefined, status: 'done' | 'failed', extra: Record<string, unknown> = {}) {
    await this.entries.updateOne(
      { entryId },
      { $set: { status, key: `withdrawal:${reference ?? entryId}`, ...extra } },
    );
  }

  /** Withdrawals still "being sent" for a while: ask Paystack how they ended. */
  private async recheckPending(lines: EntrySource[]) {
    if (!this.paystack.enabled) return false;
    const stale = lines.filter(
      (e) =>
        e.type === 'withdrawal' &&
        e.status === 'pending' &&
        e.reference &&
        Date.now() - new Date(e.updatedAt ?? e.createdAt ?? 0).getTime() > RECHECK_AFTER_MS,
    );
    let changed = false;
    for (const e of stale) {
      try {
        const t = await this.paystack.verifyTransfer(e.reference!);
        if (t.status === 'success') await this.settle(e.entryId, e.reference, 'done', { paystackRef: t.transfer_code });
        else if (t.status === 'failed' || t.status === 'reversed') await this.settle(e.entryId, e.reference, 'failed');
        else continue; // still on its way
        changed = true;
      } catch (err) {
        // Paystack never received it (404 for our reference): safe to free the money.
        if (!(err instanceof PaystackUnreachableError) && /not found/i.test(String(err))) {
          await this.settle(e.entryId, e.reference, 'failed', { note: 'Not sent. Try again.' });
          changed = true;
        }
      }
    }
    return changed;
  }

  private async riderById(riderId: string) {
    const rider = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    if (!rider) throw new NotFoundException('Rider not found.');
    return rider;
  }

  private async linesOf(riderId: string) {
    const rows = await this.entries.find({ riderId }).lean<EntrySource[]>();
    return rows.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }

  private totals(lines: EntrySource[]) {
    const live = lines.filter(counts);
    const balance = round(live.reduce((s, e) => s + e.amount, 0));
    const weekAgo = Date.now() - 7 * 86_400_000;
    const earnedWeek = live
      .filter((e) => e.type === 'earning' && new Date(e.createdAt ?? 0).getTime() >= weekAgo)
      .reduce((s, e) => s + e.amount, 0);
    const pendingWithdrawals = -live
      .filter((e) => e.type === 'withdrawal' && e.status === 'pending')
      .reduce((s, e) => s + e.amount, 0);
    // Cash owed to Parcela: a negative wallet (cash collected is more than their earnings).
    const cashOwed = balance < 0 ? round(-balance) : 0;
    const total = (type: string, when: (e: EntrySource) => boolean = () => true) =>
      round(live.filter((e) => e.type === type && when(e)).reduce((s, e) => s + e.amount, 0));
    return {
      balance,
      // For the team's Revenue page: everything earned, sent to MoMo, and kept as cash.
      deliveries: live.filter((e) => e.type === 'earning').length,
      earnedTotal: total('earning'),
      paidOutTotal: -total('withdrawal', (e) => e.status === 'done'),
      cashCollected: -total('cash_held'),
      handedIn: total('cash_handin'),
      cashOwed,
      overCashLimit: cashOwed >= CASH_LIMIT,
      earnedThisWeek: round(earnedWeek),
      pendingWithdrawals: round(pendingWithdrawals),
      canWithdraw: balance >= MIN_WITHDRAWAL,
    };
  }

  private view(e: EntrySource) {
    return {
      id: e.entryId,
      type: e.type,
      amount: e.amount,
      status: e.status,
      reference: e.reference ?? null,
      note: e.note ?? null,
      by: e.by ?? null,
      at: new Date(e.createdAt ?? Date.now()).toISOString(),
    };
  }

  /* ------------------------------ deliveries ------------------------------ */

  /**
   * When a delivery is paid and the team confirmed it: 90% of the fee into the rider's
   * wallet. Cash they collected comes out straight away. Safe to call more than once.
   */
  /** Removes every wallet line tied to an order (used when a test order is deleted). Returns the total removed. */
  async forgetOrder(orderId: string) {
    const lines = await this.entries.find({ orderId }).lean<Array<{ amount: number; status: string }>>();
    await this.entries.deleteMany({ orderId });
    return lines.filter((l) => l.status !== 'failed').reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  }

  async creditDelivery(orderId: string) {
    const order = await this.orders.findOne({ orderId }).lean<OrderSource | null>();
    if (!order || order.status !== 'delivered' || !order.riderPhone) return;
    const rider = await this.riderByPhone(order.riderPhone);
    if (!rider) {
      this.logger.warn(`Delivered ${order.reference}: no rider account for ${order.riderName ?? 'rider'}, wallet not credited`);
      return;
    }
    const price = order.price ?? null;
    if (!price) {
      this.logger.warn(`Delivered ${order.reference}: no price set, wallet not credited yet`);
      return;
    }
    // Earnings only for paid deliveries; credited the moment the payment comes in.
    if (order.paymentStatus !== 'paid') {
      this.logger.log(`Delivered ${order.reference}: not paid yet, rider credited when it is`);
      return;
    }
    if (order.cashWithRider) {
      await this.add({
        key: `cash:${orderId}`,
        riderId: rider.riderId,
        type: 'cash_held',
        amount: -amountDue(order),
        orderId,
        reference: order.reference,
        note: goodsToCollect(order) ? 'Cash collected: goods + delivery' : 'Cash collected from the customer',
        by: 'system',
      });
    }
    // A rider's tap on Delivered is not enough: the team calls the customer and confirms first.
    if (!order.deliveryConfirmedAt) {
      this.logger.log(`Delivered ${order.reference}: rider credited when the team confirms it`);
      return;
    }
    let riderShare = order.riderShare;
    if (riderShare == null) {
      const split = WalletService.split(price, order.commissionPercent ?? (await this.commissionPercent()));
      await this.orders.updateOne({ orderId }, { $set: split });
      riderShare = split.riderShare;
    }
    await this.add({
      key: `earning:${orderId}`,
      riderId: rider.riderId,
      type: 'earning',
      amount: riderShare,
      orderId,
      reference: order.reference,
      note: `${order.pickupArea} → ${order.dropoffArea}`,
      by: 'system',
    });
    // Paid, delivered and confirmed: the rider's share goes to their MoMo now.
    await this.autoPayout(rider.riderId);
  }

  /** After the team confirmed a delivery: where the rider's share is now. */
  async payoutState(orderId: string): Promise<'waiting-payment' | 'owes-cash' | 'wallet' | 'sent'> {
    const line = await this.entries.findOne({ key: `earning:${orderId}` }).lean<EntrySource | null>();
    if (!line) return 'waiting-payment';
    const t = this.totals(await this.linesOf(line.riderId));
    return t.cashOwed > 0 ? 'owes-cash' : t.balance > 0 ? 'wallet' : 'sent';
  }

  /** The rider collected the fee in cash at the door. */
  async collectCash(rider: RiderSource, orderId: string) {
    const order = await this.orders.findOne({ orderId }).lean<OrderSource | null>();
    if (!order || !order.riderPhone || phoneKey(order.riderPhone) !== phoneKey(rider.phone)) {
      throw new NotFoundException('This order is not assigned to you.');
    }
    if (order.paymentStatus === 'paid') throw new BadRequestException('This order is already paid.');
    if (order.businessCollects) throw new BadRequestException('Nothing to collect: the customer already paid the business.');
    if (order.status !== 'picked_up' && order.status !== 'delivered') {
      throw new BadRequestException('Collect the cash when you hand over the parcel.');
    }
    const price = order.price;
    if (!price) throw new BadRequestException('Parcela has not set the price yet. Call Parcela.');
    // For "one payment" businesses the rider collects the goods money too.
    const due = amountDue(order);
    // Keep a split already saved on the order (Parcela's share may have changed since).
    const split =
      order.riderShare != null && order.commissionPercent != null
        ? { commissionPercent: order.commissionPercent, parcelaShare: order.parcelaShare, riderShare: order.riderShare }
        : WalletService.split(price, order.commissionPercent ?? (await this.commissionPercent()));
    // Only if still unpaid at this moment (a double tap or an online payment can't count twice).
    const saved = await this.orders.updateOne(
      { orderId, paymentStatus: { $ne: 'paid' } },
      {
        $set: {
          paymentStatus: 'paid',
          paymentMethod: 'cash',
          paidAt: new Date(),
          cashWithRider: true,
          ...split,
          updatedBy: `rider ${rider.code}`,
        },
      },
    );
    if (saved.modifiedCount !== 1) throw new BadRequestException('This order is already paid.');
    // The rider holds this cash from now on (counts toward the cash limit straight away).
    await this.add({
      key: `cash:${orderId}`,
      riderId: rider.riderId,
      type: 'cash_held',
      amount: -due,
      orderId,
      reference: order.reference,
      note: goodsToCollect(order) ? 'Cash collected: goods + delivery' : 'Cash collected from the customer',
      by: 'system',
    });
    keepAlive(
      this.sms.sendSms(order.customerPhone, `Parcela: cash payment of GHS ${due} recorded for order ${order.reference}. Thank you.`),
    ).catch(() => undefined);
    // The customer paid in full, so the business gets its goods money now.
    if (goodsToCollect(order) > 0) this.businessPayouts.afterCustomerPaid(order);
    await this.creditDelivery(orderId); // in case it was already marked delivered
    return { ok: true, amount: due };
  }

  /**
   * A pay-on-delivery order was marked delivered without "Got cash": the rider handed
   * the parcel over, so they took the money. Record it as cash they hold.
   * Only for orders agreed as pay on delivery: everyone else pays online, never the rider.
   */
  async cashAtDelivery(orderId: string) {
    const order = await this.orders.findOne({ orderId }).lean<OrderSource | null>();
    if (!order || order.paymentStatus === 'paid' || order.status !== 'delivered' || !order.riderPhone || !order.price) return;
    if (order.payChoice !== 'on-delivery' || order.payReference) return;
    const rider = await this.riderByPhone(order.riderPhone);
    if (!rider) return;
    await this.collectCash(rider, orderId).catch((err) => this.logger.warn(`Cash at delivery ${order.reference}: ${String(err)}`));
  }

  /**
   * Sends a rider everything in their wallet to their MoMo, by Paystack, with no one
   * pressing a button. Runs after each confirmed delivery, after a cash hand-in and once a
   * day. Nothing happens if Paystack is off, they have no MoMo, owe cash, or a payout
   * is already on its way (the next run picks it up).
   */
  async autoPayout(riderId: string) {
    if (!this.paystack.enabled) return;
    const rider = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    if (!rider || rider.status !== 'active' || !rider.momoNumber || !rider.momoNetwork) return;
    const t = this.totals(await this.linesOf(riderId));
    if (t.pendingWithdrawals > 0 || t.balance < MIN_AUTO_PAYOUT) return;
    try {
      await this.withdraw(rider, t.balance, true);
      this.logger.log(`Auto payout to ${rider.code}: GHS ${t.balance}`);
    } catch (err) {
      this.logger.warn(`Auto payout to ${rider.code} not sent: ${String(err)}`);
      this.alertTeam(
        `${rider.name} was not paid GHS ${t.balance}`,
        'Check that your Paystack balance has enough money. We try again at 5pm and after their next delivery.',
      );
    }
  }

  /** The team paid a rider by hand (Paystack off, or cash at the office): take it out of their wallet. */
  async recordManualPayout(riderId: string, amount: number, by: string) {
    const rider = await this.riderById(riderId);
    const value = round(amount);
    const t = this.totals(await this.linesOf(riderId));
    if (value <= 0 || value > t.balance) throw new BadRequestException(`Up to GHS ${t.balance.toFixed(2)} can be paid out.`);
    // Same one-at-a-time key as withdrawals, so a double click can't record it twice.
    const reference = `HAND-${rider.code}-${randomBytes(4).toString('hex')}`;
    const entryKey = openWithdrawalKey(riderId);
    const added = await this.add({
      key: entryKey,
      riderId,
      type: 'withdrawal',
      amount: -value,
      status: 'pending',
      reference,
      note: 'Paid by hand by the team',
      by,
    });
    if (!added) throw new BadRequestException('A payout to this rider is already in progress.');
    const entry = await this.entries.findOne({ key: entryKey }).lean<EntrySource | null>();
    if (entry) await this.settle(entry.entryId, reference, 'done', { by });
    return this.summary(riderId);
  }

  /** The daily run: every rider with money waiting gets it. */
  async autoPayoutAll() {
    if (!this.paystack.enabled) return { ran: false };
    const riders = await this.riders.find({ status: 'active' }, { riderId: 1 }).lean<Array<{ riderId: string }>>();
    for (const r of riders) await this.autoPayout(r.riderId);
    return { ran: true, riders: riders.length };
  }

  /* ------------------------------ rider ------------------------------ */

  async summary(riderId: string) {
    let lines = await this.linesOf(riderId);
    if (await this.recheckPending(lines)) lines = await this.linesOf(riderId);
    return {
      ...this.totals(lines),
      minWithdrawal: MIN_WITHDRAWAL,
      cashLimit: CASH_LIMIT,
      payoutsAutomatic: this.paystack.enabled,
      entries: lines.slice(0, 60).map((e) => this.view(e)),
    };
  }

  /** Sends money to the rider's verified MoMo (Paystack), or queues it for the team. */
  async withdraw(rider: RiderSource, amount: number, auto = false) {
    if (rider.status !== 'active') throw new BadRequestException('Your account is not active.');
    if (!rider.momoNumber || !rider.momoNetwork) throw new BadRequestException('Add your MoMo number first.');
    const value = round(amount);
    const min = auto ? MIN_AUTO_PAYOUT : MIN_WITHDRAWAL;
    if (value < min) throw new BadRequestException(`The smallest withdrawal is GHS ${min}.`);
    const before = this.totals(await this.linesOf(rider.riderId));
    if (before.balance < 0) throw new BadRequestException('Hand in the cash you owe first.');
    if (before.pendingWithdrawals > 0) throw new BadRequestException('Your last withdrawal is still being sent. Try again soon.');
    if (value > before.balance) throw new BadRequestException(`You can withdraw up to GHS ${before.balance.toFixed(2)}.`);

    // Take the money out first, under a key only one withdrawal can hold at a time.
    // Two taps at once: the second one fails here instead of paying twice.
    const reference = `WD-${rider.code}-${randomBytes(4).toString('hex')}`;
    const entryKey = openWithdrawalKey(rider.riderId);
    const added = await this.add({
      key: entryKey,
      riderId: rider.riderId,
      type: 'withdrawal',
      amount: -value,
      status: 'pending',
      reference,
      note: `${auto ? 'Paid automatically to' : 'To'} ${rider.momoNetwork} ${rider.momoNumber}`,
      by: auto ? 'auto' : `rider ${rider.code}`,
    });
    if (!added) throw new BadRequestException('Your last withdrawal is still being sent. Try again soon.');
    const entry = await this.entries.findOne({ key: entryKey }).lean<EntrySource | null>();
    if (!entry) throw new BadRequestException('Could not start the withdrawal. Try again.');
    // Check again with the withdrawal counted, in case something else changed the balance meanwhile.
    if (this.totals(await this.linesOf(rider.riderId)).balance < 0) {
      await this.settle(entry.entryId, reference, 'failed', { note: 'Not enough in your wallet.' });
      throw new BadRequestException(`You can withdraw up to GHS ${before.balance.toFixed(2)}.`);
    }

    if (!this.paystack.enabled) {
      this.logger.log(`Withdrawal ${reference} (GHS ${value}) waiting for the team to pay by hand`);
      return this.summary(rider.riderId);
    }
    try {
      let recipient = this.paystack.readCode(rider.paystackRecipient);
      if (!recipient || rider.paystackRecipientFor !== `${rider.momoNetwork}:${rider.momoNumber}`) {
        recipient = await this.paystack.createRecipient({ name: rider.name, number: rider.momoNumber, network: rider.momoNetwork });
        await this.riders.updateOne(
          { riderId: rider.riderId },
          { $set: { paystackRecipient: this.paystack.tagCode(recipient), paystackRecipientFor: `${rider.momoNetwork}:${rider.momoNumber}` } },
        );
      }
      const t = await this.paystack.transfer({ recipient, amount: value, reference, reason: `Parcela rider earnings ${rider.code}` });
      if (t.status === 'success' || t.status === 'failed') {
        await this.settle(entry.entryId, reference, t.status === 'success' ? 'done' : 'failed', { paystackRef: t.transfer_code });
      } else {
        await this.entries.updateOne({ entryId: entry.entryId }, { $set: { paystackRef: t.transfer_code } });
      }
      if (t.status === 'otp') {
        this.logger.warn(`Transfer ${reference} needs an OTP: turn off transfer OTP in Paystack`);
        this.alertTeam(`Withdrawal ${reference} is waiting`, 'Paystack wants an OTP. Turn off transfer OTP in Paystack, or pay it by hand.');
      }
    } catch (err) {
      if (err instanceof PaystackUnreachableError) {
        // We don't know if Paystack sent it. Keep it "being sent"; we ask Paystack again shortly.
        await this.entries.updateOne({ entryId: entry.entryId }, { $set: { note: `${entry.note ?? ''} · checking with Paystack`.trim() } });
        return this.summary(rider.riderId);
      }
      await this.settle(entry.entryId, reference, 'failed', { note: 'Paystack could not send it. Try again.' });
      throw err;
    }
    return this.summary(rider.riderId);
  }

  /** A Paystack link for the rider to hand in cash they owe. */
  async handInLink(rider: RiderSource, amount?: number) {
    const { cashOwed } = this.totals(await this.linesOf(rider.riderId));
    if (cashOwed <= 0) throw new BadRequestException('You have no cash to hand in.');
    // Never more than they owe: a hand-in can't be used to load money in and withdraw it.
    const value = round(Math.min(amount ?? cashOwed, cashOwed));
    if (value <= 0) throw new BadRequestException('You have no cash to hand in.');
    if (!this.paystack.enabled) throw new BadRequestException('Hand in at the Parcela office for now, or call Parcela.');
    const reference = `HI-${rider.code}-${randomBytes(4).toString('hex')}`;
    const link = await this.paystack.createPaymentLink({
      reference,
      amount: value,
      metadata: { kind: 'handin', riderId: rider.riderId },
      // MoMo only: no cards, so stolen cards can't be cashed out through the wallet.
      channels: ['mobile_money'],
      callbackUrl: `${resolvePublicWebUrl()}/ride`,
    });
    return { url: link.url, amount: value };
  }

  /** Cash handed in: from a Paystack payment, or recorded by the team at the office. */
  async recordHandIn(riderId: string, amount: number, reference: string, by: string) {
    await this.riderById(riderId);
    const added = await this.add({
      key: `handin:${reference}`,
      riderId,
      type: 'cash_handin',
      amount: round(amount),
      reference,
      note: by.startsWith('paystack') ? 'Handed in by MoMo' : 'Handed in at the office',
      by,
    });
    // Handing in may leave them with money to receive.
    if (added) await this.autoPayout(riderId);
    return { added };
  }

  /** Paystack told us how a transfer ended. */
  async transferResult(reference: string, result: 'done' | 'failed') {
    const entry = await this.entries.findOne({ type: 'withdrawal', reference }).lean<EntrySource | null>();
    if (!entry || entry.status !== 'pending') return;
    await this.settle(entry.entryId, reference, result);
    this.logger.log(`Withdrawal ${reference}: ${result}`);
  }

  /** A push to the team's dashboard, for money problems that need a person. */
  alertTeam(title: string, body: string) {
    keepAlive(this.push.sendToAll({ title, body: body.slice(0, 140), url: '/platform/riders' })).catch(() => undefined);
  }

  /* ------------------------------ team ------------------------------ */

  /** Every rider's wallet at a glance, for the Riders page. */
  async overview() {
    const [riders, lines] = await Promise.all([
      this.riders.find().lean<RiderSource[]>(),
      this.entries.find().lean<EntrySource[]>(),
    ]);
    const byRider = new Map<string, EntrySource[]>();
    for (const e of lines) {
      const list = byRider.get(e.riderId);
      if (list) list.push(e);
      else byRider.set(e.riderId, [e]);
    }
    return riders
      .filter((r) => byRider.has(r.riderId))
      .map((r) => ({ riderId: r.riderId, code: r.code, name: r.name, ...this.totals(byRider.get(r.riderId) ?? []) }));
  }

  async riderWallet(riderId: string) {
    await this.riderById(riderId);
    return this.summary(riderId);
  }

  /** The team paid a waiting withdrawal by hand, or it failed. */
  async settleWithdrawal(entryId: string, result: 'done' | 'failed', by: string) {
    const entry = await this.entries.findOne({ entryId }).lean<EntrySource | null>();
    if (!entry || entry.type !== 'withdrawal') throw new NotFoundException('Withdrawal not found.');
    if (entry.status !== 'pending') throw new BadRequestException('This withdrawal is already settled.');
    await this.settle(entryId, entry.reference, result, { by });
    return this.summary(entry.riderId);
  }
}
