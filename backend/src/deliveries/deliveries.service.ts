import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, HttpException } from '@nestjs/common';
import { BusinessPayoutsService } from './business-payouts.service';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomBytes, randomInt, randomUUID } from 'crypto';
import { keepAlive } from '../common/utils/background.util';
import { SmsService } from '../sms/sms.service';
import { HOME_CITY, matchCity } from './delivery-cities';
import { PushService } from './push.service';
import { phoneKey } from './rider-steps';
import type {
  AssignRiderDto,
  CreateDeliveryOrderDto,
  RecordPaymentDto,
} from './delivery-order.dto';
import { DeliverySettings, DeliverySettingsDocument } from './delivery-settings.schema';
import { DeliveryClaim, DeliveryClaimDocument } from './delivery-claim.schema';
import { DeliveryRider, DeliveryRiderDocument, isOnline } from './delivery-rider.schema';
import { DeliveryBusiness, DeliveryBusinessDocument } from './delivery-business.schema';
import { amountDue, businessFee, goodsToCollect } from './order-money';
import { postJson } from './website-check';
import { cleanPricing, priceFor, type DeliveryPricing } from './delivery-pricing';
import { ACCRA_COORDS, ACCRA_PICKUP, ACCRA_ZONES, CITY_PICKUP, ZONE_CITIES, zoneCityOfText, cleanBusy, cleanZonePrices, cleanZonesState, publicAccraZones, zonePriceFor, type AccraZonesState } from './accra-zones';
import {
  DeliveryOrder,
  DeliveryOrderDocument,
  type DeliveryStatus,
} from './delivery-order.schema';

/** How long a shop's booking waits for Paystack before it goes on without a payment page. */
const CHECKOUT_PAY_WAIT_MS = 8_000;
/** An unpaid order is checked with Paystack at most this often, and a page waits this long for the answer. */
const PAY_CHECK_EVERY_MS = 10_000;
const PAY_CHECK_WAIT_MS = 4_000;
/** The daily run looks at unpaid payment pages this far back. */
const PAY_CHECK_DAYS = 7;
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Parcela's share until the team sets its own on the Revenue page. */
import { DEFAULT_COMMISSION, WalletService } from './wallet.service';
import { PaystackService } from './paystack.service';

type DeliveryRowSource = DeliveryOrder & { createdAt?: Date; updatedAt?: Date };
type DeliveryRow = ReturnType<DeliveriesService['toRow']>;

const sortKeys = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const iso = (d?: Date | string) => (d ? new Date(d) : new Date()).toISOString();

/** Bookings anyone can make without a business key or a team login. */
const PUBLIC_SOURCES = new Set(['book', 'link']);
/** Public bookings allowed per hour across the whole site. */
const PUBLIC_BOOKINGS_PER_HOUR = Number(process.env.PUBLIC_BOOKINGS_PER_HOUR ?? 40);

/** A business name typed by the public, made safe to put in our SMS (no links, short). */
function safeName(name: string) {
  const cleaned = name
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/\S+\.(com|net|org|xyz|link|ly|gh|io|co|me|app|site|info)(\/\S*)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return cleaned || 'A sender';
}

/** Orders customers place on a business's own website or store: the business sends them to Parcela once packed. */
const SHOP_SOURCES = new Set(['website', 'shopify', 'woocommerce']);

/** The team's "Still with the business" list goes back this far. */
const WITH_BUSINESS_DAYS = 30;

@Injectable()
export class DeliveriesService {
  private readonly logger = new Logger(DeliveriesService.name);
  /** When each unpaid order was last checked with Paystack. */
  private readonly payChecks = new Map<string, number>();
  /** Short payments the team was already told about. */
  private readonly shortPayments = new Set<string>();

  constructor(
    @InjectModel(DeliveryOrder.name)
    private readonly orders: Model<DeliveryOrderDocument>,
    @InjectModel(DeliverySettings.name)
    private readonly settings: Model<DeliverySettingsDocument>,
    @InjectModel(DeliveryClaim.name)
    private readonly claims: Model<DeliveryClaimDocument>,
    @InjectModel(DeliveryRider.name)
    private readonly riders: Model<DeliveryRiderDocument>,
    @InjectModel(DeliveryBusiness.name)
    private readonly businessModel: Model<DeliveryBusinessDocument>,
    private readonly businessPayouts: BusinessPayoutsService,
    private readonly sms: SmsService,
    private readonly config: ConfigService,
    private readonly push: PushService,
    private readonly wallet: WalletService,
    private readonly paystack: PaystackService,
  ) {}

  /**
   * Saves a website booking with a tracking code (the reference) and a pickup
   * code, then alerts the team and texts the customer and the business.
   * SMS / push never block the booking.
   */
  /**
   * What riders wait for on a business's order. Accra businesses bring packed
   * parcels to the pickup point (the team ticks "Arrived"); elsewhere there is
   * no pickup point yet, so riders wait until the business says it is packed.
   * Public bookings (no business) alert riders straight away. Orders from a business's
   * own website or store always wait for the business, even when it is set to "now".
   */
  private holdFor(
    business: { riderCall?: string; paymentMode?: string } | null | undefined,
    pickupArea: string,
    dropoffArea: string,
    fromShop = false,
  ): 'packed' | 'at-pickup' | undefined {
    if (!business) return undefined;
    const call = business.riderCall ?? 'at-pickup';
    if (call === 'now') return fromShop || business.paymentMode === 'business-collects' ? 'packed' : undefined;
    if (call === 'packed') return 'packed';
    return this.hubCityFor(pickupArea, dropoffArea) ? 'at-pickup' : 'packed';
  }

  /** The city whose pickup point the business brings the parcel to, if that city has one. */
  hubCityFor(pickupArea: string, dropoffArea: string): string | null {
    const city = zoneCityOfText(pickupArea) ?? zoneCityOfText(dropoffArea);
    return city && ZONE_CITIES.includes(city) ? city : null;
  }

  /** Is this order out to riders yet? */
  private released(o: { waitForPacking?: boolean; holdFor?: string; packedAt?: Date | string; arrivedAt?: Date | string }) {
    if (!o.waitForPacking) return true;
    return o.holdFor === 'at-pickup' ? Boolean(o.arrivedAt) : Boolean(o.packedAt);
  }

  /** A city's pickup point (Kaneshie in Accra, Anaji in Sekondi-Takoradi). */
  async getPickupHub(city = 'Accra') {
    const row = await this.settings.findOne({ key: 'default' }).lean<DeliverySettings | null>();
    const saved = (row?.pickupHubs ?? {})[city] ?? (city === 'Accra' ? row?.pickupHub : undefined) ?? {};
    const fallback = city === 'Accra' ? `${ACCRA_PICKUP}, Accra` : (CITY_PICKUP[city] ?? city);
    return { city, area: saved.area?.trim() || fallback, address: saved.address?.trim() ?? '', phone: saved.phone?.trim() ?? '' };
  }

  /** Every city's pickup point, for the website. */
  locations() {
    return Promise.all(ZONE_CITIES.map((city) => this.getPickupHub(city)));
  }

  async savePickupHub(input: { city?: string; area?: string; address?: string; phone?: string }, actorEmail: string) {
    const city = input.city && ZONE_CITIES.includes(input.city) ? input.city : 'Accra';
    const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const current = await this.getPickupHub(city);
    const hub = { area: clip(input.area, 80) || current.area, address: clip(input.address, 200), phone: clip(input.phone, 30) };
    const row = await this.settings.findOne({ key: 'default' }).lean<DeliverySettings | null>();
    const pickupHubs = { ...(row?.pickupHubs ?? {}), [city]: hub };
    if (row) await this.settings.updateOne({ key: 'default' }, { $set: { pickupHubs, updatedBy: actorEmail } });
    else await this.settings.create({ key: 'default', commissionPercent: DEFAULT_COMMISSION, pickupHubs, updatedBy: actorEmail });
    return this.getPickupHub(city);
  }

