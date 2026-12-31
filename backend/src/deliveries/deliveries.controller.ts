import { SmsService } from '../sms/sms.service';
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, Headers, HttpCode, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ConfirmPasswordDto } from '../platform/dto/platform-login.dto';
import { PlatformAuditService } from '../platform/services/platform-audit.service';
import { PlatformAuthService as PlatformAuth } from '../platform/services/platform-auth.service';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../platform/guards/platform-auth.guard';
import type { PlatformAuthService } from '../platform/services/platform-auth.service';
import {
  AssignRiderDto,
  CreateDeliveryOrderDto,
  DeliveryPricingDto,
  AccraZonesDto,
  PickupHubDto,
  MarkArrivedDto,
  DeliverySettingsDto,
  IncomingOrderDto,
  IncomingQuoteDto,
  RateDeliveryDto,
  RecordPaymentDto,
  RiderPayoutDto,
  SetPriceDto,
  SetGoodsDto,
  SetPayChoiceDto,
  ShopOrderDto,
  TeamOrderDto,
  UpdateDeliveryStatusDto,
} from './delivery-order.dto';
import { checkWebsite, secureUrl } from './website-check';
import { CheckWebsiteDto, CreateBusinessDto, UpdateBusinessDto } from './delivery-business.dto';
import { BusinessesService, pickupFor, pickupPointsOf } from './businesses.service';
import { CreateRiderDto, UpdateRiderDto } from './delivery-rider.dto';
import { OfficeHandInDto, RiderDocumentDto, RiderMomoDecisionDto, RiderPhotoDecisionDto, RiderReviewDto, SettleWithdrawalDto } from './rider-app.dto';
import { WalletService } from './wallet.service';
import { PaystackService } from './paystack.service';
import { BusinessPayoutsService } from './business-payouts.service';
import { RidersService } from './riders.service';
import { DeliveriesService } from './deliveries.service';
import { PushSubscribeDto, PushUnsubscribeDto } from './push.dto';
import { PushService } from './push.service';
import { parseStoreOrder } from './store-orders';
import { pricedPlaces } from './delivery-pricing';

type PlatformRequest = {
  platform: Awaited<ReturnType<PlatformAuthService['resolveAdminFromToken']>>;
};

/** Public: the /book wizard posts here before opening WhatsApp. */
@Controller('deliveries')
export class PublicDeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@Body() dto: CreateDeliveryOrderDto) {
    return this.deliveries.create(dto);
  }

  /** Delivery prices for the booking pages. Public: the same prices the website shows. */
  @Get('pricing')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  pricing() {
    return this.deliveries.publicPricing();
  }

  /** Parcela's pickup points, for "Our locations" on the website. */
  @Get('locations')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  locations() {
    return this.deliveries.locations();
  }

  /** The business's "Packed" page (/packed/TOKEN), from the link in its order SMS. */
  @Get('packed/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  packing(@Param('token') token: string) {
    return this.deliveries.packingByToken(token);
  }

  /** The business pressed "Packed, call rider": riders are alerted now. */
  @Post('packed/:token')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  pack(@Param('token') token: string) {
    return this.deliveries.packByToken(token);
  }

  /** Customer tracking page (/d/PD-XXXXXX). Shows no phones, addresses or codes. */
  @Get('track/:code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  track(@Param('code') code: string) {
    return this.deliveries.track(code);
  }

  /** Customer rating page (/rate/TOKEN), from the link in the delivered SMS. */
  @Get('rate/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  rateInfo(@Param('token') token: string) {
    return this.deliveries.rateInfo(token);
  }

  @Post('rate/:token')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  rate(@Param('token') token: string, @Body() dto: RateDeliveryDto) {
    return this.deliveries.rate(token, dto);
  }
}

/** Platform control room: list website deliveries and move them along. */
@Controller('platform/deliveries')
@UseGuards(PlatformAuthGuard)
@SkipThrottle({ auth: true })
export class PlatformDeliveriesController {
  constructor(
    private readonly deliveries: DeliveriesService,
    private readonly push: PushService,
    private readonly businesses: BusinessesService,
    private readonly sms: SmsService,
    private readonly audit: PlatformAuditService,
  ) {}

  /** Who changed money on an order, for the audit log. */
  private note(req: PlatformRequest, action: string, detail: string) {
    return this.audit.record({ action, detail, actorEmail: req.platform.admin.email }).catch(() => undefined);
  }

