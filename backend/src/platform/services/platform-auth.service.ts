import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SessionRevocationService } from '../../common/services/session-revocation.service';
import { ensureHashedSecret, hashSecret, verifySecret } from '../../common/utils/password.util';
import { normalizeGhanaPhone } from '../../common/utils/phone.util';
import {
  PlatformAdmin,
  PlatformAdminDocument,
  type PlatformRole,
} from '../schemas/platform-admin.schema';

type AdminSource = PlatformAdmin & { createdAt?: Date };

export type PlatformPublicAdmin = {
  id: string;
  /** Email, or the phone number for phone-only logins. Used to record who did what. */
  email: string;
  phone: string | null;
  displayName: string;
  role: PlatformRole;
  mustChangePassword: boolean;
};

export type PlatformTeamMember = PlatformPublicAdmin & {
  loginEmail: string | null;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
};

export type PlatformTokenPayload = {
  sub: string;
  typ: 'platform';
  iat: number;
  exp: number;
};

/** 'xk4m-9tqa-p2hz': easy to read out or type on a phone. */
function temporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const group = () =>
    Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return [group(), group(), group()].join('-');
}

/** 0241234567 / +233 24 123 4567 -> 233241234567, or null when it isn't a Ghana number. */
export function platformPhone(input: string | undefined | null): string | null {
  if (!input?.trim()) return null;
  // Saved contacts sometimes keep the 0 after the country code: +233 024...
  const phone = normalizeGhanaPhone(input).replace(/^2330(?=\d{9}$)/, '233');
  return /^233\d{9}$/.test(phone) ? phone : null;
}

