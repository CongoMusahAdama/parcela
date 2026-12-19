import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PlatformAdminDocument = HydratedDocument<PlatformAdmin>;

export const PLATFORM_ROLES = ['owner', 'admin'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

/**
 * Someone who can sign in to the Parcela platform, by email or phone number.
 * The owner (seeded from env) adds team logins with a temporary password;
 * they must choose their own password on first sign-in.
 */
@Schema({ collection: 'platform_admins', timestamps: true })
export class PlatformAdmin {
  @Prop({ required: true, unique: true, index: true })
  adminId!: string;

  @Prop({ unique: true, sparse: true, index: true })
  email?: string;

  /** Ghana number as 233XXXXXXXXX. */
  @Prop({ unique: true, sparse: true, index: true })
  phone?: string;

  @Prop({ required: true })
  displayName!: string;

  /** bcrypt hash. */
  @Prop({ required: true })
  password!: string;

  @Prop({ enum: PLATFORM_ROLES, default: 'admin' })
  role?: PlatformRole;

  /** Set for temporary passwords: they must pick their own before using the platform. */
  @Prop({ default: false })
  mustChangePassword?: boolean;

  @Prop()
  passwordChangedAt?: Date;

  /** Sessions started before this (password changed or reset) are signed out. */
  @Prop()
  sessionsValidAfter?: Date;

  @Prop({ default: true })
  active!: boolean;

  @Prop()
  createdBy?: string;

  @Prop()
  lastLoginAt?: Date;
}

export const PlatformAdminSchema = SchemaFactory.createForClass(PlatformAdmin);