  /** Every SMS sent, newest first, and the credits left. */
  @Get('sms-log')
  async smsLog() {
    const [messages, credits] = await Promise.all([this.sms.recent(), this.sms.credits()]);
    return { enabled: this.sms.enabled, credits, messages };
  }

  @Get()
  list() {
    return this.deliveries.list();
  }

  /** Placed on a business's website, not packed and sent to Parcela yet. */
  @Get('with-business')
  withBusiness() {
    return this.deliveries.listWithBusiness();
  }

  /** The team types in an order (WhatsApp, SMS alert, phone call). Same alerts as /book. */
  @Post()
  async createForTeam(@Body() dto: TeamOrderDto) {
    const { businessId, orderNumber, channel, pickupPoint, ...order } = dto;
    if (businessId) {
      // Pickup details always come from the business's profile.
      const b = await this.businesses.findById(businessId);
      Object.assign(order, {
        businessName: b.name,
        businessPhone: b.phone,
        ...pickupFor(b, { index: pickupPoint }),
      });
    }
    const created = await this.deliveries.create(order, {
      source: channel,
      businessId,
      externalRef: orderNumber,
    });
    if (businessId) await this.businesses.markOrderReceived(businessId);
    return created;
  }

  @Get('settings')
  settings() {
    return this.deliveries.getSettings();
  }

  @Patch('settings')
  async updateSettings(@Body() dto: DeliverySettingsDto, @Req() req: PlatformRequest) {
    // Parcela's share changes every rider's pay: the owner only.
    if (req.platform.admin.role !== 'owner') throw new ForbiddenException('Only the owner can change Parcela\'s share.');
    const result = await this.deliveries.updateSettings(dto.commissionPercent, req.platform.admin.email);
    await this.note(req, 'Parcela share changed', `${dto.commissionPercent}%`);
    return result;
  }

  @Get('pricing')
  pricing() {
    return this.deliveries.getPricing();
  }

  /** Delivery prices customers see when booking: the owner only. */
  @Put('pricing')
  async updatePricing(@Body() dto: DeliveryPricingDto, @Req() req: PlatformRequest) {
    if (req.platform.admin.role !== 'owner') throw new ForbiddenException('Only the owner can change delivery prices.');
    const result = await this.deliveries.updatePricing(dto.pricing, req.platform.admin.email);
    await this.note(req, 'Delivery prices changed', `${result.routes.length} route price(s), cap GHS ${result.maxPrice}`);
    return result;
  }

  /** Parcela's pickup point in Accra (where businesses bring parcels). */
  @Get('pickup-hub')
  pickupHub(@Query('city') city?: string) {
    return this.deliveries.getPickupHub(city || 'Accra');
  }

  @Put('pickup-hub')
  async savePickupHub(@Body() dto: PickupHubDto, @Req() req: PlatformRequest) {
    const hub = await this.deliveries.savePickupHub(dto, req.platform.admin.email);
    await this.note(req, 'Pickup point changed', [hub.area, hub.address].filter(Boolean).join(', '));
    return hub;
  }

  /** Zone prices for admin: the draft and what is live. */
  @Get('accra-zones')
  accraZones() {
    return this.deliveries.getAccraZones();
  }

  /** Save the Accra zone draft, or publish it: the owner only. */
  @Put('accra-zones')
  async saveAccraZones(@Body() dto: AccraZonesDto, @Req() req: PlatformRequest) {
    if (req.platform.admin.role !== 'owner') throw new ForbiddenException('Only the owner can change delivery prices.');
    const result = await this.deliveries.saveAccraZones(dto.prices, dto.busy, dto.publish === true, req.platform.admin.email);
    if (dto.publish) await this.note(req, 'Accra zone prices published', `${Object.keys(result.live).length} place(s)`);
    return result;
  }

  /** Mark riders' shares as paid out for a batch of deliveries. */
  @Post('payouts')
  async payouts(@Body() dto: RiderPayoutDto, @Req() req: PlatformRequest) {
    const result = await this.deliveries.riderPayout(dto.orderIds, dto.paid, req.platform.admin.email);
    await this.note(req, dto.paid ? 'Rider payout marked paid' : 'Rider payout undone', `${result.updated} order(s)`);
    return result;
  }

  /** Public VAPID key + current badge count, for the Deliveries app. */
  @Get('push/config')
  async pushConfig() {
    return {
      enabled: this.push.enabled,
      publicKey: this.push.publicKey,
      newCount: await this.deliveries.countNew(),
    };
  }

