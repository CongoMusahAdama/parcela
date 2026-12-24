import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomBytes, randomUUID } from 'crypto';
import { SecretBox } from '../common/utils/secret-box.util';
import type {
  CreateBusinessDto,
  UpdateBusinessDto,
} from './delivery-business.dto';
import {
  DeliveryBusiness,
  DeliveryBusinessDocument,
  type PickupPoint,
} from './delivery-business.schema';

type BusinessSource = DeliveryBusiness & { createdAt?: Date; updatedAt?: Date };

const iso = (d?: Date | string) => (d ? new Date(d) : new Date()).toISOString();
const newOrderKey = () => `pk_${randomBytes(24).toString('base64url')}`;
const KEY_SHAPE = /^pk_[A-Za-z0-9_-]{20,}$/;

/** A business's pickup places, main one first. Older businesses only have area + address. */
export function pickupPointsOf(
  b: Pick<DeliveryBusiness, 'area' | 'address' | 'pickupPoints'>,
): PickupPoint[] {
  return b.pickupPoints?.length
    ? b.pickupPoints.map((p) => ({
        area: p.area,
        address: p.address || undefined,
      }))
    : [{ area: b.area, address: b.address || undefined }];
}

/**
 * Pickup details for an order: the chosen place (by position, or by area from a
 * website), else the main one.
 */
export function pickupFor(
  b: Pick<DeliveryBusiness, 'area' | 'address' | 'pickupPoints'>,
  choice: { index?: number; area?: string } = {},
) {
  const points = pickupPointsOf(b);
  const wanted = choice.area?.trim().toLowerCase();
  const point =
    choice.index !== undefined
      ? points[choice.index]
      : (wanted && points.find((p) => p.area.toLowerCase() === wanted)) ||
        points[0];
  if (!point)
    throw new BadRequestException(
      'That pickup place is no longer listed. Refresh and choose again.',
    );
  return { pickupArea: point.area, pickupAddress: point.address || point.area };
}

const cleanPoints = (points: PickupPoint[]): PickupPoint[] =>
  points.map((p) => ({
    area: p.area.trim(),
    address: p.address?.trim() || undefined,
  }));

/** "Ama's Boutique" -> 'amas-boutique' */
const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'shop';

@Injectable()
export class BusinessesService implements OnModuleInit {
  private readonly logger = new Logger(BusinessesService.name);
  private readonly box: SecretBox;

  constructor(
    @InjectModel(DeliveryBusiness.name)
    private readonly businesses: Model<DeliveryBusinessDocument>,
    config: ConfigService,
  ) {
    const own = config.get<string>('security.orderKeySecret')?.trim() ?? '';
    if (!own) {
      this.logger.warn(
        'ORDER_KEY_SECRET is not set: order keys are protected with STAFF_TOKEN_SECRET instead.',
      );
    }
    this.box = new SecretBox(
      own || (config.get<string>('staff.tokenSecret')?.trim() ?? ''),
    );
  }

  /** Hash + seal any plain-text keys left from before, and give every business a booking link. */
  onModuleInit() {
    // In the background, so a cold start answers requests without waiting for it.
    void this.backfill().catch((err) => this.logger.warn(`Business backfill: ${String(err)}`));
  }

  private async backfill() {
    const rows = await this.businesses.find().lean<BusinessSource[]>();
    for (const row of rows) {
      const set: Record<string, unknown> = {};
      const unset: Record<string, ''> = {};
      if (row.orderKey) {
        Object.assign(set, this.keyFields(row.orderKey));
        unset.orderKey = '';
      } else if (!row.orderKeyHash) {
        Object.assign(set, this.keyFields(newOrderKey()));
      }
      if (!row.bookingSlug)
        set.bookingSlug = await this.freeSlug(row.name, row.businessId);
      if (!Object.keys(set).length && !Object.keys(unset).length) continue;
      // One bad row must not stop the API from starting.
      try {
        await this.businesses.updateOne(
          { businessId: row.businessId },
          {
            ...(Object.keys(set).length ? { $set: set } : {}),
            ...(Object.keys(unset).length ? { $unset: unset } : {}),
          },
        );
        if (row.orderKey)
          this.logger.log(
            `Order key for ${row.name} is now hashed and encrypted`,
          );
      } catch (err) {
        this.logger.error(
          `Could not update business ${row.businessId}: ${String(err)}`,
        );
      }
    }
  }

