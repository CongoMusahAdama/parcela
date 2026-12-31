import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeliveryRiderDocument = HydratedDocument<DeliveryRider>;

/**
 * applicant: signed up, still filling in the application
 * pending:   application sent, waiting for the team
 * active:    approved, can take orders
 * paused:    temporarily off (e.g. a document expired)
 * suspended: stopped by the team
 * rejected:  application turned down
 */
export const RIDER_STATUSES = ['applicant', 'pending', 'active', 'paused', 'suspended', 'rejected'] as const;

/** Application steps, in order. "details" is done at sign-up. */
export const RIDER_STEPS = ['details', 'ghana-card', 'licence', 'bike', 'momo', 'guarantor', 'face'] as const;
export type RiderStep = (typeof RIDER_STEPS)[number];

/** "Go online" lasts this long, so a rider who forgets to go offline isn't sent requests all night. */
export const ONLINE_HOURS = 12;

/** True when an approved rider is online now. */
export function isOnline(r: { status?: string; online?: boolean; onlineAt?: Date | string }) {
  if (r.status !== 'active' || !r.online || !r.onlineAt) return false;
  return Date.now() - new Date(r.onlineAt).getTime() < ONLINE_HOURS * 3_600_000;
}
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

  /** The phone in one form (0XXXXXXXXX). Unique: one number can only ever have one rider account. */
  @Prop({ unique: true, sparse: true, index: true })
  phoneKey?: string;

  /** Sign-up details sent again for an unfinished account, applied once the SMS code is confirmed. */
  @Prop({ type: Object })
  pendingDetails?: Record<string, unknown>;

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

  /* ---- Rider app account ---- */

  /** signup: joined on the website · admin: added by the team. */
  @Prop({ default: 'admin' })
  source!: string;

  @Prop()
  passwordHash?: string;

  /** Wrong passwords in a row; 5 locks the login for 15 minutes. */
  @Prop()
  failedLogins?: number;

  @Prop()
  loginLockedUntil?: Date;

  /** App sessions started before this are no longer valid (new password, suspended, rejected). */
  @Prop()
  sessionsValidAfter?: Date;

  /** Admin-made accounts log in with an SMS password, then choose their own. */
  @Prop({ default: false })
  mustChangePassword!: boolean;

  @Prop()
  phoneVerifiedAt?: Date;

  /* ---- Application ---- */

  /** 1-2, 3-5, 5+ years. */
  @Prop()
  experience?: string;

  /** own · owner (rides for the owner). */
  @Prop()
  bikeOwnership?: string;

  @Prop()
  dateOfBirth?: string;

  @Prop()
  licenceNumber?: string;

  @Prop()
  licenceExpiry?: string;

  @Prop()
  insuranceExpiry?: string;

  @Prop()
  roadworthyExpiry?: string;

  @Prop()
  momoNetwork?: string;

  @Prop()
  momoNumber?: string;

  @Prop()
  guarantorName?: string;

  @Prop()
  guarantorPhone?: string;

  @Prop()
  guarantorRelation?: string;

  /** Steps the rider has finished. */
  @Prop({ type: [String], default: [] })
  steps!: string[];

  @Prop()
  submittedAt?: Date;

  @Prop()
  reviewedAt?: Date;

  @Prop()
  reviewedBy?: string;

  /** Why the team rejected, paused or suspended the rider (shown to the rider). */
  @Prop()
  reviewNote?: string;

  /** Police clearance is due 30 days after approval. */
  @Prop()
  policeDueAt?: Date;

  /** When we asked for the 4 motorbike photos, and the day they must be in by. */
  @Prop()
  bikePhotosAskedAt?: Date;

  @Prop()
  bikePhotosDueAt?: Date;

  /** The rider switched on "Go online" in the app: ready for orders. */
  @Prop()
  online?: boolean;

  /** When the rider last went online or offline. */
  @Prop()
  onlineAt?: Date;

  /** Who looked at this rider's ID documents, newest first (last 50). */
  @Prop({ type: [Object], default: undefined })
  docViews?: { by: string; at: string }[];

  /** When the rider agreed to Parcela checking and storing their documents. */
  @Prop()
  consentAt?: Date;

  /** Which version of the rider terms the rider accepted, and when. */
  @Prop()
  termsVersion?: string;

  @Prop()
  termsAcceptedAt?: Date;

  /** A MoMo number the rider asked to switch to; the team approves it. */
  @Prop()
  pendingMomoNetwork?: string;

  /** Paystack transfer recipient for the rider's MoMo, and which number it is for. */
  @Prop()
  paystackRecipient?: string;

  @Prop()
  paystackRecipientFor?: string;

  /** The rider tapped "Ask Parcela to reset it" on the login screen. */
  @Prop()
  passwordResetRequestedAt?: Date;

  @Prop()
  pendingMomoNumber?: string;

  @Prop()
  momoChangeRequestedAt?: Date;

  /** A new profile picture the rider sent. It goes on the ID card only when the team approves it. */
  @Prop()
  pendingPhoto?: string;

  @Prop()
  photoChangeRequestedAt?: Date;
}

export const DeliveryRiderSchema = SchemaFactory.createForClass(DeliveryRider);