  @Post('push/subscribe')
  subscribe(@Body() dto: PushSubscribeDto, @Req() req: PlatformRequest) {
    return this.push.subscribe(dto, req.platform.admin.email);
  }

  @Post('push/unsubscribe')
  unsubscribe(@Body() dto: PushUnsubscribeDto) {
    return this.push.unsubscribe(dto.endpoint);
  }

  /** Sends a test notification to every device, so the team can check a phone. */
  @Post('push/test')
  async test() {
    const sent = await this.push.sendToAll({
      title: 'Parcela alerts are on',
      body: 'You will get a notification like this for every new delivery order.',
      url: '/platform/deliveries',
      tag: 'parcela-test',
      badge: await this.deliveries.countNew(),
    });
    return { sent };
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateDeliveryStatusDto,
    @Req() req: PlatformRequest,
  ) {
    return this.deliveries.updateStatus(id, dto.status, req.platform.admin.email);
  }

  @Patch(':id/goods')
  async setGoods(@Param('id') id: string, @Body() dto: SetGoodsDto, @Req() req: PlatformRequest) {
    const row = await this.deliveries.setGoods(id, dto.goodsAmount, req.platform.admin.email);
    await this.note(req, 'Goods price set', `${row.reference}: GHS ${dto.goodsAmount}`);
    return row;
  }

  @Patch(':id/pay-choice')
  async setPayChoice(@Param('id') id: string, @Body() dto: SetPayChoiceDto, @Req() req: PlatformRequest) {
    const row = await this.deliveries.setPayChoice(id, dto.payChoice, req.platform.admin.email);
    await this.note(req, 'Payment choice changed', `${row.reference}: ${dto.payChoice === 'on-delivery' ? 'rider collects the money' : 'customer pays online'}`);
    return row;
  }

  @Patch(':id/price')
  async setPrice(@Param('id') id: string, @Body() dto: SetPriceDto, @Req() req: PlatformRequest) {
    const row = await this.deliveries.setPrice(id, dto.price, req.platform.admin.email);
    await this.note(req, 'Delivery price set', `${row.reference}: GHS ${dto.price}`);
    return row;
  }

  /** The team presses "Packed, call rider" for the business. */
  /** The team called the customer: the parcel arrived, so the rider is paid. */
  @Post(':id/confirm-delivery')
  async confirmDelivery(@Param('id') id: string, @Req() req: PlatformRequest) {
    const row = await this.deliveries.confirmDelivery(id, req.platform.admin.email);
    await this.note(req, 'Delivery confirmed', `${row.reference}: rider ${row.riderName ?? ''} released for payment`);
    return row;
  }

  @Post(':id/packed')
  async markPacked(@Param('id') id: string, @Req() req: PlatformRequest) {
    const { row } = await this.deliveries.markPacked(id, req.platform.admin.email);
    await this.note(req, 'Order marked packed', `${row.reference}: riders alerted`);
    return row;
  }

  /** Delete a test order for good. */
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: PlatformRequest) {
    const out = await this.deliveries.removeOrder(id);
    const wallet = out.walletRemoved ? `: rider wallet lines removed (GHS ${out.walletRemoved})` : '';
    await this.note(req, 'Order deleted', `${out.reference}${wallet}`);
    return out;
  }

  /** The team ticks "Arrived at the pickup point": riders are alerted now. */
  @Post(':id/arrived')
  async markArrived(@Param('id') id: string, @Body() dto: MarkArrivedDto, @Req() req: PlatformRequest) {
    const { row } = await this.deliveries.markArrived(id, req.platform.admin.email, dto.riderId);
    await this.note(req, 'Order arrived at pickup point', `${row.reference}: ${dto.riderId ? 'one rider alerted (test)' : 'riders alerted'}`);
    return row;
  }

  /** Text the customer a Paystack link to pay the delivery fee. */
  @Post(':id/pay-link')
  sendPayLink(@Param('id') id: string, @Req() req: PlatformRequest) {
    return this.deliveries.sendPayLink(id, req.platform.admin.email);
  }

  @Patch(':id/payment')
  async recordPayment(@Param('id') id: string, @Body() dto: RecordPaymentDto, @Req() req: PlatformRequest) {
    const row = await this.deliveries.recordPayment(id, dto, req.platform.admin.email);
    await this.note(
      req,
      dto.paid ? 'Payment recorded' : 'Payment undone',
      `${row.reference}${dto.paid ? `: GHS ${row.price} by ${dto.method ?? 'momo'}` : ''}`,
    );
    return row;
  }

  @Patch(':id/rider')
  assignRider(@Param('id') id: string, @Body() dto: AssignRiderDto, @Req() req: PlatformRequest) {
    return this.deliveries.assignRider(id, dto, req.platform.admin.email);
  }
}

