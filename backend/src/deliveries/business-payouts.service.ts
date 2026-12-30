import { randomBytes } from 'crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { keepAlive } from '../common/utils/background.util';
import { DeliveryBusiness, DeliveryBusinessDocument } from './delivery-business.schema';
import { DeliveryOrder, DeliveryOrderDocument } from './delivery-order.schema';
import { businessFee, goodsToCollect, goodsToSend } from './order-money';
import { PaystackService, PaystackUnreachableError } from './paystack.service';
import { PushService } from './push.service';

type OrderSource = DeliveryOrder & { createdAt?: Date; updatedAt?: Date };
type BusinessSource = DeliveryBusiness & { createdAt?: Date };

const round = (n: number) => Math.round(n * 100) / 100;
const sum = (list: OrderSource[]) => round(list.reduce((n, o) => n + goodsToSend(o), 0));
/** Ask Paystack about a payout still "on its way" after this long. */
const RECHECK_AFTER_MS = 10 * 60_000;

/** Goods money Parcela holds for this business: paid by the customer, not cancelled, not yet sent. */
const isOwed = (o: OrderSource) =>
  goodsToCollect(o) > 0 && o.paymentStatus === 'paid' && o.status !== 'cancelled' && !o.goodsPayout;

/**
 * "One payment" businesses: the customer paid goods + delivery to Parcela, so
 * Parcela sends the goods money on to the business as soon as the customer has
 * paid in full (a daily run retries anything missed, and the team can press
 * Pay now). Each order is marked pending, then paid, so nothing
 * is sent twice.
 */
@Injectable()
export class BusinessPayoutsService {
  private readonly logger = new Logger(BusinessPayoutsService.name);

  constructor(
    @InjectModel(DeliveryOrder.name) private readonly orders: Model<DeliveryOrderDocument>,
    @InjectModel(DeliveryBusiness.name) private readonly businesses: Model<DeliveryBusinessDocument>,
    private readonly paystack: PaystackService,
    private readonly push: PushService,
  ) {}

  private alert(title: string, body: string) {
    keepAlive(this.push.sendToAll({ title, body: body.slice(0, 140), url: '/platform/businesses' })).catch(() => undefined);
  }

  private goodsOrders() {
    return this.orders.find({ collectGoods: true }).lean<OrderSource[]>();
  }

  private static hasPayout(b: BusinessSource) {
    return Boolean(b.payoutMethod && b.payoutNetwork && b.payoutNumber && b.payoutName);
  }

  /** What every "one payment" business is owed, for the Businesses page. */
  async summary() {
    const [orders, businesses] = await Promise.all([
      this.goodsOrders(),
      this.businesses.find().lean<BusinessSource[]>(),
    ]);
    return businesses
      .filter((b) => b.paymentMode === 'one-payment' || orders.some((o) => o.businessId === b.businessId))
      .map((b) => {
        const mine = orders.filter((o) => o.businessId === b.businessId);
        const paid = mine.filter((o) => o.goodsPayout === 'paid');
        const lastPaid = paid.reduce<Date | null>((d, o) => (o.goodsPaidAt && (!d || o.goodsPaidAt > d) ? o.goodsPaidAt : d), null);
        return {
          businessId: b.businessId,
          name: b.name,
          paymentMode: b.paymentMode ?? 'fee-only',
          payoutReady: BusinessPayoutsService.hasPayout(b),
          owed: sum(mine.filter(isOwed)),
          owedOrders: mine.filter(isOwed).length,
          pending: sum(mine.filter((o) => o.goodsPayout === 'pending')),
          // The customer hasn't paid yet: sent as soon as they do.
          waiting: sum(mine.filter((o) => o.paymentStatus !== 'paid' && o.status !== 'cancelled')),
          paidTotal: sum(paid),
          lastPaidAt: lastPaid ? new Date(lastPaid).toISOString() : null,
        };
      });
  }

