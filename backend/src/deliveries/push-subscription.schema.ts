import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PushSubscriptionDocument = HydratedDocument<PushSubscriptionRecord>;

/** A phone or browser that gets a push for every new delivery order. */
@Schema({ collection: 'push_subscriptions', timestamps: true })
export class PushSubscriptionRecord {
  @Prop({ required: true, unique: true, index: true })
  endpoint!: string;

  @Prop({ required: true })
  p256dh!: string;

  @Prop({ required: true })
  auth!: string;

  @Prop()
  adminEmail?: string;

  @Prop()
  userAgent?: string;
}

export const PushSubscriptionSchema = SchemaFactory.createForClass(PushSubscriptionRecord);