  private keyFields(plain: string) {
    return {
      orderKeyHash: this.box.hash(plain),
      orderKeySealed: this.box.seal(plain),
      orderKeyHint: plain.slice(-4),
      orderKeyCreatedAt: new Date(),
    };
  }

  private async freeSlug(name: string, businessId?: string) {
    const base = slugify(name);
    for (let n = 1; n < 50; n += 1) {
      const slug = n === 1 ? base : `${base}-${n}`;
      const taken = await this.businesses
        .findOne({ bookingSlug: slug })
        .lean<BusinessSource | null>();
      if (!taken || taken.businessId === businessId) return slug;
    }
    return `${base}-${randomBytes(3).toString('hex')}`;
  }

  async list() {
    const rows = await this.businesses
      .find()
      .sort({ createdAt: -1 })
      .lean<BusinessSource[]>();
    return rows.map((row) => this.toRow(row));
  }

  async create(dto: CreateBusinessDto, actorEmail: string) {
    const points = cleanPoints(
      dto.pickupPoints ?? [{ area: dto.area, address: dto.address }],
    );
    const doc = await this.businesses.create({
      businessId: randomUUID(),
      name: dto.name.trim(),
      contactName: dto.contactName?.trim() || undefined,
      phone: dto.phone.trim(),
      email: dto.email?.trim() || undefined,
      area: points[0].area,
      address: points[0].address,
      pickupPoints: points,
      setupType: dto.setupType,
      status: 'setting_up',
      checklist: [],
      storeLink: dto.storeLink?.trim() || undefined,
      notes: dto.notes?.trim() || undefined,
      paymentMode: dto.paymentMode ?? 'fee-only',
      riderCall: dto.riderCall ?? 'at-pickup',
      payoutMethod: dto.payoutMethod,
      payoutNetwork: dto.payoutNetwork?.trim() || undefined,
      payoutBankName: dto.payoutBankName?.trim() || undefined,
      payoutNumber: dto.payoutNumber?.replace(/\s/g, '') || undefined,
      payoutName: dto.payoutName?.trim() || undefined,
      ...this.keyFields(newOrderKey()),
      bookingSlug: await this.freeSlug(dto.name),
      updatedBy: actorEmail,
    });
    return this.toRow(
      doc.toObject
        ? (doc.toObject() as BusinessSource)
        : (doc as BusinessSource),
    );
  }

