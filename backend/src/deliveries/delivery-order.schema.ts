import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeliveryOrderDocument = HydratedDocument<DeliveryOrder>;

export const DELIVERY_STATUSES = [
  'new',
  'confirmed',
  'picked_up',
  'delivered',
  'cancelled',
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const PAYMENT_STATUSES = ['unpaid', 'paid'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ['momo', 'cash', 'bank', 'card'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** How the customer chose to pay when booking: online (Paystack link) or when the parcel arrives. */
export const PAY_CHOICES = ['online', 'on-delivery'] as const;
export type PayChoice = (typeof PAY_CHOICES)[number];

export const DELIVERY_SIZES = ['small', 'medium', 'large'] as const;
export type DeliverySize = (typeof DELIVERY_SIZES)[number];

/** A delivery booked by a business on the website (/book). */
@Schema({ collection: 'delivery_orders', timestamps: true })
export class DeliveryOrder {
  @Prop({ required: true, unique: true, index: true })
  orderId!: string;

  /** Short code shared with the business, e.g. PD-7K3QX2. */
  @Prop({ required: true, unique: true, index: true })
  reference!: string;

  @Prop({ required: true, enum: DELIVERY_STATUSES, default: 'new', index: true })
  status!: DeliveryStatus;

  @Prop({ required: true, default: 'Sekondi-Takoradi' })
  city!: string;

  @Prop({ required: true })
  businessName!: string;

  @Prop({ required: true })
  businessPhone!: string;

  @Prop({ required: true })
  pickupArea!: string;

  @Prop({ required: true })
  pickupAddress!: string;

  @Prop({ required: true })
  customerName!: string;

  @Prop({ required: true })
  customerPhone!: string;

  @Prop({ required: true })
  dropoffArea!: string;

  @Prop({ required: true })
  dropoffAddress!: string;

  @Prop({ required: true })
  item!: string;

  @Prop({ required: true, enum: DELIVERY_SIZES })
  size!: DeliverySize;

  @Prop()
  notes?: string;

  @Prop()
  estimateLow?: number;

  @Prop()
  estimateHigh?: number;

  @Prop({ enum: PAY_CHOICES })
  payChoice?: PayChoice;

  /* ---- Business collects: the customer paid the business for everything ---- */

  /** The business took all the money and sends Parcela the delivery fee. Riders collect nothing. */
  @Prop()
  businessCollects?: boolean;

  /** Riders aren't offered this order until the business says it is packed. */
  @Prop()
  waitForPacking?: boolean;

  @Prop()
  packedAt?: Date;

  /**
   * An order from the business's own website or store that it hasn't sent to Parcela yet.
   * The team isn't alerted and doesn't see it in Deliveries until the business packs it
   * and presses "Send to Parcela".
   */
  @Prop()
  withBusiness?: boolean;

  /** When the business sent it to Parcela. */
  @Prop()
  sentAt?: Date;

  /** What riders wait for: the business packing, or the parcel arriving at Parcela's pickup point. */
  @Prop({ enum: ['packed', 'at-pickup'] })
  holdFor?: 'packed' | 'at-pickup';

  /** Set for a test: only this rider (riderId) is alerted and sees the offer. */
  @Prop()
  offerOnlyTo?: string;

  /** The city whose pickup point the parcel goes to (Accra, Sekondi-Takoradi). */
  @Prop()
  hubCity?: string;

  /** When the team ticked "Arrived at the pickup point" (riders are alerted then). */
  @Prop()
  arrivedAt?: Date;

  /** Where the business is, kept when the pickup moves to Parcela's pickup point. */
  @Prop()
  businessPickupArea?: string;

  @Prop()
  businessPickupAddress?: string;

  /** Secret in the business's SMS link that marks the order packed. */
  @Prop({ index: true })
  packToken?: string;

  /* ---- One payment: the customer pays goods + delivery to Parcela ---- */

  /** The business is on "one payment": Parcela collects the goods money too. */
  @Prop()
  collectGoods?: boolean;

  /** Price of the goods, GHS. Parcela sends it to the business after delivery. */
  @Prop()
  goodsAmount?: number;

  /** Sending the goods money to the business: on its way, or done. */
  @Prop({ enum: ['pending', 'paid'] })
  goodsPayout?: 'pending' | 'paid';

  @Prop({ index: true })
  goodsPayoutRef?: string;

  @Prop()
  goodsPaidAt?: Date;

  /** Riders who pressed Decline on this delivery request. */
  @Prop({ type: [String], default: undefined })
  declinedBy?: string[];

  /**
   * 4-digit code the business asks for at pickup. Sent to the business and to
   * the assigned rider; the parcel is handed over only to a rider who knows it.
   * The customer tracks with `reference`.
   */
  @Prop({ required: true })
  pickupCode!: string;

  /** When each status was reached (drives the public tracking page). */
  @Prop({ type: [{ status: String, at: Date, _id: false }], default: [] })
  timeline!: Array<{ status: DeliveryStatus; at: Date }>;

  @Prop()
  riderName?: string;

  @Prop()
  riderPhone?: string;

  @Prop()
  riderAssignedAt?: Date;

  /* ---- Payment: the business/customer pays Parcela, never the rider ---- */

  /** Final price agreed for this delivery (GH₵). */
  @Prop()
  price?: number;

  @Prop({ enum: PAYMENT_STATUSES, default: 'unpaid', index: true })
  paymentStatus!: PaymentStatus;

  @Prop({ enum: PAYMENT_METHODS })
  paymentMethod?: PaymentMethod;

  @Prop()
  paidAt?: Date;

  /** Parcela's cut, fixed when the payment is recorded. */
  @Prop()
  commissionPercent?: number;

  @Prop()
  parcelaShare?: number;

  /** What Parcela owes the rider for this delivery. */
  @Prop()
  riderShare?: number;

  /** The team called the customer and confirmed the parcel arrived. The rider is paid only after this. */
  @Prop({ type: Date })
  deliveryConfirmedAt?: Date | null;

  @Prop({ type: String })
  deliveryConfirmedBy?: string | null;

  /** When Parcela paid the rider their share. */
  @Prop()
  riderPaidAt?: Date;

  /** Where the order came from: the /book page or a business's own website. */
  @Prop({ default: 'book' })
  source!: string;

  /** Set when a business's website sent the order with its order key. */
  @Prop({ index: true })
  businessId?: string;

  /** The order number in the business's own shop, if they sent one. */
  @Prop()
  externalRef?: string;

  /** How many team phones got the new-order SMS. */
  @Prop({ default: 0 })
  alertsSent!: number;

  @Prop()
  updatedBy?: string;

  /** The rider collected the fee in cash and holds it for Parcela. */
  @Prop()
  cashWithRider?: boolean;

  /** Paystack payment link sent to the customer, and its reference. */
  @Prop()
  payLink?: string;

  @Prop()
  payReference?: string;

  /** Payment links that split the money in Paystack (goods straight to the business). */
  @Prop({ type: [String], default: undefined })
  paySplitRefs?: string[];

  /** Paystack's fee on an online "one payment" order, taken out of the business's goods money. */
  @Prop()
  goodsFee?: number;

  /** Where the shop wants its customer back after paying (https). Otherwise the tracking page. */
  @Prop()
  returnUrl?: string;

  /** The shop's own address that Parcela tells when the order is paid (https). */
  @Prop()
  notifyUrl?: string;

  /** Secret part of the customer's rating link (/rate/TOKEN), made when the parcel is delivered. */
  @Prop()
  rateToken?: string;

  /** The customer's rating after delivery. */
  @Prop({ type: Object })
  rating?: { stars: number; comment?: string; problem?: string; at: Date };
}

export const DeliveryOrderSchema = SchemaFactory.createForClass(DeliveryOrder);
