import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeliveryRiderDocument = HydratedDocument<DeliveryRider>;

export const RIDER_STATUSES = ['active', 'suspended'] as const;
export type RiderStatus = (typeof RIDER_STATUSES)[number];

/**
 * An independent rider who delivers for Parcela. Riders use their own
 * motorbike and fuel; Parcela gives them the deliveries and pays their share.
 */
@Schema({ collection: 'delivery_riders', timestamps: true })
export class DeliveryRider {
  @Prop({ required: true, unique: true, index: true })
  riderId!: string;

  /** Printed on the ID card and used by the QR check, e.g. PR-0007. */
  @Prop({ required: true, unique: true, index: true })
  code!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  phone!: string;

  /** Where they usually work from. */
  @Prop({ required: true })
  area!: string;

  @Prop()
  ghanaCard?: string;

  @Prop()
  bikePlate?: string;

  @Prop()
  bikeModel?: string;

  @Prop()
  emergencyName?: string;

  @Prop()
  emergencyPhone?: string;

  /** Small JPEG as a data URL (resized in the browser before upload). */
  @Prop()
  photo?: string;

  @Prop({ required: true, enum: RIDER_STATUSES, default: 'active', index: true })
  status!: RiderStatus;

  @Prop()
  notes?: string;

  @Prop()
  updatedBy?: string;
}

export const DeliveryRiderSchema = SchemaFactory.createForClass(DeliveryRider);