/** Platform control room: businesses onboarded to use Parcela delivery. */
@Controller('platform/businesses')
@UseGuards(PlatformAuthGuard)
@SkipThrottle({ auth: true })
export class PlatformBusinessesController {
  constructor(
    private readonly businesses: BusinessesService,
    private readonly deliveries: DeliveriesService,
    private readonly auth: PlatformAuth,
    private readonly audit: PlatformAuditService,
    private readonly payouts: BusinessPayoutsService,
    private readonly paystack: PaystackService,
  ) {}

  @Get()
  list() {
    return this.businesses.list();
  }

  @Post()
  create(@Body() dto: CreateBusinessDto, @Req() req: PlatformRequest) {
    return this.businesses.create(dto, req.platform.admin.email);
  }

  /** What each "one payment" business is owed. */
  @Get('payouts')
  payoutSummary() {
    return this.payouts.summary();
  }

  /** Ghana banks for the payout form (empty until Paystack is set up). */
  @Get('banks')
  banks() {
    return this.paystack.listBanks();
  }

  @Get(':id/payouts')
  businessPayouts(@Param('id') id: string) {
    return this.payouts.ordersOf(id);
  }

  /** Send what the business is owed now, through Paystack. */
  @Post(':id/payouts/pay')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async payBusiness(@Param('id') id: string, @Req() req: PlatformRequest) {
    const result = await this.payouts.payBusiness(id, req.platform.admin.email);
    await this.audit.record({
      action: 'Business payout sent',
      detail: `${id}: GHS ${result.amount}`,
      actorEmail: req.platform.admin.email,
    });
    return result;
  }

  /** The team sent the goods money by hand. */
  @Post(':id/payouts/manual')
  @HttpCode(200)
  async markPaidByHand(@Param('id') id: string, @Req() req: PlatformRequest) {
    const result = await this.payouts.markPaidByHand(id, req.platform.admin.email);
    await this.audit.record({
      action: 'Business payout marked paid by hand',
      detail: `${id}: GHS ${result.amount}`,
      actorEmail: req.platform.admin.email,
    });
    return result;
  }

  /** Is this business's website online and working? Nothing is saved. */
  @Post('check-website')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  checkWebsite(@Body() dto: CheckWebsiteDto) {
    return checkWebsite(dto.url);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBusinessDto, @Req() req: PlatformRequest) {
    return this.businesses.update(id, dto, req.platform.admin.email);
  }

  /** Show the order key: only after the admin re-enters their password. */
  @Post(':id/order-key/reveal')
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  @SkipThrottle({ auth: false })
  async revealKey(@Param('id') id: string, @Body() dto: ConfirmPasswordDto, @Req() req: PlatformRequest) {
    await this.auth.assertPassword(req.platform.admin.id, dto.password);
    const result = await this.businesses.revealKey(id);
    const business = await this.businesses.findById(id);
    await this.audit.record({
      action: 'Order key viewed',
      detail: business.name,
      actorEmail: req.platform.admin.email,
    });
    return result;
  }

  /** Make a new order key (password required); the old one stops working at once. */
  @Post(':id/order-key')
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  @SkipThrottle({ auth: false })
  async rotateKey(@Param('id') id: string, @Body() dto: ConfirmPasswordDto, @Req() req: PlatformRequest) {
    await this.auth.assertPassword(req.platform.admin.id, dto.password);
    const result = await this.businesses.rotateKey(id, req.platform.admin.email);
    await this.audit.record({
      action: 'Order key replaced',
      detail: result.business.name,
      actorEmail: req.platform.admin.email,
    });
    return result;
  }