  async create(
    dto: CreateDeliveryOrderDto,
    origin: { source?: string; businessId?: string; externalRef?: string; returnUrl?: string | null; notifyUrl?: string | null; test?: boolean } = {},
  ) {
    const clean = (v?: string) => v?.trim() ?? '';
    const now = new Date();
    const source = origin.source ?? 'book';
    // Anyone on the internet can use /book and shop links: those can't claim to be a
    // business by typing its phone, can't set the goods price, and share an hourly cap.
    const isPublic = PUBLIC_SOURCES.has(source);
    if (isPublic) await this.checkPublicCap();
    const business = await this.businessFor(origin.businessId, isPublic ? '' : dto.businessPhone);
    const oneTotal = business?.paymentMode === 'one-payment';
    // The business took the customer's money itself: no payment to Parcela from the
    // customer, and riders wait until the business has packed the order.
    const businessCollects = business?.paymentMode === 'business-collects';
    const goodsAmount = oneTotal && !isPublic && dto.goodsAmount ? dto.goodsAmount : undefined;
    const fromShop = SHOP_SOURCES.has(source);
    const holdFor = this.holdFor(business, clean(dto.pickupArea), clean(dto.dropoffArea), fromShop);
    // The fee from Parcela's price list (route price or city grid), for every order:
    // website bookings, shop pages and orders from a business's own store.
    // A town typed in by hand on our booking pages shows no price: the team gives it.
    const noPriceShown = isPublic && dto.estimateLow === undefined;
    const listed = noPriceShown ? null : await this.listedPrice(clean(dto.pickupArea), clean(dto.dropoffArea), dto.size);
    const doc = await this.orders.create({
      orderId: randomUUID(),
      reference: await this.newReference(),
      pickupCode: String(randomInt(1000, 10000)),
      status: 'new',
      timeline: [{ status: 'new', at: now }],
      city: matchCity(clean(dto.dropoffArea)) ?? HOME_CITY,
      businessName: isPublic && !business ? safeName(clean(dto.businessName)) : clean(dto.businessName),
      businessPhone: clean(dto.businessPhone),
      pickupArea: clean(dto.pickupArea),
      pickupAddress: clean(dto.pickupAddress),
      customerName: clean(dto.customerName),
      customerPhone: clean(dto.customerPhone),
      dropoffArea: clean(dto.dropoffArea),
      dropoffAddress: clean(dto.dropoffAddress),
      item: clean(dto.item),
      size: dto.size,
      notes: clean(dto.notes) || undefined,
      estimateLow: listed?.low ?? dto.estimateLow,
      estimateHigh: listed?.high ?? dto.estimateHigh,
      // Customers pay online unless something else was agreed. A shop's own store says so itself.
      payChoice: businessCollects ? undefined : (dto.payChoice ?? (fromShop ? undefined : 'online')),
      businessCollects: businessCollects || undefined,
      waitForPacking: holdFor ? true : undefined,
      holdFor,
      // The order stays with the business until it is packed and sent.
      withBusiness: fromShop && holdFor && !origin.test ? true : undefined,
      hubCity: holdFor === 'at-pickup' ? (this.hubCityFor(clean(dto.pickupArea), clean(dto.dropoffArea)) ?? undefined) : undefined,
      packToken: holdFor ? randomBytes(12).toString('base64url') : undefined,
      collectGoods: oneTotal || undefined,
      goodsAmount,
      source,
      businessId: origin.businessId ?? business?.businessId,
      externalRef: origin.externalRef?.trim() || undefined,
      returnUrl: origin.returnUrl ?? undefined,
      notifyUrl: origin.notifyUrl ?? undefined,
      alertsSent: 0,
    });

    const saved = doc.toObject ? (doc.toObject() as DeliveryRowSource) : (doc as DeliveryRowSource);
    // Before the texts go out: the customer's tracking SMS says they can pay there too.
    const payUrl = source === 'website' && listed ? await this.checkoutPayUrl(saved, listed.high) : null;
    // The customer wants to pay online but there is no payment page: the team must see the
    // order now, to set the price. Riders still wait for the business.
    if (saved.withBusiness && saved.payChoice === 'online' && !payUrl) {
      await this.orders.updateOne({ orderId: saved.orderId }, { $set: { withBusiness: false } });
      saved.withBusiness = false;
    }
    const row = this.toRow(saved);
    if (payUrl) row.payLink = payUrl;
    keepAlive(this.afterCreate(row, doc.packToken)).catch((err) =>
      this.logger.error(`Delivery alerts failed for ${row.reference}: ${String(err)}`),
    );
    // The pickup code is for whoever booked (the sender gives it to the rider at pickup).
    return {
      reference: row.reference,
      pickupCode: row.pickupCode,
      trackUrl: this.trackUrl(row.reference),
      status: row.status,
      payUrl,
    };
  }

