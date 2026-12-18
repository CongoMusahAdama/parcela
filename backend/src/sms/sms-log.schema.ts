import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const SMS_LOG_STATUSES = ['sent', 'failed', 'off'] as const;
export type SmsLogStatus = (typeof SMS_LOG_STATUSES)[number];

export type SmsLogDocument = HydratedDocument<SmsLog>;

/** Every SMS Parcela tries to send, for the team to see in the dashboard. */
@Schema({ collection: 'sms_log', timestamps: true })
export class SmsLog {
  @Prop({ required: true, unique: true, index: true })
  logId!: string;

  /** 233XXXXXXXXX */
  @Prop({ required: true, index: true })
  to!: string;

  /** The text, with codes and passwords hidden. */
  @Prop({ required: true })
  message!: string;

  /** sent, failed, or off (SMS switched off, not sent). */
  @Prop({ required: true })
  status!: SmsLogStatus;

  /** mNotify's reason when it failed. */
  @Prop()
  error?: string;

  /** Delivery reference in the text, e.g. PD-TYZY86. */
  @Prop({ index: true })
  reference?: string;
}

export const SmsLogSchema = SchemaFactory.createForClass(SmsLog);