  /** A real test order through the website path, without the key leaving the server. */
  @Post(':id/test-order')
  async testOrder(@Param('id') id: string) {
    const b = await this.businesses.findById(id);
    const order = await this.deliveries.create(
      {
        businessName: b.name,
        businessPhone: b.phone,
        ...pickupFor(b),
        customerName: `${b.name} (test)`,
        customerPhone: b.phone,
        dropoffArea: b.area,
        dropoffAddress: b.address || b.area,
        item: 'Test order',
        size: 'small',
        notes: 'Test order from the Parcela platform. Cancel it when you have seen it arrive.',
      },
      { source: 'website', businessId: b.businessId, externalRef: 'TEST', test: true },
    );
    await this.businesses.markOrderReceived(b.businessId);
    return { reference: order.reference, trackUrl: order.trackUrl, status: order.status };
  }
}

/**
 * Orders sent straight from a business's own website checkout (sites BigM
 * built, or any site we connect). Same alerts as /book: push, bell, SMS.
 */
@Controller('deliveries/incoming')
export class IncomingOrdersController {
  constructor(
    private readonly deliveries: DeliveriesService,
    private readonly businesses: BusinessesService,
  ) {}

  @Post()
  @HttpCode(201)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async receive(@Headers('x-parcela-key') key: string | undefined, @Body() dto: IncomingOrderDto) {
    const business = await this.businesses.findByKey(key?.trim());
    // A website retrying after a lost reply gets the first delivery back, not a second one.
    const existing = dto.orderNumber?.trim() ? await this.deliveries.findExisting(business.businessId, dto.orderNumber.trim()) : null;
    if (existing) return { ...existing, duplicate: true };
    const returnUrl = secureUrl(dto.returnUrl);
    const notifyUrl = secureUrl(dto.notifyUrl);
    if (dto.returnUrl?.trim() && !returnUrl) throw new BadRequestException('returnUrl must be a public https:// address.');
    if (dto.notifyUrl?.trim() && !notifyUrl) throw new BadRequestException('notifyUrl must be a public https:// address.');
    const order = await this.deliveries.create(
      {
        businessName: business.name,
        businessPhone: business.phone,
        ...pickupFor(business, { area: dto.pickupArea }),
        customerName: dto.customerName,
        customerPhone: dto.customerPhone,
        dropoffArea: dto.dropoffArea,
        dropoffAddress: dto.dropoffAddress,
        item: dto.item,
        size: dto.size ?? 'small',
        notes: dto.notes,
        goodsAmount: dto.goodsAmount,
        payChoice: dto.payChoice,
      },
      { source: 'website', businessId: business.businessId, externalRef: dto.orderNumber, returnUrl, notifyUrl },
    );
    await this.businesses.markOrderReceived(business.businessId);
    // The pickup code is not returned: it goes to the business by SMS only.
    // payUrl: where the shop sends a customer who chose to pay online, or null.
    return { reference: order.reference, trackUrl: order.trackUrl, status: order.status, payUrl: order.payUrl };
  }

  /**
   * The delivery price for the checkout, from Parcela's price list. price is null
   * when there is no set price for that place (Parcela confirms it by SMS).
   */
  @Get('quote')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async quote(@Headers('x-parcela-key') key: string | undefined, @Query() q: IncomingQuoteDto) {
    const business = await this.businesses.findByKey(key?.trim());
    const pickup = pickupFor(business, { area: q.pickupArea });
    const size = q.size ?? 'small';
    const dropoffArea = q.dropoffArea.trim();
    const listed = await this.deliveries.listedPrice(pickup.pickupArea, dropoffArea, size);
    return { pickupArea: pickup.pickupArea, dropoffArea, size, price: listed?.high ?? null, currency: 'GHS' };
  }

  /** "Send to Parcela": the order is packed. Parcela's team hears about it now, and riders after that. */
  @Post(':reference/packed')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async packed(@Headers('x-parcela-key') key: string | undefined, @Param('reference') reference: string) {
    const business = await this.businesses.findByKey(key?.trim());
    return this.deliveries.packForBusiness(business.businessId, reference);
  }

  /** Their pickup places and the places with a set delivery price, for the checkout's lists. */
  @Get('areas')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async areas(@Headers('x-parcela-key') key: string | undefined) {
    const business = await this.businesses.findByKey(key?.trim());
    return {
      pickupPlaces: pickupPointsOf(business).map((p) => p.area),
      areas: pricedPlaces(await this.deliveries.getPricing()),
    };
  }
}

/**
 * Shopify / WooCommerce "private link": the store's order webhook points at
 * /api/deliveries/store/<order key>. Every order comes here; we keep the ones
 * where the customer chose Parcela delivery.
 */