  /** One business's goods orders, newest first. */
  async ordersOf(businessId: string) {
    const rows = (await this.orders.find({ businessId }).lean<OrderSource[]>())
      .filter((o) => goodsToCollect(o) > 0)
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
      .slice(0, 80);
    return rows.map((o) => ({
      id: o.orderId,
      reference: o.reference,
      customerName: o.customerName,
      goodsAmount: goodsToCollect(o),
      fee: o.goodsFee ?? 0,
      status: o.status,
      paymentStatus: o.paymentStatus,
      payout: isOwed(o) ? 'owed' : (o.goodsPayout ?? 'not-yet'),
      paidAt: o.goodsPaidAt ? new Date(o.goodsPaidAt).toISOString() : null,
      createdAt: new Date(o.createdAt ?? Date.now()).toISOString(),
    }));
  }

  private async business(businessId: string) {
    const b = await this.businesses.findOne({ businessId }).lean<BusinessSource | null>();
    if (!b) throw new NotFoundException('Business not found.');
    return b;
  }

  /** Paystack's saved recipient for the business's MoMo or bank account. */
  private async recipientFor(b: BusinessSource) {
    const saved = this.paystack.readCode(b.payoutRecipient);
    if (saved) return saved;
    const code =
      b.payoutMethod === 'bank'
        ? await this.paystack.createBankRecipient({ name: b.payoutName!, number: b.payoutNumber!, bankCode: b.payoutNetwork! })
        : await this.paystack.createRecipient({ name: b.payoutName!, number: b.payoutNumber!, network: b.payoutNetwork! });
    await this.businesses.updateOne({ businessId: b.businessId }, { $set: { payoutRecipient: this.paystack.tagCode(code) } });
    return code;
  }

  /**
   * Claims owed orders for one payout: each order is marked only if it is still
   * unclaimed at that moment, so two payouts running at once can't both take it.
   */
  private async claim(orders: OrderSource[], set: Record<string, unknown>) {
    const claimed: OrderSource[] = [];
    for (const o of orders) {
      const r = await this.orders.updateOne(
        { orderId: o.orderId, paymentStatus: 'paid', goodsPayout: { $exists: false } },
        { $set: set },
      );
      if (r.modifiedCount === 1) claimed.push(o);
    }
    return claimed;
  }

  private async settle(reference: string, result: 'paid' | 'failed') {
    const rows = await this.orders.find({ goodsPayoutRef: reference }).lean<OrderSource[]>();
    for (const o of rows.filter((r) => r.goodsPayout === 'pending')) {
      await this.orders.updateOne(
        { orderId: o.orderId },
        result === 'paid'
          ? { $set: { goodsPayout: 'paid', goodsPaidAt: new Date() } }
          : // Back to owed, so it is sent again on the next run.
            { $unset: { goodsPayout: 1, goodsPayoutRef: 1 } },
      );
    }
    return rows;
  }

