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

/**
 * How this business's customers pay, chosen at onboarding:
 * - fee-only:    Parcela collects only the delivery fee; goods money is the business's own.
 * - one-payment: the customer pays goods + delivery once; Parcela keeps the delivery fee
 *                and sends the goods money to the business every day.
 * - business-collects: the customer pays the business for goods + delivery; the business
 *                sends Parcela the delivery fee by MoMo. Riders collect nothing, and riders
 *                are only alerted once the business marks the order packed.
 */
export const PAYMENT_MODES = ['fee-only', 'one-payment', 'business-collects'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/**
 * When riders are alerted about a business's order:
 * - at-pickup: the business packs and brings it to Parcela's pickup point; the team ticks "Arrived"
 * - packed:    the business says it is packed; riders collect from the business
 * - now:       as soon as the order comes in
 */
export const RIDER_CALLS = ['at-pickup', 'packed', 'now'] as const;
export type RiderCall = (typeof RIDER_CALLS)[number];

export const PAYOUT_METHODS = ['momo', 'bank'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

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

  /* ---- One payment: where Parcela sends the goods money ---- */

  @Prop({ enum: PAYMENT_MODES, default: 'fee-only' })
  paymentMode?: PaymentMode;

  /** When riders are alerted (see RIDER_CALLS). Missing means at-pickup. */
  @Prop({ enum: RIDER_CALLS })
  riderCall?: RiderCall;

  @Prop({ enum: PAYOUT_METHODS })
  payoutMethod?: PayoutMethod;

  /** MoMo network (MTN, Telecel, AT) or the bank's Paystack code. */
  @Prop()
  payoutNetwork?: string;

  /** The bank's name, for people to read. */
  @Prop()
  payoutBankName?: string;

  @Prop()
  payoutNumber?: string;

  /** Name on the MoMo or bank account. */
  @Prop()
  payoutName?: string;

  /** Paystack's saved recipient for these details (cleared when they change). */
  @Prop()
  payoutRecipient?: string;

  /** Paystack subaccount for split payments (cleared when the payout details change). */
  @Prop()
  paystackSubaccount?: string;
}

export const DeliveryBusinessSchema = SchemaFactory.createForClass(DeliveryBusiness);