@Controller('deliveries/store')
export class StoreOrdersController {
  constructor(
    private readonly deliveries: DeliveriesService,
    private readonly businesses: BusinessesService,
  ) {}

  @Post(':key')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async receive(
    @Param('key') key: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | undefined>,
  ) {
    const business = await this.businesses.findByKey(key?.trim());
    const parsed = parseStoreOrder(body, headers);
    // Store data isn't checked by our forms: cut every field to the lengths the forms allow.
    const clip = (v: string | undefined, n: number) => (v ?? '').slice(0, n);
    const order = parsed && {
      ...parsed,
      orderNumber: clip(parsed.orderNumber, 60),
      customerName: clip(parsed.customerName, 80),
      customerPhone: clip(parsed.customerPhone, 20),
      dropoffArea: clip(parsed.dropoffArea, 80),
      dropoffAddress: clip(parsed.dropoffAddress, 200),
      item: clip(parsed.item, 150),
      notes: parsed.notes ? clip(parsed.notes, 300) : undefined,
    };
    // WooCommerce pings the link when it is saved; answer OK so the webhook stays on.
    if (!order) return { ok: true, kept: false, reason: 'Not an order.' };
    if (!order.choseParcela) return { ok: true, kept: false, reason: 'Customer did not choose Parcela delivery.' };

    const existing = await this.deliveries.findExisting(business.businessId, order.orderNumber);
    if (existing) return { ok: true, kept: true, duplicate: true, ...existing };

    const created = await this.deliveries.create(
      {
        businessName: business.name,
        businessPhone: business.phone,
        ...pickupFor(business),
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        dropoffArea: order.dropoffArea,
        dropoffAddress: order.dropoffAddress,
        item: order.item,
        size: 'small',
        notes: [order.notes, order.customerPhone ? '' : 'No customer phone in the store order.']
          .filter(Boolean)
          .join(' '),
      },
      { source: order.platform, businessId: business.businessId, externalRef: order.orderNumber },
    );
    await this.businesses.markOrderReceived(business.businessId);
    return { ok: true, kept: true, reference: created.reference, trackUrl: created.trackUrl };
  }
}

/**
 * A business's own "Deliver with Parcela" page (useparcela.com/shop/<slug>),
 * for Instagram bios and chats. The customer fills in where it goes.
 */
@Controller('deliveries/shop')
export class ShopLinkController {
  constructor(
    private readonly deliveries: DeliveriesService,
    private readonly businesses: BusinessesService,
  ) {}

  @Get(':slug')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async shop(@Param('slug') slug: string) {
    const b = await this.businesses.findBySlug(slug);
    return { slug: b.bookingSlug, name: b.name, area: b.area, areas: pickupPointsOf(b).map((p) => p.area), open: b.status !== 'paused', paidToBusiness: b.paymentMode === 'business-collects' };
  }

  @Post(':slug')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  async book(@Param('slug') slug: string, @Body() dto: ShopOrderDto) {
    const b = await this.businesses.findBySlug(slug);
    const { pickupPoint, ...details } = dto;
    if (b.status === 'paused') throw new ForbiddenException('This shop is not taking Parcela deliveries right now.');
    const order = await this.deliveries.create(
      {
        ...details,
        businessName: b.name,
        businessPhone: b.phone,
        ...pickupFor(b, { index: pickupPoint }),
      },
      { source: 'link', businessId: b.businessId },
    );
    await this.businesses.markOrderReceived(b.businessId);
    // The pickup code goes to the business by SMS, never to the customer.
    return { reference: order.reference, trackUrl: order.trackUrl, status: order.status };
  }
}

/** Public: the QR code on a rider's ID card opens /r/PR-0007, which checks here. */
@Controller('riders')
export class PublicRidersController {
  constructor(private readonly riders: RidersService) {}

  @Get('verify/:code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  verify(@Param('code') code: string) {
    return this.riders.verify(code);
  }
}

@Controller('platform/riders')
@UseGuards(PlatformAuthGuard)
@SkipThrottle({ auth: true })
export class PlatformRidersController {
  constructor(
    private readonly riders: RidersService,
    private readonly wallet: WalletService,
    private readonly paystack: PaystackService,
    private readonly audit: PlatformAuditService,
  ) {}

  /** Every rider's wallet, and whether Paystack is on. */
  @Get('wallets')
  async wallets() {
    return { paystack: this.paystack.mode, riders: await this.wallet.overview() };
  }