  /** Sends what a business is owed to its MoMo or bank now, through Paystack. */
  async payBusiness(businessId: string, by: string) {
    if (!this.paystack.enabled) {
      throw new BadRequestException('Paystack is not set up yet. Send the money by hand, then press Mark paid.');
    }
    const b = await this.business(businessId);
    if (!BusinessPayoutsService.hasPayout(b)) {
      throw new BadRequestException(`Add ${b.name}'s MoMo or bank details first.`);
    }
    const candidates = (await this.orders.find({ businessId }).lean<OrderSource[]>()).filter(isOwed);
    if (!candidates.length) return { sent: false, amount: 0, message: 'Nothing to send.' };

    const recipient = await this.recipientFor(b);
    const reference = `biz-${b.businessId.slice(0, 8)}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
    // Claim first, so a second run (another server, the 5pm job, Pay now) can't send the same money.
    const owed = await this.claim(candidates, { goodsPayout: 'pending', goodsPayoutRef: reference });
    const amount = sum(owed);
    if (!owed.length || amount <= 0) return { sent: false, amount: 0, message: 'Nothing to send.' };
    try {
      const t = await this.paystack.transfer({
        recipient,
        amount,
        reference,
        reason: `Parcela: goods money for ${owed.length} order${owed.length > 1 ? 's' : ''}`,
      });
      if (t.status === 'success') await this.settle(reference, 'paid');
      if (t.status === 'failed') {
        await this.settle(reference, 'failed');
        throw new BadRequestException('Paystack could not send it. Check the business payout details.');
      }
      if (t.status === 'otp') {
        this.alert('Payout needs OTP', `Paystack wants an OTP for ${b.name}'s payout. Turn off transfer OTP in Paystack settings.`);
      }
      this.logger.log(`Goods payout ${reference} to ${b.name}: GHS ${amount} (${t.status}) by ${by}`);
      return { sent: true, amount, reference, message: t.status === 'success' ? 'Sent.' : 'On its way.' };
    } catch (err) {
      // No answer from Paystack: it may have gone through, so keep it pending and check later.
      if (err instanceof PaystackUnreachableError) {
        this.alert('Payout not confirmed', `${b.name}: GHS ${amount}. Paystack did not answer; we'll check again.`);
        return { sent: true, amount, reference, message: 'Paystack did not answer. We will check again.' };
      }
      await this.settle(reference, 'failed');
      throw err;
    }
  }

  /**
   * Paystack split for an online payment: the business's subaccount (made once) and
   * Parcela's part. Null when it can't be used; Parcela then sends the goods money itself.
   */
  async splitFor(order: { businessId?: string; price?: number; goodsAmount?: number; collectGoods?: boolean }) {
    if (!this.paystack.enabled || !order.businessId || !order.price) return null;
    const b = await this.businesses.findOne({ businessId: order.businessId }).lean<BusinessSource | null>();
    if (!b || b.paymentMode !== 'one-payment' || !BusinessPayoutsService.hasPayout(b)) return null;
    let subaccount = this.paystack.readCode(b.paystackSubaccount);
    if (!subaccount) {
      try {
        subaccount = await this.paystack.createSubaccount({
          businessName: b.name,
          method: b.payoutMethod === 'bank' ? 'bank' : 'momo',
          network: b.payoutNetwork!,
          number: b.payoutNumber!.replace(/\s+/g, ''),
          phone: b.phone,
        });
        await this.businesses.updateOne({ businessId: b.businessId }, { $set: { paystackSubaccount: this.paystack.tagCode(subaccount) } });
      } catch (err) {
        this.logger.warn(`Subaccount for ${b.name}: ${String(err)}`);
        this.alert('Paystack split not set up', `${b.name}: Paystack refused their payout details. Parcela will send their goods money instead.`);
        return null;
      }
    }
    return { subaccount, parcelaAmount: order.price, businessPaysFee: businessFee(order) > 0 };
  }

  /** The customer paid through a split link: Paystack already gave the business its goods money. */
  async markPaidBySplit(orderId: string, reference: string) {
    await this.orders.updateOne(
      { orderId, goodsPayout: { $exists: false } },
      { $set: { goodsPayout: 'paid', goodsPayoutRef: `split-${reference}`, goodsPaidAt: new Date() } },
    );
  }

  /**
   * The customer paid in full some other way (team marked it paid, rider took cash).
   * If a split link for this order was already paid, Paystack gave the business its
   * money: record that instead of sending it again. Otherwise Parcela sends it now.
   */
  afterCustomerPaid(order: { orderId: string; businessId?: string | null; paySplitRefs?: string[] }) {
    const run = async () => {
      for (const ref of order.paySplitRefs ?? []) {
        try {
          const tx = await this.paystack.verify(ref);
          if (tx.status === 'success') {
            await this.markPaidBySplit(order.orderId, ref);
            this.alert('Customer may have paid twice', `Order paid by split link ${ref} and also marked paid. Check if a refund is due.`);
            return;
          }
        } catch (err) {
          // Can't tell if the split link was paid: don't risk paying the business twice.
          this.alert('Business payout on hold', `Could not check split link ${ref}. Pay the business by hand once checked.`);
          this.logger.warn(`Split check ${ref}: ${String(err)}`);
          return;
        }
      }
      this.payWhenPaid(order.businessId);
    };
    keepAlive(run()).catch((err) => this.logger.warn(`After paid ${order.orderId}: ${String(err)}`));
  }

  /**
   * The customer just paid in full: send the business its goods money now.
   * Never throws; if it can't be sent, the team is told and the daily run tries again.
   */
  payWhenPaid(businessId: string | null | undefined) {
    if (!businessId || !this.paystack.enabled) return;
    const run = async () => {
      const b = await this.businesses.findOne({ businessId }).lean<BusinessSource | null>();
      if (!b) return;
      if (!BusinessPayoutsService.hasPayout(b)) {
        this.alert('Business payout waiting', `Add ${b.name}'s MoMo or bank details so we can send their goods money.`);
        return;
      }
      try {
        await this.payBusiness(businessId, 'customer paid');
      } catch (err) {
        this.alert('Business payout not sent', `${b.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    keepAlive(run()).catch((err) => this.logger.warn(`Instant payout ${businessId}: ${String(err)}`));
  }

  /** The team sent the money by hand (bank, MoMo): mark everything owed as paid. */
  async markPaidByHand(businessId: string, by: string) {
    const b = await this.business(businessId);
    const candidates = (await this.orders.find({ businessId }).lean<OrderSource[]>()).filter(isOwed);
    const reference = `manual-${Date.now().toString(36)}`;
    const owed = await this.claim(candidates, { goodsPayout: 'paid', goodsPayoutRef: reference, goodsPaidAt: new Date() });
    this.logger.log(`Goods for ${b.name} marked paid by hand by ${by}: GHS ${sum(owed)}`);
    return { amount: sum(owed), orders: owed.length };
  }

  /** Paystack's webhook: a business payout finished. */
  async transferResult(reference: string, result: 'done' | 'failed') {
    const rows = await this.settle(reference, result === 'done' ? 'paid' : 'failed');
    if (result === 'failed' && rows.length) {
      this.alert('Business payout failed', `Payout ${reference} failed. It will be tried again; check the business's details.`);
    }
  }

  /** Payouts still "on its way" after a while: ask Paystack how they ended. */
  private async recheckPending() {
    const pending = (await this.goodsOrders()).filter(
      (o) =>
        o.goodsPayout === 'pending' &&
        o.goodsPayoutRef?.startsWith('biz-') &&
        Date.now() - new Date(o.updatedAt ?? 0).getTime() > RECHECK_AFTER_MS,
    );
    for (const ref of new Set(pending.map((o) => o.goodsPayoutRef!))) {
      try {
        const t = await this.paystack.verifyTransfer(ref);
        if (t.status === 'success') await this.settle(ref, 'paid');
        else if (t.status === 'failed' || t.status === 'reversed') await this.settle(ref, 'failed');
      } catch (err) {
        if (!(err instanceof PaystackUnreachableError)) this.logger.warn(`Recheck ${ref}: ${String(err)}`);
      }
    }
  }

  /** Once a day: send every business what it is owed. */
  async runDaily() {
    if (!this.paystack.enabled) return { ran: false, reason: 'Paystack is not set up.' };
    await this.recheckPending();
    const results: Array<{ business: string; amount: number; ok: boolean; message: string }> = [];
    for (const row of await this.summary()) {
      if (row.owed <= 0) continue;
      if (!row.payoutReady) {
        results.push({ business: row.name, amount: row.owed, ok: false, message: 'No payout details' });
        continue;
      }
      try {
        const r = await this.payBusiness(row.businessId, 'daily');
        results.push({ business: row.name, amount: r.amount, ok: true, message: r.message });
      } catch (err) {
        results.push({ business: row.name, amount: row.owed, ok: false, message: String(err) });
      }
    }
    const failed = results.filter((r) => !r.ok);
    if (failed.length) {
      this.alert('Business payouts need you', failed.map((f) => `${f.business}: ${f.message}`).join('; '));
    }
    this.logger.log(`Daily business payouts: ${JSON.stringify(results)}`);
    return { ran: true, results };
  }
}
