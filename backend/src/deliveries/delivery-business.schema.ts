import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeliveryBusinessDocument = HydratedDocument<DeliveryBusiness>;

/** The five ways a business can send us orders (same slugs as /works-with). */
export const SETUP_TYPES = [
  'your-website',
  'shopify-woocommerce',
  'instagram',
  'whatsapp',
  'sms-alerts',
] as const;
export type SetupType = (typeof SETUP_TYPES)[number];

export const BUSINESS_STATUSES = ['lead', 'setting_up', 'live', 'paused'] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export type PickupPoint = { area: string; address?: string };

/** A business onboarded to use Parcela delivery. */
@Schema({ collection: 'delivery_businesses', timestamps: true })
export class DeliveryBusiness {
  @Prop({ required: true, unique: true, index: true })
  businessId!: string;

  @Prop({ required: true })
  name!: string;

  @Prop()
  contactName?: string;

  @Prop({ required: true })
  phone!: string;

  @Prop()
  email?: string;

  @Prop({ required: true })
  area!: string;

  @Prop()
  address?: string;

  /** Every place riders can collect from. The first is the main one and matches area + address. */
  @Prop({ type: [{ area: String, address: String, _id: false }], default: [] })
  pickupPoints?: PickupPoint[];

  @Prop({ required: true, enum: SETUP_TYPES })
  setupType!: SetupType;

  @Prop({ required: true, enum: BUSINESS_STATUSES, default: 'lead', index: true })
  status!: BusinessStatus;

  /** Ids of setup checklist tasks already done (tasks are defined per setup type). */
  @Prop({ type: [String], default: [] })
  checklist!: string[];

  /** e.g. their website, Shopify store URL or Instagram handle. */
  @Prop()
  storeLink?: string;

  @Prop()
  notes?: string;

  @Prop()
  liveAt?: Date;

  /**
   * Secret order key (pk_...) the business's website or store sends with each
   * order. Never stored in plain text: a keyed hash to recognise it, and an
   * encrypted copy that admins can open only by re-entering their password.
   */
  @Prop({ index: true })
  orderKeyHash?: string;

  @Prop()
  orderKeySealed?: string;

  /** Last 4 characters, to tell keys apart without revealing them. */
  @Prop()
  orderKeyHint?: string;

  @Prop()
  orderKeyCreatedAt?: Date;

  /** Plain-text key from before keys were hashed. Migrated and removed on startup. */
  @Prop()
  orderKey?: string;

  /** Public booking page: useparcela.com/shop/<slug> (Instagram bio, chats). */
  @Prop({ index: true })
  bookingSlug?: string;

  /** Last time an order arrived from their website, store or link. */
  @Prop()
  lastOrderAt?: Date;

  @Prop()
  updatedBy?: string;
}

export const DeliveryBusinessSchema = SchemaFactory.createForClass(DeliveryBusiness);
