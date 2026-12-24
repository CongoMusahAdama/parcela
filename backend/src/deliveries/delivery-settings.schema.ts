import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeliverySettingsDocument = HydratedDocument<DeliverySettings>;

/** One row (key "default") of delivery business settings. */
@Schema({ collection: 'delivery_settings', timestamps: true })
export class DeliverySettings {
  @Prop({ required: true, unique: true, default: 'default' })
  key!: string;

  /** Parcela's share of each delivery price, in %. The rider gets the rest. */
  @Prop({ required: true, default: 20 })
  commissionPercent!: number;

  /** Delivery prices set in admin (see delivery-pricing.ts). Empty means the defaults. */
  @Prop({ type: Object })
  pricing?: Record<string, unknown>;

  /** Accra zone prices: draft and published (see accra-zones.ts). Never on the public price list. */
  @Prop({ type: Object })
  accraZones?: Record<string, unknown>;

  /** Parcela's pickup point in Accra, where businesses bring packed parcels. */
  @Prop({ type: Object })
  pickupHub?: { area?: string; address?: string; phone?: string };

  /** Each city's pickup point, by city name. */
  @Prop({ type: Object })
  pickupHubs?: Record<string, { area?: string; address?: string; phone?: string }>;

  @Prop()
  updatedBy?: string;
}

export const DeliverySettingsSchema = SchemaFactory.createForClass(DeliverySettings);