  @Get(':id/wallet')
  riderWallet(@Param('id') id: string) {
    return this.wallet.riderWallet(id);
  }

  /** Cash the rider handed in at the office. */
  @Post(':id/wallet/hand-in')
  async officeHandIn(@Param('id') id: string, @Body() dto: OfficeHandInDto, @Req() req: PlatformRequest) {
    // Same request sent twice (double click, retry) is only counted once.
    const ref = dto.requestId ? `office-${id}-${dto.requestId}` : `office-${id}-${dto.amount}-${Math.floor(Date.now() / 60_000)}`;
    const { added } = await this.wallet.recordHandIn(id, dto.amount, ref, req.platform.admin.email);
    if (added) {
      await this.audit
        .record({ action: 'Cash hand-in recorded', detail: `${id}: GHS ${dto.amount}`, actorEmail: req.platform.admin.email })
        .catch(() => undefined);
    }
    return this.wallet.riderWallet(id);
  }

  /** The team paid a rider by hand (when Paystack is off): take it out of their wallet. */
  @Post(':id/wallet/paid-out')
  async paidOutByHand(@Param('id') id: string, @Body() dto: OfficeHandInDto, @Req() req: PlatformRequest) {
    const result = await this.wallet.recordManualPayout(id, dto.amount, req.platform.admin.email);
    await this.audit
      .record({ action: 'Rider paid by hand', detail: `${id}: GHS ${dto.amount}`, actorEmail: req.platform.admin.email })
      .catch(() => undefined);
    return result;
  }

  /** A withdrawal waiting to be paid by hand: mark it sent, or failed. */
  @Post('wallet/withdrawals/:entryId')
  async settleWithdrawal(@Param('entryId') entryId: string, @Body() dto: SettleWithdrawalDto, @Req() req: PlatformRequest) {
    const result = await this.wallet.settleWithdrawal(entryId, dto.result, req.platform.admin.email);
    await this.audit
      .record({ action: `Withdrawal marked ${dto.result}`, detail: entryId, actorEmail: req.platform.admin.email })
      .catch(() => undefined);
    return result;
  }

  @Get()
  list() {
    return this.riders.list();
  }

  @Post()
  create(@Body() dto: CreateRiderDto, @Req() req: PlatformRequest) {
    return this.riders.create(dto, req.platform.admin.email);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateRiderDto, @Req() req: PlatformRequest) {
    return this.riders.update(id, dto, req.platform.admin.email);
  }

  /** The photos sent with the application (Ghana Card, licence, selfie...). */
  /** ID documents: never cached, and every view is recorded. */
  @Get(':id/documents')
  @Header('Cache-Control', 'no-store')
  documents(@Param('id') id: string, @Req() req: PlatformRequest) {
    return this.riders.documents(id, req.platform.admin.email);
  }

  /** Ask riders who joined before for photos of their motorbike. */
  @Post('bike-photos/ask')
  askBikePhotos(@Req() req: PlatformRequest) {
    return this.riders.askBikePhotos(req.platform.admin.email);
  }

  @Post(':id/review')
  review(@Param('id') id: string, @Body() dto: RiderReviewDto, @Req() req: PlatformRequest) {
    return this.riders.review(id, dto.decision, dto.note, req.platform.admin.email);
  }

  @Post(':id/momo')
  decideMomo(@Param('id') id: string, @Body() dto: RiderMomoDecisionDto, @Req() req: PlatformRequest) {
    return this.riders.decideMomo(id, dto.decision, req.platform.admin.email);
  }

  @Post(':id/photo')
  decidePhoto(@Param('id') id: string, @Body() dto: RiderPhotoDecisionDto, @Req() req: PlatformRequest) {
    return this.riders.decidePhoto(id, dto.decision, dto.requestedAt, req.platform.admin.email);
  }

  /** Upload a document photo collected in person. */
  @Put(':id/documents')
  saveDocument(@Param('id') id: string, @Body() dto: RiderDocumentDto, @Req() req: PlatformRequest) {
    return this.riders.saveDocument(id, dto.kind, dto.image, req.platform.admin.email);
  }

  /** Text the rider a new password for the rider app. */
  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: PlatformRequest) {
    return this.riders.remove(id, req.platform.admin.email);
  }

  @Post(':id/send-login')
  sendLogin(@Param('id') id: string, @Req() req: PlatformRequest) {
    return this.riders.sendLogin(id, req.platform.admin.email);
  }
}
