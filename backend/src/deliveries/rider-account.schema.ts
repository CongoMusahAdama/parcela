import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Photos a rider sends with the application, one row per kind. */
export const RIDER_DOC_KINDS = [
  'ghana-card-front',
  'ghana-card-back',
  'licence',
  'bike-registration',
  'insurance',
  'roadworthy',
  'ppe',
  'guarantor-card',
  'guarantor-form',
  'selfie',
  'police',
  'bike-front',
  'bike-back',
  'bike-left',
  'bike-right',
] as const;
export type RiderDocKind = (typeof RIDER_DOC_KINDS)[number];

export type RiderDocumentDocument = HydratedDocument<RiderDocumentRecord>;

@Schema({ collection: 'rider_documents', timestamps: true })
export class RiderDocumentRecord {
  @Prop({ required: true, unique: true, index: true })
  docId!: string;

  @Prop({ required: true, index: true })
  riderId!: string;

  @Prop({ required: true })
  kind!: string;

  /** JPEG data URL, resized in the browser before upload. */
  @Prop({ required: true })
  image!: string;
}

export const RiderDocumentSchema = SchemaFactory.createForClass(RiderDocumentRecord);

export type RiderOtpDocument = HydratedDocument<RiderOtp>;

/** One-time SMS code for signing up or logging in without a password. */
@Schema({ collection: 'rider_otps', timestamps: true })
export class RiderOtp {
  @Prop({ required: true, unique: true, index: true })
  otpId!: string;

  /** Phone as 0XXXXXXXXX. */
  @Prop({ required: true, index: true })
  phone!: string;

  @Prop({ required: true })
  codeHash!: string;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ default: 0 })
  attempts!: number;

  @Prop({ default: false })
  used!: boolean;
}

export const RiderOtpSchema = SchemaFactory.createForClass(RiderOtp);

export type RiderSessionDocument = HydratedDocument<RiderSession>;

/** A signed-in rider app. The token itself is never stored, only its hash. */
@Schema({ collection: 'rider_sessions', timestamps: true })
export class RiderSession {
  @Prop({ required: true, unique: true, index: true })
  tokenHash!: string;

  @Prop({ required: true, index: true })
  riderId!: string;

  @Prop({ required: true })
  expiresAt!: Date;
}

export const RiderSessionSchema = SchemaFactory.createForClass(RiderSession);