  /**
   * The customer chose "pay online" on a shop's own website: Parcela's Paystack page, so the shop
   * sends them straight there. The amount is the price the checkout showed (see the quote).
   * null = the old way (the team sets the price, Parcela texts a link). Never stops the booking.
   */
  private async checkoutPayUrl(order: DeliveryRowSource, price: number): Promise<string | null> {
    if (order.payChoice !== 'online' || order.businessCollects || price <= 0) return null;
    // One payment for goods and delivery, but the shop did not say what the goods cost.
    if (order.collectGoods && !order.goodsAmount) return null;
    // With a test key anyone could "pay" with test money and the order would count as paid.
    if (this.paystack.mode !== 'live') return null;
    const making = this.createPayLink({ ...order, price }, 'checkout').catch((err) => {
      this.logger.warn(`Checkout payment for ${order.reference} not ready: ${String(err)}`);
      return null;
    });
    // Shops wait about 15 seconds for us. A late link is still saved, for the tracking page.
    keepAlive(making).catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), CHECKOUT_PAY_WAIT_MS);
    });
    return Promise.race([making, late]).finally(() => clearTimeout(timer));
  }

  /** Stops a flood of fake public bookings (each one texts people and alerts the team). */
  private async checkPublicCap() {
    const since = Date.now() - 3_600_000;
    const recent = (await this.orders.find({}, { source: 1, createdAt: 1 }).lean<Array<{ source?: string; createdAt?: Date }>>()).filter(
      (o) => PUBLIC_SOURCES.has(o.source ?? 'book') && new Date(o.createdAt ?? 0).getTime() >= since,
    ).length;
    if (recent >= PUBLIC_BOOKINGS_PER_HOUR) {
      this.logger.warn(`Public booking cap reached (${recent} in the last hour)`);
      throw new HttpException('We are getting a lot of bookings right now. Please try again shortly or call Parcela.', 429);
    }
  }

  /** An order a store already sent (stores retry webhooks), so it isn't booked twice. */
  async findExisting(businessId: string, externalRef: string) {
    if (!externalRef) return null;
    const row = await this.orders.findOne({ businessId, externalRef }).lean<DeliveryRowSource | null>();
    if (!row) return null;
    const canPay = row.payChoice === 'online' && row.paymentStatus !== 'paid' && row.status !== 'cancelled' && !row.businessCollects;
    return { reference: row.reference, trackUrl: this.trackUrl(row.reference), status: row.status, payUrl: canPay ? (row.payLink ?? null) : null };
  }

  async list(limit = 1000) {
    const rows = await this.orders
      .find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<DeliveryRowSource[]>();
    const at = (o: DeliveryRowSource) => new Date(o.sentAt ?? o.createdAt ?? 0).getTime();
    return rows
      .filter((o) => !o.withBusiness)
      .sort((a, b) => at(b) - at(a))
      .map((row) => this.toRow(row));
  }

  /** Orders customers placed on a business's website that the business hasn't sent to Parcela yet. */
  async listWithBusiness() {
    const since = Date.now() - WITH_BUSINESS_DAYS * 86_400_000;
    const rows = await this.orders.find({ withBusiness: true }).lean<DeliveryRowSource[]>();
    return rows
      .filter((o) => o.status !== 'cancelled' && new Date(o.createdAt ?? 0).getTime() >= since)
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
      .map((row) => this.toRow(row));
  }

  /** Public tracking: no phone numbers, addresses or codes. */
  async track(code: string) {
    const reference = code.trim().toUpperCase().replace(/^PD(?=[A-Z0-9]{6}$)/, 'PD-');
    let row = await this.orders.findOne({ reference }).lean<DeliveryRowSource | null>();
    if (!row) throw new NotFoundException('No delivery with that tracking code.');
    if (await this.checkPayment(row)) row = (await this.findRaw(row.orderId)) as DeliveryRowSource;
    return {
      reference: row.reference,
      status: row.status,
      // false: the customer has ordered, but the business hasn't packed it and sent it to Parcela yet.
      sentToParcela: !row.withBusiness,
      city: row.city,
      businessName: row.businessName,
      customerFirstName: firstName(row.customerName),
      pickupArea: row.pickupArea,
      dropoffArea: row.dropoffArea,
      item: row.item,
      size: row.size,
      riderFirstName: row.riderName ? firstName(row.riderName) : null,
      price: row.price && !row.businessCollects ? amountDue(row) : null,
      goodsAmount: goodsToCollect(row) || null,
      paid: row.paymentStatus === 'paid',
      // The customer paid the business for everything: nothing to pay here.
      paidToBusiness: Boolean(row.businessCollects),
      payChoice: row.payChoice ?? null,
      // The Paystack link, so the customer can pay from the tracking page.
      payLink: row.paymentStatus !== 'paid' && row.status !== 'cancelled' && !row.businessCollects ? (row.payLink ?? null) : null,
      timeline: this.timelineOf(row),
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }

  /**
   * Asks Paystack whether an unpaid order was paid, so a payment counts even when Paystack's
   * own message (webhook) never reached us. True when the order is now paid.
   */
  private async checkPayment(row: DeliveryRowSource): Promise<boolean> {
    if (row.paymentStatus === 'paid' || row.status === 'cancelled' || !row.payReference || !this.paystack.enabled) return false;
    const now = Date.now();
    if (now - (this.payChecks.get(row.orderId) ?? 0) < PAY_CHECK_EVERY_MS) return false;
    if (this.payChecks.size > 5_000) this.payChecks.clear();
    this.payChecks.set(row.orderId, now);
    const checking = this.markPaidByPaystack(row.payReference, row.orderId, true)
      .then((paid) => paid)
      .catch((err) => {
        this.logger.warn(`Payment check ${row.reference}: ${String(err)}`);
        return false;
      });
    keepAlive(checking).catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), PAY_CHECK_WAIT_MS);
    });
    return Promise.race([checking, late]).finally(() => clearTimeout(timer));
  }

  /** Once a day: every recent unpaid payment page, in case we missed the payment. */
  async recheckPayments() {
    if (!this.paystack.enabled) return { checked: 0, paid: 0 };
    const since = Date.now() - PAY_CHECK_DAYS * 86_400_000;
    const rows = (await this.orders.find({ paymentStatus: 'unpaid' }).lean<DeliveryRowSource[]>())
      .filter((o) => o.payReference && o.status !== 'cancelled' && new Date(o.createdAt ?? 0).getTime() >= since)
      .slice(-60);
    let paid = 0;
    // A few at a time: this runs inside one short server call.
    for (let i = 0; i < rows.length; i += 10) {
      const done = await Promise.all(rows.slice(i, i + 10).map((o) => this.checkPayment(o)));
      paid += done.filter(Boolean).length;
    }
    return { checked: rows.length, paid };
  }

  /** Tells the shop's website that an order is paid. It confirms by reading the tracking address. */
  private async notifyShopPaid(order: DeliveryRowSource) {
    if (!order.notifyUrl) return;
    const data = { event: 'payment.received', reference: order.reference, orderNumber: order.externalRef ?? null };
    for (const wait of [0, 3_000]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      try {
        const status = await postJson(order.notifyUrl, data);
        if (status >= 200 && status < 300) return;
        this.logger.warn(`Paid message for ${order.reference}: the shop answered ${status}`);
      } catch (err) {
        this.logger.warn(`Paid message for ${order.reference}: ${String(err)}`);
      }
    }
  }

  /** "One payment" orders paid online: the business packs only once the money is in. */
  private waitsForPayment(o: { collectGoods?: boolean; payChoice?: string | null; paymentStatus?: string }) {
    return Boolean(o.collectGoods) && o.payChoice === 'online' && o.paymentStatus !== 'paid';
  }

  /** The business (its SMS link or website) can't call a rider for an unpaid online order. */
  private async stopIfUnpaid(orderId: string) {
    const row = (await this.findRaw(orderId)) as DeliveryRowSource;
    if (row.packedAt || !this.waitsForPayment(row)) return;
    if (await this.checkPayment(row)) return;
    throw new BadRequestException('The customer has not paid yet. Parcela texts you when they do. If they want to pay cash, call Parcela.');
  }

  async updateStatus(orderId: string, status: DeliveryStatus, actorEmail: string) {
    const current = await this.findRaw(orderId);
    const was = current.status;
    if (was === status) return this.toRow(current);
    // updateOne + findOne works the same on MongoDB and the Postgres adapter.
    await this.orders.updateOne(
      { orderId },
      {
        $set: {
          status,
          updatedBy: actorEmail,
          // Every new "delivered" is checked with the customer again.
          deliveryConfirmedAt: null,
          deliveryConfirmedBy: null,
          timeline: [
            ...this.timelineOf(current).map((t) => ({ status: t.status, at: new Date(t.at) })),
            { status, at: new Date() },
          ],
        },
      },
    );
    const row = this.toRow(await this.findRaw(orderId));
    // Delivered: any cash the rider holds is recorded. Their 90% waits for confirmDelivery.
    if (status === 'delivered') {
      await this.wallet.cashAtDelivery(orderId).catch((err) => this.logger.error(`Cash at delivery failed for ${row.reference}: ${String(err)}`));
      await this.wallet.creditDelivery(orderId).catch((err) => this.logger.error(`Wallet credit failed for ${row.reference}: ${String(err)}`));
    }
    if (status === 'delivered' && actorEmail.startsWith('rider ')) {
      keepAlive(this.askTeamToConfirm(row)).catch((err) => this.logger.error(`Confirm alert failed for ${row.reference}: ${String(err)}`));
    }
    // The customer told the team it never came: the rider hears about it straight away.
    if (was === 'delivered' && status === 'picked_up' && row.riderPhone) {
      const text = `${row.customerName} says parcel ${row.reference} has not arrived. Call Parcela now on 0536353665.`;
      keepAlive(
        Promise.all([
          this.sms.sendSms(row.riderPhone, `Parcela: ${text}`),
          this.push.sendToRider(phoneKey(row.riderPhone), { title: 'Parcel not received', body: text, url: '/ride' }),
        ]),
      ).catch(() => undefined);
    }
    keepAlive(this.notifyCustomerOfStatus(row)).catch((err) =>
      this.logger.error(`Status SMS failed for ${row.reference}: ${String(err)}`),
    );
    return row;
  }

  /** The rider tapped Delivered: the team calls the customer to check. SMS if no device has alerts on. */
  private async askTeamToConfirm(row: DeliveryRow) {
    const pushed = await this.push
      .sendToAll({
        title: `Delivered? Call ${row.customerName}`,
        body: `${row.riderName ?? 'The rider'} says ${row.reference} was delivered to ${row.customerName}, ${row.customerPhone}. Call to check, then confirm to pay the rider.`,
        url: `/platform/deliveries?order=${encodeURIComponent(row.id)}`,
        orderId: row.id,
        tag: `confirm-${row.reference}`,
      })
      .catch(() => 0);
    if (pushed) return;
    for (const phone of this.teamPhones()) {
      await this.sms.sendSms(
        phone,
        `Parcela: ${row.riderName ?? 'the rider'} says ${row.reference} was delivered to ${row.customerName}, ${row.customerPhone}. Call to check, then confirm it on the dashboard to pay the rider.`,
      );
    }
  }

  /** The team called the customer and the parcel arrived: the rider's 90% is released now. */
  async confirmDelivery(orderId: string, actorEmail: string) {
    const current = await this.findRaw(orderId);
    if (current.status !== 'delivered') throw new BadRequestException('This order is not marked delivered.');
    if (!current.deliveryConfirmedAt) {
      await this.orders.updateOne(
        { orderId, status: 'delivered' },
        { $set: { deliveryConfirmedAt: new Date(), deliveryConfirmedBy: actorEmail, updatedBy: actorEmail } },
      );
    }
    // Safe to run twice: the wallet keeps one earning per order.
    await this.wallet.creditDelivery(orderId);
    return { ...this.toRow(await this.findRaw(orderId)), payout: await this.wallet.payoutState(orderId) };
  }

  /** Saves the rider and texts them the pickup details and pickup code. */
  async assignRider(orderId: string, dto: AssignRiderDto, actorEmail: string) {
    await this.findRaw(orderId);
    await this.orders.updateOne(
      { orderId },
      {
        $set: {
          riderName: dto.riderName.trim(),
          riderPhone: dto.riderPhone.trim(),
          riderAssignedAt: new Date(),
          updatedBy: actorEmail,
        },
      },
    );
    const row = this.toRow(await this.findRaw(orderId));
    // Riders with the app get a push; SMS is only the backup for riders without it.
    const riderKey = phoneKey(row.riderPhone!);
    const pushed = await this.push
      .sendToRider(riderKey, {
        title: `New order: ${row.pickupArea} → ${row.dropoffArea}`,
        body: `Pick up from ${row.businessName}. Pickup code ${row.pickupCode}. Tap to open.`,
        url: '/ride',
        tag: `order-${row.reference}`,
      })
      .catch(() => 0);
    if (pushed > 0) return { ...row, riderSmsSent: true, riderPushed: pushed };
    const smsSent = await this.sms.sendSms(
      row.riderPhone!,
      `Parcela job ${row.reference}. PICK UP: ${row.businessName}, ${row.pickupArea} - ${row.pickupAddress} ` +
        `(${row.businessPhone}). Pickup code: ${row.pickupCode}. ` +
        `DELIVER TO: ${row.customerName}, ${row.dropoffArea} - ${row.dropoffAddress} (${row.customerPhone}). ` +
        `Item: ${row.item} (${row.size}).`,
    );
    return { ...row, riderSmsSent: smsSent };
  }

  /* ------------------------------ packing ------------------------------- */

  /**
   * The business has packed the order: riders in the city are alerted now. Safe to
   * press twice. The team can also press it for them from the dashboard.
   */
  async markPacked(orderId: string, actor: string) {
    const current = await this.findRaw(orderId);
    if (current.status === 'cancelled') throw new BadRequestException('This order was cancelled.');
    if (current.packedAt) return { row: this.toRow(current), already: true };
    const now = new Date();
    const wasWithBusiness = Boolean(current.withBusiness);
    await this.orders.updateOne(
      { orderId },
      { $set: { packedAt: now, updatedBy: actor, ...(wasWithBusiness ? { withBusiness: false, sentAt: now } : {}) } },
    );
    const row = this.toRow(await this.findRaw(orderId));
    if (wasWithBusiness) {
      // The business just sent it: this is the first Parcela hears of it.
      if (current.holdFor !== 'at-pickup' && !row.riderPhone) keepAlive(this.pushToOnlineRiders(row)).catch(() => undefined);
      keepAlive(this.alertTeam(row)).catch((err) => this.logger.error(`Team alerts failed for ${row.reference}: ${String(err)}`));
      this.logger.log(`${row.reference} packed and sent to Parcela (${actor})`);
      return { row, already: false };
    }
    if (current.holdFor === 'at-pickup' && !current.arrivedAt) {
      // Packed and on its way to the pickup point: riders wait until the team ticks "Arrived".
      keepAlive(
        this.push.sendToAll({
          title: `${row.businessName} packed ${row.reference}`,
          body: 'Bringing it to the pickup point. Tick "Arrived" when it gets there.',
          url: `/platform/deliveries?order=${encodeURIComponent(orderId)}`,
          orderId,
          tag: `delivery-${row.reference}`,
        }),
      ).catch(() => undefined);
      this.logger.log(`${row.reference} packed, on its way to the pickup point (${actor})`);
      return { row, already: false };
    }
    if (!row.riderPhone) {
      keepAlive(this.pushToOnlineRiders(row)).catch(() => undefined);
    }
    keepAlive(
      this.push.sendToAll({
        title: `${row.businessName} packed ${row.reference}`,
        body: row.riderPhone ? `${row.riderName ?? 'The rider'} can collect it now.` : `Riders in ${row.city} have been alerted.`,
        url: `/platform/deliveries?order=${encodeURIComponent(orderId)}`,
        orderId,
        tag: `delivery-${row.reference}`,
      }),
    ).catch(() => undefined);
    this.logger.log(`${row.reference} packed (${actor})`);
    return { row, already: false };
  }

  /**
   * The team ticked "Arrived at the pickup point": the pickup becomes Parcela's
   * pickup point and riders are alerted now. Safe to press twice.
   */
  async markArrived(orderId: string, actor: string, onlyRiderId?: string) {
    const current = await this.findRaw(orderId);
    const only = onlyRiderId ? await this.riders.findOne({ riderId: onlyRiderId }).lean<DeliveryRider | null>() : null;
    if (onlyRiderId && !only) throw new NotFoundException('Rider not found.');
    if (current.status === 'cancelled') throw new BadRequestException('This order was cancelled.');
    if (current.arrivedAt) return { row: this.toRow(current), already: true };
    const hub = await this.getPickupHub(current.hubCity ?? 'Accra');
    const now = new Date();
    await this.orders.updateOne(
      { orderId },
      {
        $set: {
          arrivedAt: now,
          packedAt: current.packedAt ?? now,
          ...(current.withBusiness ? { withBusiness: false, sentAt: now } : {}),
          businessPickupArea: current.businessPickupArea ?? current.pickupArea,
          businessPickupAddress: current.businessPickupAddress ?? current.pickupAddress,
          pickupArea: hub.area,
          pickupAddress: [hub.address || 'Parcela pickup point', hub.phone].filter(Boolean).join(' · '),
          ...(only ? { offerOnlyTo: only.riderId } : {}),
          updatedBy: actor,
        },
      },
    );
    const row = this.toRow(await this.findRaw(orderId));
    if (!row.riderPhone) {
      keepAlive(only ? this.pushOffer(row, only) : this.pushToOnlineRiders(row)).catch(() => undefined);
    }
    keepAlive(
      this.sms.sendSms(row.businessPhone, `Parcela: we have order ${row.reference} at our pickup point. A rider takes it to the customer next.`),
    ).catch(() => undefined);
    this.logger.log(`${row.reference} arrived at the pickup point (${actor})${only ? `, offered only to ${only.riderId}` : ''}`);
    return { row, already: false };
  }

  /** The business's SMS link: what the "Packed" page shows. No phones or addresses. */
  async packingByToken(token: string) {
    const row = token && token.length >= 12 ? await this.orders.findOne({ packToken: token }).lean<DeliveryRowSource | null>() : null;
    if (!row) throw new NotFoundException('This link is not valid. Call Parcela.');
    return {
      orderId: row.orderId,
      reference: row.reference,
      businessName: row.businessName,
      customerFirstName: firstName(row.customerName),
      dropoffArea: row.dropoffArea,
      item: row.item,
      size: row.size,
      status: row.status,
      packedAt: row.packedAt ? iso(row.packedAt) : null,
      riderFirstName: row.riderName ? firstName(row.riderName) : null,
      holdFor: row.holdFor ?? 'packed',
      paidToBusiness: Boolean(row.businessCollects),
      arrivedAt: row.arrivedAt ? iso(row.arrivedAt) : null,
      pickupPoint: row.holdFor === 'at-pickup' ? await this.getPickupHub(row.hubCity ?? 'Accra') : null,
    };
  }

  async packByToken(token: string) {
    const order = await this.packingByToken(token);
    await this.stopIfUnpaid(order.orderId);
    await this.markPacked(order.orderId, `business link ${order.businessName}`);
    return this.packingByToken(token);
  }

  /** A business's website says the order is packed (it must be one of theirs). */
  async packForBusiness(businessId: string, reference: string) {
    const ref = reference.trim().toUpperCase();
    const row = await this.orders.findOne({ reference: ref, businessId }).lean<DeliveryRowSource | null>();
    if (!row) throw new NotFoundException('No order of yours with that reference.');
    await this.stopIfUnpaid(row.orderId);
    const { row: done, already } = await this.markPacked(row.orderId, `website ${row.businessName}`);
    return { reference: done.reference, status: done.status, packedAt: done.packedAt, alreadyPacked: already };
  }

  /* --------------------------- rider requests ---------------------------- */

  /** Deliveries no rider has yet (last 2 days), for online riders to accept. */
  async openOffers() {
    const since = Date.now() - 2 * 86_400_000;
    const [fresh, confirmed] = await Promise.all([
      this.orders.find({ status: 'new' }).lean<DeliveryRowSource[]>(),
      this.orders.find({ status: 'confirmed' }).lean<DeliveryRowSource[]>(),
    ]);
    return [...fresh, ...confirmed]
      .filter((o) => !o.riderPhone && this.released(o) && new Date(o.arrivedAt ?? o.packedAt ?? o.createdAt ?? 0).getTime() >= since)
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }

  /**
   * A rider pressed Accept. The claim row is unique per order, so if two riders
   * accept at once only the first gets it; the other is told someone was faster.
   */
  async claimForRider(orderId: string, rider: { riderId: string; name: string; phone: string; code: string }) {
    const taken = () => new ConflictException('Another rider already took this delivery.');
    const current = await this.findRaw(orderId);
    if (current.riderPhone || (current.status !== 'new' && current.status !== 'confirmed')) throw taken();
    try {
      await this.claims.create({ orderId, riderId: rider.riderId });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) throw taken();
      throw err;
    }
    // The team may have assigned someone by hand a moment ago.
    if ((await this.findRaw(orderId)).riderPhone) throw taken();
    await this.orders.updateOne(
      { orderId },
      { $set: { riderName: rider.name, riderPhone: rider.phone, riderAssignedAt: new Date(), updatedBy: `rider ${rider.code}` } },
    );
    if (current.status === 'new') await this.updateStatus(orderId, 'confirmed', `rider ${rider.code}`);
    keepAlive(
      this.push.sendToAll({
        title: `${rider.name} took ${current.reference}`,
        body: `${current.pickupArea} to ${current.dropoffArea}. The rider accepted it in the app.`,
        url: `/platform/deliveries?order=${encodeURIComponent(orderId)}`,
        orderId,
        tag: `delivery-${current.reference}`,
      }),
    ).catch(() => undefined);
    this.logger.log(`${current.reference} accepted by rider ${rider.code}`);
  }

  /** A rider pressed Decline: stop showing them this request. */
  async declineOffer(orderId: string, riderId: string) {
    const current = await this.findRaw(orderId);
    const list = current.declinedBy ?? [];
    if (!list.includes(riderId)) {
      await this.orders.updateOne({ orderId }, { $set: { declinedBy: [...list, riderId] } });
    }
  }

  /** The city a rider works in, from the area they gave. */
  riderCity(area?: string) {
    return matchCity(area ?? '') ?? HOME_CITY;
  }

  /** Riders of this city see the order: the drop-off's city, and Accra for parcels at the Accra pickup point. */
  offeredTo(order: { city: string; holdFor?: string | null; hubCity?: string | null }, riderCity: string) {
    return order.city === riderCity || (order.holdFor === 'at-pickup' && riderCity === (order.hubCity ?? 'Accra'));
  }

  /** The "new delivery request" alert, to one rider. */
  private pushOffer(row: DeliveryRow, rider: { phone: string }) {
    return this.push
      .sendToRider(phoneKey(rider.phone), {
        title: `New delivery request: ${row.pickupArea} → ${row.dropoffArea}`,
        body: `${row.item} (${row.size}). Open the app to accept it before another rider does.`,
        url: '/ride',
        tag: `offer-${row.reference}`,
      })
      .catch(() => 0);
  }

  /** Tells online riders in the order's city that a new delivery is waiting. */
  private async pushToOnlineRiders(row: DeliveryRow): Promise<number> {
    try {
      const riders = (await this.riders.find({ online: true }).lean<DeliveryRider[]>()).filter(
        (r) => isOnline(r) && this.offeredTo(row, this.riderCity(r.area)),
      );
      let sent = 0;
      for (const r of riders) sent += await this.pushOffer(row, r);
      return sent;
    } catch (err) {
      this.logger.error(`Rider request push failed for ${row.reference}: ${String(err)}`);
      return 0;
    }
  }

  /* ------------------------------ payments ------------------------------ */

  async getSettings() {
    const row = await this.settings.findOne({ key: 'default' }).lean<DeliverySettings | null>();
    return { commissionPercent: row?.commissionPercent ?? DEFAULT_COMMISSION };
  }

  /** What the website shows: the price list, plus the published Accra zone prices. */
  async publicPricing() {
    const [pricing, zones] = await Promise.all([this.getPricing(), this.zonesState()]);
    return { ...pricing, zones: publicAccraZones(zones) };
  }

  /** Delivery prices: what admin set, or the defaults. */
  async getPricing(): Promise<DeliveryPricing> {
    const row = await this.settings.findOne({ key: 'default' }).lean<DeliverySettings | null>();
    return cleanPricing(row?.pricing);
  }

  /**
   * The fee from the price lists: a route price first, then a published Accra
   * zone price, then the rest of the price list. Null when there is none.
   */
  async listedPrice(fromPlace: string, toPlace: string, size: 'small' | 'medium' | 'large') {
    const pricing = await this.getPricing();
    const a = fromPlace.trim().toLowerCase();
    const b = toPlace.trim().toLowerCase();
    const fixed = pricing.routes.find((r) => {
      const x = r.from.toLowerCase();
      const y = r.to.toLowerCase();
      return (x === a && y === b) || (x === b && y === a);
    })?.[size];
    if (fixed != null) return { low: fixed, high: fixed };
    const zones = await this.zonesState();
    const zone = zonePriceFor(zones.live, fromPlace, toPlace, zones.busyLive);
    if (zone) return { low: zone[0], high: zone[1] };
    return priceFor(pricing, fromPlace, toPlace, size);
  }

  private async zonesState(): Promise<AccraZonesState> {
    const row = await this.settings.findOne({ key: 'default' }).lean<DeliverySettings | null>();
    return cleanZonesState(row?.accraZones);
  }

  /** Accra zone prices for admin: the zones, the draft and what is live. */
  async getAccraZones() {
    const state = await this.zonesState();
    const changed =
      JSON.stringify(sortKeys(state.draft)) !== JSON.stringify(sortKeys(state.live)) ||
      JSON.stringify(state.busyDraft) !== JSON.stringify(state.busyLive);
    return { pickup: ACCRA_PICKUP, pickups: CITY_PICKUP, zones: ACCRA_ZONES, coords: ACCRA_COORDS, ...state, changed };
  }

  /** Saves the draft (prices and busy hours); with publish, the draft also goes live. */
  async saveAccraZones(prices: unknown, busy: unknown, publish: boolean, actorEmail: string) {
    const state = await this.zonesState();
    const now = new Date().toISOString();
    const draft = cleanZonePrices(prices);
    const busyDraft = busy === undefined ? state.busyDraft : cleanBusy(busy, state.busyDraft);
    const next: AccraZonesState = { ...state, draft, busyDraft, draftAt: now, draftBy: actorEmail };
    if (publish) Object.assign(next, { live: draft, busyLive: busyDraft, publishedAt: now, publishedBy: actorEmail });
    const existing = await this.settings.findOne({ key: 'default' }).lean();
    if (existing) {
      await this.settings.updateOne({ key: 'default' }, { $set: { accraZones: next } });
    } else {
      await this.settings.create({ key: 'default', commissionPercent: DEFAULT_COMMISSION, accraZones: next });
    }
    return this.getAccraZones();
  }

  async updatePricing(input: unknown, actorEmail: string): Promise<DeliveryPricing> {
    const pricing = cleanPricing(input);
    const existing = await this.settings.findOne({ key: 'default' }).lean();
    if (existing) {
      await this.settings.updateOne({ key: 'default' }, { $set: { pricing, updatedBy: actorEmail } });
    } else {
      await this.settings.create({ key: 'default', commissionPercent: DEFAULT_COMMISSION, pricing, updatedBy: actorEmail });
    }
    return pricing;
  }

  async updateSettings(commissionPercent: number, actorEmail: string) {
    const value = Math.round(commissionPercent * 10) / 10;
    const existing = await this.settings.findOne({ key: 'default' }).lean();
    if (existing) {
      await this.settings.updateOne(
        { key: 'default' },
        { $set: { commissionPercent: value, updatedBy: actorEmail } },
      );
    } else {
      await this.settings.create({ key: 'default', commissionPercent: value, updatedBy: actorEmail });
    }
    return { commissionPercent: value };
  }

  async setPrice(orderId: string, price: number, actorEmail: string) {
    const current = await this.findRaw(orderId);
    const set: Record<string, unknown> = { price, updatedBy: actorEmail };
    // If already paid, keep the split in line with the new price.
    if (current.paymentStatus === 'paid') {
      Object.assign(set, this.split(price, current.commissionPercent ?? DEFAULT_COMMISSION));
    }
    // A link made for another price would charge the wrong amount.
    const oldLink = Boolean(current.payLink) && current.paymentStatus !== 'paid' && current.price !== price;
    await this.orders.updateOne({ orderId }, { $set: set, ...(oldLink ? { $unset: { payLink: 1 } } : {}) });
    // The customer chose to pay online: text them the payment link as soon as the price is set.
    if (current.payChoice === 'online' && current.paymentStatus !== 'paid' && (!current.payLink || oldLink) && price > 0 && this.paystack.enabled) {
      try {
        return await this.sendPayLink(orderId, actorEmail);
      } catch (err) {
        this.logger.warn(`Pay link for ${current.reference} not sent: ${String(err)}`);
      }
    }
    return this.toRow(await this.findRaw(orderId));
  }

  /** Customers pay online. The team may agree that the rider collects the money for one order. */
  async setPayChoice(orderId: string, payChoice: 'online' | 'on-delivery', actorEmail: string) {
    const current = await this.findRaw(orderId);
    if (current.paymentStatus === 'paid') throw new BadRequestException('This order is already paid.');
    if (current.businessCollects) throw new BadRequestException('The customer already paid the business.');
    if (current.status === 'cancelled' || current.status === 'delivered') {
      throw new BadRequestException('This order is already finished.');
    }
    await this.orders.updateOne({ orderId }, { $set: { payChoice, updatedBy: actorEmail } });
    return this.toRow(await this.findRaw(orderId));
  }

  /** The goods price, for a business where Parcela collects one payment. */
  async setGoods(orderId: string, goodsAmount: number, actorEmail: string) {
    const current = await this.findRaw(orderId);
    if (current.paymentStatus === 'paid') throw new BadRequestException('This order is already paid. Undo the payment first.');
    const amount = Math.round(goodsAmount * 100) / 100;
    await this.orders.updateOne(
      { orderId },
      // A new amount needs a new payment link.
      { $set: { goodsAmount: amount, collectGoods: amount > 0, updatedBy: actorEmail }, $unset: { payLink: 1, payReference: 1 } },
    );
    return this.toRow(await this.findRaw(orderId));
  }

  /** The business behind an order: by its id, or by the phone number it booked with. */
  private async businessFor(businessId: string | undefined, phone: string) {
    type Row = DeliveryBusiness & { businessId: string };
    if (businessId) return this.businessModel.findOne({ businessId }).lean<Row | null>();
    const key = phoneKey(phone ?? '');
    if (key.length < 9) return null;
    const all = await this.businessModel.find().lean<Row[]>();
    return all.find((b) => phoneKey(b.phone) === key) ?? null;
  }

  /** Records that Parcela was paid (or undoes it), fixing the commission split. */
  async recordPayment(orderId: string, dto: RecordPaymentDto, actorEmail: string) {
    const current = await this.findRaw(orderId);
    if (!dto.paid) {
      if (current.riderPaidAt) {
        throw new BadRequestException('The rider was already paid for this delivery. Undo the payout first.');
      }
      if (current.goodsPayout) {
        throw new BadRequestException('The goods money was already sent to the business, so this payment cannot be undone.');
      }
      await this.orders.updateOne(
        { orderId },
        {
          $set: { paymentStatus: 'unpaid', updatedBy: actorEmail },
          $unset: { paidAt: 1, paymentMethod: 1, commissionPercent: 1, parcelaShare: 1, riderShare: 1, goodsFee: 1 },
        },
      );
      return this.toRow(await this.findRaw(orderId));
    }
    const price = dto.price ?? current.price;
    if (!price) throw new BadRequestException('Set the delivery price before recording payment.');
    const { commissionPercent } = await this.getSettings();
    await this.orders.updateOne(
      { orderId },
      {
        $set: {
          price,
          paymentStatus: 'paid',
          paymentMethod: dto.method ?? 'momo',
          paidAt: new Date(),
          ...this.split(price, commissionPercent),
          updatedBy: actorEmail,
        },
      },
    );
    if (current.paymentStatus !== 'paid') keepAlive(this.notifyShopPaid(current)).catch(() => undefined);
    if (goodsToCollect(current) > 0) this.businessPayouts.afterCustomerPaid(current);
    await this.wallet.creditDelivery(orderId).catch((err) => this.logger.error(`Wallet credit failed for ${current.reference}: ${String(err)}`));
    return this.toRow(await this.findRaw(orderId));
  }

  /** Sends the customer a Paystack link (SMS) to pay the delivery fee by MoMo or card. */
  async sendPayLink(orderId: string, actorEmail: string) {
    const current = await this.findRaw(orderId);
    if (current.paymentStatus === 'paid') throw new BadRequestException('This delivery is already paid.');
    if (current.businessCollects) {
      throw new BadRequestException(`The customer paid ${current.businessName}. ${current.businessName} sends Parcela the delivery fee, so the customer pays nothing more.`);
    }
    if (!current.price) throw new BadRequestException('Set the delivery price first.');
    const url = await this.createPayLink(current, actorEmail);
    const smsSent = await this.sms.sendSms(
      current.customerPhone,
      goodsToCollect(current)
        ? `Parcela: pay GHS ${amountDue(current)} for your order ${current.reference} from ${current.businessName} (goods GHS ${goodsToCollect(current)} + delivery GHS ${current.price}) by MoMo or card here: ${url}`
        : `Parcela: pay GHS ${current.price} for your delivery ${current.reference} from ${current.businessName} by MoMo here: ${url}`,
    );
    return { ...this.toRow(await this.findRaw(orderId)), smsSent: smsSent && this.sms.enabled };
  }

  /** Makes the Paystack page for what is owed on an order, and saves it on the order. */
  private async createPayLink(current: DeliveryRowSource, actorEmail: string) {
    const reference = `${current.reference}-${randomBytes(3).toString('hex')}`;
    // "One payment" orders: Paystack splits it, goods straight to the business.
    const split = goodsToCollect(current) > 0 ? await this.businessPayouts.splitFor(current) : null;
    const link = await this.paystack.createPaymentLink({
      reference,
      amount: amountDue(current),
      metadata: { kind: 'order', orderId: current.orderId },
      callbackUrl: current.returnUrl ?? this.trackUrl(current.reference),
      ...(split ? { split } : {}),
    });
    await this.orders.updateOne(
      { orderId: current.orderId },
      {
        $set: {
          price: current.price,
          payLink: link.url,
          payReference: reference,
          updatedBy: actorEmail,
          ...(split ? { paySplitRefs: [...(current.paySplitRefs ?? []), reference] } : {}),
        },
      },
    );
    return link.url;
  }

  /**
   * Paystack confirmed a customer's payment. Checked again with Paystack before saving.
   * `quiet`: we are only asking (nobody said it was paid), so "not yet" is not worth a warning.
   * True when this call recorded the payment.
   */
  async markPaidByPaystack(reference: string, orderIdHint?: string, quiet = false): Promise<boolean> {
    // Find the order by the id we put in the payment's metadata, so a customer who pays
    // an older link (after a new one was sent) still counts.
    const order =
      (orderIdHint ? await this.orders.findOne({ orderId: orderIdHint }).lean<DeliveryRowSource | null>() : null) ??
      (await this.orders.findOne({ payReference: reference }).lean<DeliveryRowSource | null>());
    if (!order || order.paymentStatus === 'paid') return false;
    const tx = await this.paystack.verify(reference);
    if (quiet && tx.status !== 'success') return false;
    if (tx.metadata?.orderId && tx.metadata.orderId !== order.orderId) {
      this.logger.warn(`Payment ${reference} is for another order, not ${order.reference}`);
      return false;
    }
    if (tx.status !== 'success' || tx.currency !== 'GHS' || tx.amount < Math.round(amountDue(order) * 100)) {
      this.logger.warn(`Payment ${reference} for ${order.reference} not accepted: ${tx.status} ${tx.amount}`);
      if (tx.status === 'success' && !this.shortPayments.has(reference)) {
        this.shortPayments.add(reference);
        // Money came in but less than is owed now (e.g. an old link): a person must sort it out.
        keepAlive(
          this.push.sendToAll({
            title: `Short payment on ${order.reference}`,
            body: `Customer paid GHS ${tx.amount / 100}, but GHS ${amountDue(order)} is owed. Check it in Paystack.`,
            url: `/platform/deliveries?order=${encodeURIComponent(order.orderId)}`,
          }),
        ).catch(() => undefined);
      }
      return false;
    }
    const commissionPercent = order.commissionPercent ?? (await this.getSettings()).commissionPercent;
    const viaSplit = goodsToCollect(order) > 0 && Boolean(order.paySplitRefs?.includes(reference));
    const wasWaiting = this.waitsForPayment(order);
    // The business pays Paystack's fee, however the goods money reaches it.
    const goodsFee = businessFee(order, typeof tx.fees === 'number' ? tx.fees / 100 : undefined);
    // Only if still unpaid at this moment: a repeated or parallel webhook can't record it twice.
    // A split payment also records the business as paid in the same write.
    const saved = await this.orders.updateOne(
      { orderId: order.orderId, paymentStatus: { $ne: 'paid' } },
      {
        $set: {
          paymentStatus: 'paid',
          paymentMethod: tx.channel === 'card' ? 'card' : 'momo',
          payReference: reference,
          paidAt: new Date(),
          ...this.split(order.price!, commissionPercent),
          updatedBy: 'paystack',
          ...(goodsFee ? { goodsFee } : {}),
          ...(viaSplit ? { goodsPayout: 'paid', goodsPayoutRef: `split-${reference}`, goodsPaidAt: new Date() } : {}),
        },
      },
    );
    if (saved.modifiedCount !== 1) return false;
    this.logger.log(`${order.reference} paid by Paystack (${tx.channel})`);
    // Not a split payment: Parcela sends the business its goods money now.
    if (goodsToCollect(order) > 0 && !viaSplit) this.businessPayouts.payWhenPaid(order.businessId);
    // Already delivered: the rider's earning goes in now that it is paid.
    await this.wallet.creditDelivery(order.orderId).catch((err) => this.logger.error(`Wallet credit failed for ${order.reference}: ${String(err)}`));
    keepAlive(
      this.sms.sendSms(order.customerPhone, `Parcela: GHS ${amountDue(order)} received for order ${order.reference}. Thank you.`),
    ).catch(() => undefined);
    keepAlive(this.notifyShopPaid(order)).catch(() => undefined);
    if (wasWaiting) {
      const link = order.waitForPacking && order.packToken && !order.packedAt ? ` When it's packed, tap: ${this.publicBase()}/packed/${order.packToken}` : '';
      keepAlive(
        this.sms.sendSms(order.businessPhone, `Parcela: PAID. The customer paid GHS ${amountDue(order)} for order ${order.reference}. You can pack it now.${link}`),
      ).catch(() => undefined);
    }
    return true;
  }

  /** Marks the rider's share as paid out (or not) for a batch of orders. */
  async riderPayout(orderIds: string[], paid: boolean, actorEmail: string) {
    let updated = 0;
    for (const orderId of [...new Set(orderIds)]) {
      const row = await this.orders.findOne({ orderId }).lean<DeliveryRowSource | null>();
      if (!row || row.paymentStatus !== 'paid') continue;
      await this.orders.updateOne(
        { orderId },
        paid
          ? { $set: { riderPaidAt: new Date(), updatedBy: actorEmail } }
          : { $set: { updatedBy: actorEmail }, $unset: { riderPaidAt: 1 } },
      );
      updated += 1;
    }
    return { updated };
  }

  private split(price: number, commissionPercent: number) {
    return WalletService.split(price, commissionPercent);
  }

  /** Unconfirmed orders: the number on the app icon badge. */
  countNew() {
    return this.orders.countDocuments({ status: 'new', withBusiness: { $ne: true } });
  }

  private publicBase() {
    return (this.config.get<string>('app.publicWebUrl') ?? 'https://www.useparcela.com').replace(/\/$/, '');
  }

  trackUrl(reference: string) {
    return `${this.publicBase()}/d/${reference}`;
  }

  private async findByRateToken(token: string) {
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) throw new NotFoundException('This rating link is not valid.');
    const row = await this.orders.findOne({ rateToken: token }).lean<DeliveryRowSource | null>();
    if (!row) throw new NotFoundException('This rating link is not valid.');
    return row;
  }

  /** Public: what the rating page shows. No phones or addresses. */
  async rateInfo(token: string) {
    const row = await this.findByRateToken(token);
    return {
      reference: row.reference,
      businessName: row.businessName,
      riderFirstName: row.riderName ? firstName(row.riderName) : null,
      rated: Boolean(row.rating),
      stars: row.rating?.stars ?? null,
    };
  }

  /** A rider's stars from customers: the average (one decimal) and how many. */
  async riderRating(phone: string): Promise<{ average: number | null; count: number }> {
    const key = phoneKey(phone);
    const stars = (await this.orders.find({ rating: { $exists: true } }).lean<DeliveryRowSource[]>())
      .filter((o) => o.riderPhone && phoneKey(o.riderPhone) === key)
      .flatMap((o) => (o.rating ? [o.rating.stars] : []));
    if (!stars.length) return { average: null, count: 0 };
    return { average: Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10, count: stars.length };
  }

  /** Public: saves the customer's rating once. Low ratings and problems alert the team. */
  async rate(token: string, input: { stars: number; comment?: string; problem?: string }) {
    const row = await this.findByRateToken(token);
    if (row.rating) throw new BadRequestException('Thanks, this delivery has already been rated.');
    const rating = {
      stars: input.stars,
      comment: input.comment?.trim() || undefined,
      problem: input.problem?.trim() || undefined,
      at: new Date(),
    };
    // Only if not rated yet at this moment, so two quick taps count once.
    const saved = await this.orders.updateOne({ orderId: row.orderId, rating: { $exists: false } }, { $set: { rating } });
    if (saved.modifiedCount !== 1) throw new BadRequestException('Thanks, this delivery has already been rated.');
    // Good news goes to the rider too. Low stars go to the team only.
    if (rating.stars >= 4 && !rating.problem && row.riderPhone) {
      keepAlive(
        this.push.sendToRider(phoneKey(row.riderPhone), {
          title: `You got ${rating.stars} stars!`,
          body: `A customer was happy with delivery ${row.reference}. Well done.`,
          url: '/ride',
          tag: `rating-${row.reference}`,
        }),
      ).catch(() => undefined);
    }
    if (rating.stars <= 2 || rating.problem) {
      this.logger.warn(`Low rating for ${row.reference}: ${rating.stars} stars${rating.problem ? ', problem reported' : ''}`);
      keepAlive(
        this.push.sendToAll({
          title: rating.problem ? `Problem reported: ${row.reference}` : `${rating.stars}-star delivery: ${row.reference}`,
          body: (rating.problem ?? rating.comment ?? `${row.customerName} rated ${rating.stars} out of 5.`).slice(0, 140),
          url: '/platform/deliveries',
        }),
      ).catch(() => undefined);
    }
    return { ok: true };
  }

  /**
   * Deletes an order for good (test orders). Its rider claim and wallet lines go
   * too. Orders paid through Paystack, or whose goods money was sent, are kept.
   */
  async removeOrder(orderId: string) {
    const row = await this.findRaw(orderId);
    if (row.paymentStatus === 'paid' && (row.payReference || row.paymentMethod === 'card')) {
      throw new BadRequestException('This order was paid through Paystack, so it is kept for the records.');
    }
    if (row.goodsPayout) {
      throw new BadRequestException('Goods money was sent to the business for this order, so it is kept for the records.');
    }
    // A copy in the server log, in case it was deleted by mistake.
    this.logger.warn(`Order deleted: ${JSON.stringify(row)}`);
    const walletRemoved = await this.wallet.forgetOrder(orderId);
    await this.claims.deleteMany({ orderId });
    await this.orders.deleteOne({ orderId });
    return { ok: true, reference: row.reference, walletRemoved };
  }

  private async findRaw(orderId: string) {
    const row = await this.orders.findOne({ orderId }).lean<DeliveryRowSource | null>();
    if (!row) throw new NotFoundException('Delivery not found.');
    return row;
  }

  private timelineOf(row: DeliveryRowSource) {
    const list = Array.isArray(row.timeline) ? row.timeline : [];
    const out = list.map((t) => ({ status: t.status, at: iso(t.at) }));
    // Orders saved before the timeline existed still show when they were booked.
    if (!out.some((t) => t.status === 'new')) out.unshift({ status: 'new', at: iso(row.createdAt) });
    return out;
  }

  /** Alerts every device that turned on notifications; returns how many got it. */
  private async pushNewOrder(row: DeliveryRow): Promise<number> {
    try {
      return await this.push.sendToAll({
        title: `New delivery ${row.reference}`,
        body: `${row.businessName}: ${row.pickupArea} to ${row.dropoffArea}, ${row.item} (${row.size}).${this.priceText(row)}`,
        url: `/platform/deliveries?order=${encodeURIComponent(row.id)}`,
        orderId: row.id,
        tag: `delivery-${row.reference}`,
        badge: await this.countNew(),
      });
    } catch (err) {
      this.logger.error(`Push failed for ${row.reference}: ${String(err)}`);
      return 0;
    }
  }

  private teamPhones(): string[] {
    const list = this.config.get<string>('delivery.alertPhones') ?? '';
    const fallback = this.config.get<string>('platform.adminPhone') ?? '';
    return [...new Set((list || fallback).split(',').map((p) => p.trim()).filter(Boolean))];
  }

  private priceText(row: DeliveryRow) {
    if (row.estimateLow == null || row.estimateHigh == null) return '';
    return row.estimateHigh > row.estimateLow
      ? ` GHS ${row.estimateLow}-${row.estimateHigh}.`
      : ` GHS ${row.estimateLow}.`;
  }

  /** Customer + business SMS, push to installed apps, SMS to team phones. */
  private async afterCreate(row: DeliveryRow, packToken?: string) {
    const link = this.trackUrl(row.reference);
    const holding = row.waitForPacking && !row.packedAt;
    const toHub = row.holdFor === 'at-pickup';
    const hub = toHub ? await this.getPickupHub(row.hubCity ?? 'Accra') : null;

    const unpaid = this.waitsForPayment(row) ? 'NOT PAID YET: wait for our PAID text before you pack. ' : '';

    // Still with the business: the team hears about it when the business sends it.
    const alerting = row.withBusiness ? Promise.resolve(0) : this.alertTeam(row);
    // Orders waiting for packing reach riders only when the business presses "Packed".
    const offering = holding ? Promise.resolve(0) : this.pushToOnlineRiders(row);
    const [customerSms, businessSms] = await Promise.all([
      this.sms.sendSms(
        row.customerPhone,
        `Hi ${firstName(row.customerName)}, ${row.businessName} is sending you a parcel with Parcela. ` +
          `Tracking code: ${row.reference}. ${row.payLink ? 'Follow it and pay online' : 'Follow it'} here: ${link}`,
      ),
      this.sms.sendSms(
        row.businessPhone,
        toHub && packToken && hub
          ? `Parcela: order ${row.reference} received. ${unpaid}Pack it and bring it to our pickup point: ${[hub.area, hub.address].filter(Boolean).join(', ')}. ` +
              `When it's packed, tap: ${this.publicBase()}/packed/${packToken} `
          : holding && packToken
          ? `Parcela: order ${row.reference} received. ${unpaid}PICKUP CODE: ${row.pickupCode}. ` +
              `When it's packed, tap to call a rider: ${this.publicBase()}/packed/${packToken} ` +
              `Only hand the parcel to a Parcela rider who tells you the code.`
          : `Parcela: order ${row.reference} received. ${unpaid}PICKUP CODE: ${row.pickupCode}. ` +
              `Only hand the parcel to a Parcela rider who tells you this code. Track: ${link}`,
      ),
    ]);

    const teamAlerts = await alerting;
    const ridersPushed = await offering;
    this.logger.log(
      `New delivery ${row.reference}: customer SMS ${customerSms ? 'ok' : 'failed'}, ` +
        `business SMS ${businessSms ? 'ok' : 'failed'}, riders ${ridersPushed}, ` +
        (row.withBusiness ? 'still with the business' : `team alerts ${teamAlerts}`),
    );
  }

  /** A new order for the team: push to installed apps and SMS to the team phones. */
  private async alertTeam(row: DeliveryRow): Promise<number> {
    const toHub = row.holdFor === 'at-pickup';
    const holding = row.waitForPacking && !row.packedAt;
    const pushed = await this.pushNewOrder(row);
    const phones = this.teamPhones();
    let teamSms = 0;
    if (phones.length === 0) {
      this.logger.warn(`New delivery ${row.reference}: no DELIVERY_ALERT_PHONES set, team SMS skipped`);
    } else {
      const message =
        `Parcela: new delivery ${row.reference}. ${row.businessName} (${row.businessPhone}), ` +
        `${row.pickupArea} to ${row.dropoffArea}, ${row.item} (${row.size}).${this.priceText(row)} ` +
        (toHub ? 'Riders are alerted when you tick it Arrived at the pickup point. ' : holding ? 'Riders are alerted when the business marks it packed. ' : '') +
        `Check the dashboard.`;
      for (const phone of phones) {
        if (await this.sms.sendSms(phone, message)) teamSms += 1;
      }
    }
    await this.orders.updateOne({ orderId: row.id }, { $set: { alertsSent: teamSms + pushed } });
    return teamSms + pushed;
  }

  /** Lets the customer know when the parcel is on the way and when it arrives. */
  private async notifyCustomerOfStatus(row: DeliveryRow) {
    const link = this.trackUrl(row.reference);
    const rider = row.riderName ? ` Your rider is ${firstName(row.riderName)}.` : '';
    let rateLink = '';
    if (row.status === 'delivered') {
      // Marked delivered twice: the link in the first SMS keeps working.
      const token = (await this.findRaw(row.id)).rateToken ?? randomBytes(9).toString('base64url');
      await this.orders.updateOne({ orderId: row.id }, { $set: { rateToken: token } });
      rateLink = `${this.publicBase()}/rate/${token}`;
    }
    const text =
      row.status === 'picked_up'
        ? `Parcela: your parcel from ${row.businessName} is on the way.${rider} Track ${row.reference}: ${link}`
        : row.status === 'delivered'
          ? `Hi ${firstName(row.customerName)}, your parcel from ${row.businessName} has been delivered. Thank you for using Parcela! ${row.riderName ? `How was your rider, ${firstName(row.riderName)}?` : 'How did we do?'} Tap to give stars: ${rateLink} Any issue? Call 0536353665.`
          : null;
    if (text) await this.sms.sendSms(row.customerPhone, text);
  }

  private async newReference(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const bytes = randomBytes(6);
      const code = Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
      const reference = `PD-${code}`;
      if (!(await this.orders.exists({ reference }))) return reference;
    }
    return `PD-${Date.now().toString(36).toUpperCase()}`;
  }

  private toRow(row: DeliveryRowSource) {
    return {
      id: row.orderId,
      reference: row.reference,
      pickupCode: row.pickupCode ?? null,
      trackUrl: this.trackUrl(row.reference),
      status: row.status,
      timeline: this.timelineOf(row),
      city: row.city,
      businessName: row.businessName,
      businessPhone: row.businessPhone,
      pickupArea: row.pickupArea,
      pickupAddress: row.pickupAddress,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      dropoffArea: row.dropoffArea,
      dropoffAddress: row.dropoffAddress,
      item: row.item,
      size: row.size,
      notes: row.notes ?? null,
      estimateLow: row.estimateLow ?? null,
      estimateHigh: row.estimateHigh ?? null,
      payChoice: row.payChoice ?? null,
      businessCollects: Boolean(row.businessCollects),
      waitForPacking: Boolean(row.waitForPacking),
      packedAt: row.packedAt ? iso(row.packedAt) : null,
      withBusiness: Boolean(row.withBusiness),
      holdFor: row.holdFor ?? (row.waitForPacking ? 'packed' : null),
      hubCity: row.hubCity ?? null,
      arrivedAt: row.arrivedAt ? iso(row.arrivedAt) : null,
      businessPickupArea: row.businessPickupArea ?? null,
      riderName: row.riderName ?? null,
      riderPhone: row.riderPhone ?? null,
      riderAssignedAt: row.riderAssignedAt ? iso(row.riderAssignedAt) : null,
      price: row.price ?? null,
      collectGoods: Boolean(row.collectGoods),
      goodsAmount: row.goodsAmount ?? null,
      amountDue: amountDue(row),
      goodsPayout: row.goodsPayout ?? null,
      goodsFee: row.goodsFee ?? null,
      goodsPaidAt: row.goodsPaidAt ? iso(row.goodsPaidAt) : null,
      // How the business got its goods money: Paystack split, a Parcela transfer, or by hand.
      goodsPaidBy: !row.goodsPayoutRef
        ? null
        : row.goodsPayoutRef.startsWith('split-')
          ? 'split'
          : row.goodsPayoutRef.startsWith('biz-')
            ? 'transfer'
            : 'hand',
      paymentStatus: row.paymentStatus ?? 'unpaid',
      paymentMethod: row.paymentMethod ?? null,
      payLink: row.payLink ?? null,
      cashWithRider: Boolean(row.cashWithRider),
      paidAt: row.paidAt ? iso(row.paidAt) : null,
      commissionPercent: row.commissionPercent ?? null,
      parcelaShare: row.parcelaShare ?? null,
      riderShare: row.riderShare ?? null,
      riderPaidAt: row.riderPaidAt ? iso(row.riderPaidAt) : null,
      deliveryConfirmedAt: row.deliveryConfirmedAt ? iso(row.deliveryConfirmedAt) : null,
      deliveryConfirmedBy: row.deliveryConfirmedBy ?? null,
      source: row.source ?? 'book',
      businessId: row.businessId ?? null,
      externalRef: row.externalRef ?? null,
      alertsSent: row.alertsSent ?? 0,
      updatedBy: row.updatedBy ?? null,
      rating: row.rating
        ? { stars: row.rating.stars, comment: row.rating.comment ?? null, problem: row.rating.problem ?? null, at: iso(row.rating.at) }
        : null,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }
}