  async update(businessId: string, dto: UpdateBusinessDto, actorEmail: string) {
    const current = await this.businesses
      .findOne({ businessId })
      .lean<BusinessSource | null>();
    if (!current) throw new NotFoundException('Business not found.');
    const set: Record<string, unknown> = { updatedBy: actorEmail };
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      set[key] = typeof value === 'string' ? value.trim() : value;
    }
    if (typeof set.payoutNumber === 'string') set.payoutNumber = set.payoutNumber.replace(/\s/g, '');
    // New payout details need a new Paystack recipient.
    const payoutKeys = ['payoutMethod', 'payoutNetwork', 'payoutNumber', 'payoutName'] as const;
    const payoutChanged = payoutKeys.some((k) => set[k] !== undefined && set[k] !== current[k]);
    const unsetPayout: Record<string, ''> = payoutChanged ? { payoutRecipient: '', paystackSubaccount: '' } : {};
    if (
      dto.pickupPoints ||
      dto.area !== undefined ||
      dto.address !== undefined
    ) {
      // Keep the main place and area + address the same.
      const points = dto.pickupPoints
        ? cleanPoints(dto.pickupPoints)
        : cleanPoints([
            {
              area: dto.area ?? current.area,
              address: dto.address ?? current.address,
            },
            ...pickupPointsOf(current).slice(1),
          ]);
      Object.assign(set, {
        pickupPoints: points,
        area: points[0].area,
        address: points[0].address ?? '',
      });
    }
    // A new setup type has a different checklist.
    if (dto.setupType && dto.setupType !== current.setupType && !dto.checklist)
      set.checklist = [];
    if (dto.status === 'live' && current.status !== 'live')
      set.liveAt = new Date();
    await this.businesses.updateOne(
      { businessId },
      Object.keys(unsetPayout).length ? { $set: set, $unset: unsetPayout } : { $set: set },
    );
    const row = await this.businesses
      .findOne({ businessId })
      .lean<BusinessSource | null>();
    return this.toRow(row!);
  }

  /** The key in plain text. Callers must have re-checked the admin's password. */
  async revealKey(businessId: string) {
    const row = await this.businesses
      .findOne({ businessId })
      .lean<BusinessSource | null>();
    if (!row) throw new NotFoundException('Business not found.');
    if (!row.orderKeySealed)
      throw new NotFoundException(
        'This business has no order key yet. Make a new one.',
      );
    return { orderKey: this.box.open(row.orderKeySealed) };
  }

  /** New order key (the old one stops working straight away). Password re-checked by the caller. */
  async rotateKey(businessId: string, actorEmail: string) {
    const current = await this.businesses
      .findOne({ businessId })
      .lean<BusinessSource | null>();
    if (!current) throw new NotFoundException('Business not found.');
    const orderKey = newOrderKey();
    await this.businesses.updateOne(
      { businessId },
      { $set: { ...this.keyFields(orderKey), updatedBy: actorEmail } },
    );
    const row = await this.businesses
      .findOne({ businessId })
      .lean<BusinessSource | null>();
    return { business: this.toRow(row!), orderKey };
  }

  /** The business an incoming website or store order belongs to. */
  async findByKey(key: string | undefined) {
    if (!key || !KEY_SHAPE.test(key)) {
      throw new UnauthorizedException(
        'Send your Parcela order key in the X-Parcela-Key header.',
      );
    }
    const row = await this.businesses
      .findOne({ orderKeyHash: this.box.hash(key) })
      .lean<BusinessSource | null>();
    if (!row?.orderKeyHash || !this.box.matches(key, row.orderKeyHash)) {
      throw new UnauthorizedException(
        'This order key is not valid. Ask Parcela for a new one.',
      );
    }
    if (row.status === 'paused')
      throw new ForbiddenException(
        'Parcela delivery is paused for this business.',
      );
    return row;
  }

  async findById(businessId: string) {
    const row = await this.businesses
      .findOne({ businessId })
      .lean<BusinessSource | null>();
    if (!row) throw new NotFoundException('Business not found.');
    return row;
  }

  /** The business behind a public booking link (useparcela.com/shop/<slug>). */
  async findBySlug(slug: string) {
    const clean = slug.trim().toLowerCase();
    const row = /^[a-z0-9-]{1,48}$/.test(clean)
      ? await this.businesses
          .findOne({ bookingSlug: clean })
          .lean<BusinessSource | null>()
      : null;
    if (!row || row.status === 'lead')
      throw new NotFoundException('We could not find this shop.');
    return row;
  }

  async markOrderReceived(businessId: string) {
    await this.businesses.updateOne(
      { businessId },
      { $set: { lastOrderAt: new Date() } },
    );
  }

  private toRow(row: BusinessSource) {
    return {
      id: row.businessId,
      name: row.name,
      contactName: row.contactName ?? null,
      phone: row.phone,
      email: row.email ?? null,
      area: row.area,
      address: row.address || null,
      pickupPoints: pickupPointsOf(row),
      setupType: row.setupType,
      status: row.status,
      checklist: Array.isArray(row.checklist) ? row.checklist : [],
      storeLink: row.storeLink ?? null,
      notes: row.notes ?? null,
      liveAt: row.liveAt ? iso(row.liveAt) : null,
      hasOrderKey: Boolean(row.orderKeyHash),
      orderKeyHint: row.orderKeyHint ?? null,
      orderKeyCreatedAt: row.orderKeyCreatedAt
        ? iso(row.orderKeyCreatedAt)
        : null,
      bookingSlug: row.bookingSlug ?? null,
      paymentMode: row.paymentMode ?? 'fee-only',
      riderCall: row.riderCall ?? 'at-pickup',
      payoutMethod: row.payoutMethod ?? null,
      payoutNetwork: row.payoutNetwork ?? null,
      payoutBankName: row.payoutBankName ?? null,
      payoutNumber: row.payoutNumber ?? null,
      payoutName: row.payoutName ?? null,
      lastOrderAt: row.lastOrderAt ? iso(row.lastOrderAt) : null,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }
}
