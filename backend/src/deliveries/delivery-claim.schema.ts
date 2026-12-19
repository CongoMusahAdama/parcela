import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeliveryClaimDocument = HydratedDocument<DeliveryClaim>;

/**
 * A rider accepted an open delivery. One row per order (unique), so when two
 * riders press Accept at the same moment only the first one gets it.
 */
@Schema({ collection: 'delivery_claims', timestamps: true })
export class DeliveryClaim {
  @Prop({ required: true, unique: true, index: true })
  orderId!: string;

  @Prop({ required: true })
  riderId!: string;
}

export const DeliveryClaimSchema = SchemaFactory.createForClass(DeliveryClaim);