/** 233241234567 -> 024 123 4567 */
export function displayPhone(phone: string) {
  const local = `0${phone.slice(3)}`;
  return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

@Injectable()
export class PlatformAuthService implements OnModuleInit {
  private readonly logger = new Logger(PlatformAuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly sessionRevocation: SessionRevocationService,
    @InjectModel(PlatformAdmin.name)
    private readonly adminModel: Model<PlatformAdminDocument>,
  ) {}

  async onModuleInit() {
    await this.ensureSeedAdmin();
  }

  private get secret() {
    const secret = this.config.get<string>('staff.tokenSecret')?.trim() ?? '';
    if (!secret || secret.length < 32) {
      throw new Error('STAFF_TOKEN_SECRET must be set to at least 32 characters');
    }
    return secret;
  }

  private get tokenTtlMs() {
    return this.config.get<number>('staff.tokenTtlMs') ?? 8 * 60 * 60 * 1000;
  }

  getTokenTtlMs() {
    return this.tokenTtlMs;
  }

  /** Sign in with an email address or a Ghana phone number. */
  async login(identifier: string, password: string) {
    const admin = await this.findForLogin(identifier);
    // A password copied from a message often brings a space along.
    const matches = (value: string) => Boolean(admin && verifySecret(value, admin.password));
    if (!admin || !(matches(password) || matches(password.trim()))) {
      const who = identifier.trim();
      const masked = `${who.slice(0, 3)}***${who.slice(-2)}`;
      this.logger.warn(`Sign-in refused for ${masked}: ${admin ? 'wrong password' : 'no active login with that phone or email'}`);
      throw new UnauthorizedException('Wrong email, phone number or password.');
    }

    await this.adminModel.updateOne(
      { adminId: admin.adminId },
      { $set: { lastLoginAt: new Date() } },
    );

    const publicAdmin = this.toPublic(admin);
    const token = this.signToken(publicAdmin.id);
    return {
      token,
      admin: publicAdmin,
      signedInAt: new Date().toISOString(),
    };
  }

  private async findForLogin(identifier: string) {
    const value = identifier.trim();
    if (!value) return null;
    if (value.includes('@')) {
      return this.adminModel
        .findOne({ email: value.toLowerCase(), active: true })
        .lean<AdminSource | null>();
    }
    const phone = platformPhone(value);
    return phone
      ? this.adminModel.findOne({ phone, active: true }).lean<AdminSource | null>()
      : null;
  }

  /** Re-check the signed-in admin's password before showing or changing secrets. */
  async assertPassword(adminId: string, password: string | undefined) {
    const admin = await this.adminModel.findOne({ adminId, active: true }).lean<AdminSource | null>();
    if (!admin || !password || !verifySecret(password, admin.password)) {
      throw new UnauthorizedException('That password is not right.');
    }
  }

  async changeOwnPassword(adminId: string, currentPassword: string, newPassword: string) {
    await this.assertPassword(adminId, currentPassword);
    if (newPassword === currentPassword) {
      throw new BadRequestException('Choose a new password, different from the one you have now.');
    }
    await this.adminModel.updateOne(
      { adminId },
      {
        $set: {
          password: hashSecret(newPassword),
          mustChangePassword: false,
          passwordChangedAt: new Date(),
          // Every other device signed in with the old password is signed out.
          sessionsValidAfter: new Date(),
        },
      },
    );
    return (await this.getAdminById(adminId))!;
  }

  /** A fresh session for the device that just changed the password. */
  newSessionToken(adminId: string) {
    return this.signToken(adminId);
  }

  async updateOwnProfile(
    adminId: string,
    dto: { displayName?: string; phone?: string; email?: string },
  ) {
    const current = await this.adminModel.findOne({ adminId }).lean<AdminSource | null>();
    if (!current) throw new NotFoundException('Login not found.');
    const set: Record<string, unknown> = {};
    const unset: Record<string, ''> = {};
    if (dto.displayName?.trim()) set.displayName = dto.displayName.trim();
    if (dto.phone !== undefined) {
      if (dto.phone.trim()) set.phone = await this.freePhone(dto.phone, adminId);
      else unset.phone = '';
    }
    if (dto.email !== undefined) {
      if (dto.email.trim()) set.email = await this.freeEmail(dto.email, adminId);
      else unset.email = '';
    }
    const nextPhone = 'phone' in unset ? null : (set.phone ?? current.phone);
    const nextEmail = 'email' in unset ? null : (set.email ?? current.email);
    if (!nextPhone && !nextEmail) {
      throw new BadRequestException('Keep an email or a phone number to sign in with.');
    }
    await this.adminModel.updateOne(
      { adminId },
      {
        ...(Object.keys(set).length ? { $set: set } : {}),
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      },
    );
    return (await this.getAdminById(adminId))!;
  }

  /* ---------------------------- Team logins ---------------------------- */

  async listTeam(): Promise<PlatformTeamMember[]> {
    const rows = await this.adminModel.find().sort({ createdAt: 1 }).lean<AdminSource[]>();
    return rows.map((row) => this.toTeam(row));
  }

  /** New login with a temporary password, returned once so it can be sent to them. */
  async createTeamMember(
    actor: PlatformPublicAdmin,
    dto: { displayName: string; phone?: string; email?: string },
  ) {
    this.assertOwner(actor);
    const phone = dto.phone?.trim() ? await this.freePhone(dto.phone) : undefined;
    const email = dto.email?.trim() ? await this.freeEmail(dto.email) : undefined;
    if (!phone && !email) {
      throw new BadRequestException('Add a phone number or an email to sign in with.');
    }
    const tempPassword = temporaryPassword();
    const created = await this.adminModel.create({
      adminId: `platform-${randomUUID()}`,
      displayName: dto.displayName.trim(),
      phone,
      email,
      password: hashSecret(tempPassword),
      role: 'admin',
      mustChangePassword: true,
      active: true,
      createdBy: actor.email,
    });
    const row = (created.toObject ? created.toObject() : created) as AdminSource;
    return { member: this.toTeam(row), tempPassword };
  }

  async resetTeamPassword(actor: PlatformPublicAdmin, adminId: string) {
    this.assertOwner(actor);
    const row = await this.teamRow(adminId, actor);
    const tempPassword = temporaryPassword();
    await this.adminModel.updateOne(
      { adminId },
      { $set: { password: hashSecret(tempPassword), mustChangePassword: true, sessionsValidAfter: new Date() } },
    );
    return { member: this.toTeam({ ...row, mustChangePassword: true }), tempPassword };
  }

  async setTeamActive(actor: PlatformPublicAdmin, adminId: string, active: boolean) {
    this.assertOwner(actor);
    await this.teamRow(adminId, actor);
    await this.adminModel.updateOne({ adminId }, { $set: { active } });
    const row = await this.adminModel.findOne({ adminId }).lean<AdminSource | null>();
    return this.toTeam(row!);
  }

  private assertOwner(actor: PlatformPublicAdmin) {
    if (actor.role !== 'owner') {
      throw new ForbiddenException('Only the platform owner can manage team logins.');
    }
  }

  /** A team login the owner may change: never their own, never another owner. */
  private async teamRow(adminId: string, actor: PlatformPublicAdmin) {
    const row = await this.adminModel.findOne({ adminId }).lean<AdminSource | null>();
    if (!row) throw new NotFoundException('Login not found.');
    if (row.adminId === actor.id || row.role === 'owner') {
      throw new ForbiddenException('Change your own login from your account settings.');
    }
    return row;
  }

  private async freePhone(input: string, adminId?: string) {
    const phone = platformPhone(input);
    if (!phone) throw new BadRequestException('Enter a Ghana phone number, like 024 123 4567.');
    const taken = await this.adminModel.findOne({ phone }).lean<AdminSource | null>();
    if (taken && taken.adminId !== adminId) {
      throw new ConflictException('Another login already uses this phone number.');
    }
    return phone;
  }

  private async freeEmail(input: string, adminId?: string) {
    const email = input.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Enter a valid email address.');
    }
    const taken = await this.adminModel.findOne({ email }).lean<AdminSource | null>();
    if (taken && taken.adminId !== adminId) {
      throw new ConflictException('Another login already uses this email.');
    }
    return email;
  }

  /* ------------------------------ Sessions ------------------------------ */

  verifyToken(token: string): PlatformTokenPayload & { admin: PlatformPublicAdmin } {
    return this.parseToken(token);
  }

  async getAdminById(adminId: string): Promise<PlatformPublicAdmin | null> {
    const admin = await this.adminModel.findOne({ adminId, active: true }).lean<AdminSource | null>();
    return admin ? this.toPublic(admin) : null;
  }

  getSessionPayload(admin: PlatformPublicAdmin, signedInAt: string) {
    return { admin, signedInAt };
  }

  private toPublic(admin: PlatformAdmin): PlatformPublicAdmin {
    return {
      id: admin.adminId,
      email: admin.email || (admin.phone ? displayPhone(admin.phone) : admin.adminId),
      phone: admin.phone ? displayPhone(admin.phone) : null,
      displayName: admin.displayName,
      role: admin.role ?? 'admin',
      mustChangePassword: Boolean(admin.mustChangePassword),
    };
  }

  private toTeam(admin: AdminSource): PlatformTeamMember {
    return {
      ...this.toPublic(admin),
      loginEmail: admin.email ?? null,
      active: admin.active !== false,
      lastLoginAt: admin.lastLoginAt ? new Date(admin.lastLoginAt).toISOString() : null,
      createdAt: admin.createdAt ? new Date(admin.createdAt).toISOString() : null,
    };
  }

  private signToken(adminId: string) {
    const iat = Date.now();
    const exp = iat + this.tokenTtlMs;
    const payload: PlatformTokenPayload = { sub: adminId, typ: 'platform', iat, exp };
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.secret).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  private parseToken(token: string): PlatformTokenPayload & { admin: PlatformPublicAdmin } {
    const [body, sig] = token.split('.');
    if (!body || !sig) throw new UnauthorizedException('Invalid platform session');

    const expected = createHmac('sha256', this.secret).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid platform session');
    }

    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as PlatformTokenPayload;
    if (payload.typ !== 'platform' || !payload.sub || Date.now() > payload.exp) {
      throw new UnauthorizedException('Platform session expired');
    }

    this.sessionRevocation.assertActive(payload.iat);

    return {
      ...payload,
      admin: {
        id: payload.sub,
        email: '',
        phone: null,
        displayName: '',
        role: 'admin',
        mustChangePassword: false,
      },
    };
  }

  async resolveAdminFromToken(
    token: string,
  ): Promise<PlatformTokenPayload & { admin: PlatformPublicAdmin }> {
    await this.sessionRevocation.refresh();
    const payload = this.parseToken(token);
    const row = await this.adminModel.findOne({ adminId: payload.sub, active: true }).lean<AdminSource | null>();
    if (!row) throw new UnauthorizedException('Invalid platform session');
    // Signed in before the password was changed or reset: that session has ended.
    if (row.sessionsValidAfter && payload.iat < new Date(row.sessionsValidAfter).getTime()) {
      throw new UnauthorizedException('Session ended — sign in again');
    }
    return { ...payload, admin: this.toPublic(row) };
  }

  /**
   * The owner login from env (PLATFORM_ADMIN_EMAIL + SEED_PLATFORM_PASSWORD, phone from
   * PLATFORM_ADMIN_PHONE). The env password is a temporary one: the owner must choose
   * their own at first sign-in, and from then on a restart never undoes it.
   */
  private async ensureSeedAdmin() {
    const email = (this.config.get<string>('platform.seedEmail') ?? 'platform@parcela.app')
      .trim()
      .toLowerCase();
    const password = this.config.get<string>('platform.seedPassword')?.trim() ?? '';
    const phone = platformPhone(this.config.get<string>('platform.adminPhone'));
    const existing = await this.adminModel.findOne({ email }).lean<AdminSource | null>();

    if (!password) {
      if (!existing) {
        this.logger.warn(
          'SEED_PLATFORM_PASSWORD not set — platform admin not seeded. Set it in .env to enable platform login.',
        );
      }
      return;
    }

    if (existing) {
      const set: Record<string, unknown> = { active: true, role: 'owner' };
      if (!existing.passwordChangedAt) {
        set.password = ensureHashedSecret(password);
        set.mustChangePassword = true;
      }
      if (phone && existing.phone !== phone) {
        const taken = await this.adminModel.findOne({ phone }).lean<AdminSource | null>();
        if (!taken || taken.adminId === existing.adminId) set.phone = phone;
        else this.logger.warn('PLATFORM_ADMIN_PHONE is already used by another login; owner phone not changed.');
      }
      await this.adminModel.updateOne({ adminId: existing.adminId }, { $set: set });
      this.logger.log(
        existing.passwordChangedAt
          ? `Platform owner ${email} ready (keeps the password they chose)`
          : `Platform owner ${email} ready (password from env)`,
      );
      return;
    }

    await this.adminModel.create({
      adminId: 'platform-admin-01',
      email,
      phone: phone ?? undefined,
      displayName: 'Parcela Platform',
      password: ensureHashedSecret(password),
      role: 'owner',
      mustChangePassword: true,
      active: true,
    });
    this.logger.log(`Seeded platform owner ${email}`);
  }
}
