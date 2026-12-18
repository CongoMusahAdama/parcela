import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ConfirmPasswordDto } from '../platform/dto/platform-login.dto';
import { PlatformAuditService } from '../platform/services/platform-audit.service';
import { PlatformAuthService as PlatformAuth } from '../platform/services/platform-auth.service';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { PlatformAuthGuard } from '../platform/guards/platform-auth.guard';
import type { PlatformAuthService } from '../platform/services/platform-auth.service';
import {
  AssignRiderDto,
  CreateDeliveryOrderDto,
  DeliverySettingsDto,
  IncomingOrderDto,
  RecordPaymentDto,
  RiderPayoutDto,
  SetPriceDto,
  ShopOrderDto,
  TeamOrderDto,
  UpdateDeliveryStatusDto,
} from './delivery-order.dto';
import { checkWebsite } from './website-check';
import { CheckWebsiteDto, CreateBusinessDto, UpdateBusinessDto } from './delivery-business.dto';
import { BusinessesService, pickupFor, pickupPointsOf } from './businesses.service';
import { CreateRiderDto, UpdateRiderDto } from './delivery-rider.dto';
import { RiderDocumentDto, RiderReviewDto } from './rider-app.dto';
import { RidersService } from './riders.service';
import { DeliveriesService } from './deliveries.service';
import { PushSubscribeDto, PushUnsubscribeDto } from './push.dto';
import { PushService } from './push.service';
import { parseStoreOrder } from './store-orders';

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

  /** Customer tracking page (/d/PD-XXXXXX). Shows no phones, addresses or codes. */
  @Get('track/:code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @SkipThrottle({ auth: true })
  track(@Param('code') code: string) {
    return this.deliveries.track(code);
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
  ) {}

  @Get()
  list() {
    return this.deliveries.list();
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
  updateSettings(@Body() dto: DeliverySettingsDto, @Req() req: PlatformRequest) {
    return this.deliveries.updateSettings(dto.commissionPercent, req.platform.admin.email);
  }

  /** Mark riders' shares as paid out for a batch of deliveries. */
  @Post('payouts')
  payouts(@Body() dto: RiderPayoutDto, @Req() req: PlatformRequest) {
    return this.deliveries.riderPayout(dto.orderIds, dto.paid, req.platform.admin.email);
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

  @Patch(':id/price')
  setPrice(@Param('id') id: string, @Body() dto: SetPriceDto, @Req() req: PlatformRequest) {
    return this.deliveries.setPrice(id, dto.price, req.platform.admin.email);
  }

  @Patch(':id/payment')
  recordPayment(@Param('id') id: string, @Body() dto: RecordPaymentDto, @Req() req: PlatformRequest) {
    return this.deliveries.recordPayment(id, dto, req.platform.admin.email);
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
  ) {}

  @Get()
  list() {
    return this.businesses.list();
  }

  @Post()
  create(@Body() dto: CreateBusinessDto, @Req() req: PlatformRequest) {
    return this.businesses.create(dto, req.platform.admin.email);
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
      { source: 'website', businessId: b.businessId, externalRef: 'TEST' },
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
      },
      { source: 'website', businessId: business.businessId, externalRef: dto.orderNumber },
    );
    await this.businesses.markOrderReceived(business.businessId);
    // The pickup code is not returned: it goes to the business by SMS only.
    return { reference: order.reference, trackUrl: order.trackUrl, status: order.status };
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
    const order = parseStoreOrder(body, headers);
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
    return { slug: b.bookingSlug, name: b.name, area: b.area, areas: pickupPointsOf(b).map((p) => p.area), open: b.status !== 'paused' };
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
  constructor(private readonly riders: RidersService) {}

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
  @Get(':id/documents')
  documents(@Param('id') id: string) {
    return this.riders.documents(id);
  }

  @Post(':id/review')
  review(@Param('id') id: string, @Body() dto: RiderReviewDto, @Req() req: PlatformRequest) {
    return this.riders.review(id, dto.decision, dto.note, req.platform.admin.email);
  }

  /** Upload a document photo collected in person. */
  @Put(':id/documents')
  saveDocument(@Param('id') id: string, @Body() dto: RiderDocumentDto, @Req() req: PlatformRequest) {
    return this.riders.saveDocument(id, dto.kind, dto.image, req.platform.admin.email);
  }

  /** Text the rider a new password for the rider app. */
  @Post(':id/send-login')
  sendLogin(@Param('id') id: string, @Req() req: PlatformRequest) {
    return this.riders.sendLogin(id, req.platform.admin.email);
  }
}
