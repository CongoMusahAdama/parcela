import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  PLATFORM_AUTH_COOKIE,
  clearAuthCookie,
  setAuthCookie,
} from '../../common/utils/auth-cookie.util';
import { SmsService } from '../../sms/sms.service';
import { StaffAuthService } from '../../staff/staff-auth.service';
import { SessionRevocationService } from '../../common/services/session-revocation.service';
import {
  ChangePlatformPasswordDto,
  CreatePlatformTeamMemberDto,
  PlatformLoginDto,
  ResetPlatformTeamPasswordDto,
  SetPlatformTeamActiveDto,
  UpdatePlatformAccountDto,
} from '../dto/platform-login.dto';
import { AllowPendingPassword, PlatformAuthGuard } from '../guards/platform-auth.guard';
import { PlatformAuditService } from '../services/platform-audit.service';
import {
  PlatformAuthService,
  type PlatformTeamMember,
} from '../services/platform-auth.service';

type PlatformRequest = {
  platform: Awaited<ReturnType<PlatformAuthService['resolveAdminFromToken']>>;
};

@Controller('platform')
export class PlatformAuthController {
  constructor(
    private readonly platformAuth: PlatformAuthService,
    private readonly sessionRevocation: SessionRevocationService,
    private readonly staffAuth: StaffAuthService,
    private readonly audit: PlatformAuditService,
    private readonly sms: SmsService,
    private readonly config: ConfigService,
  ) {}

  /** Sign in with an email address or phone number. */
  @Post('login')
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  async login(@Body() dto: PlatformLoginDto, @Res({ passthrough: true }) res: Response) {
    const identifier = (dto.login ?? dto.email ?? '').trim();
    if (!identifier) throw new BadRequestException('Enter your email or phone number.');
    const result = await this.platformAuth.login(identifier, dto.password);
    setAuthCookie(res, PLATFORM_AUTH_COOKIE, result.token, this.platformAuth.getTokenTtlMs());
    const phone = this.config.get<string>('platform.adminPhone')?.trim() ?? '';
    if (phone) {
      void this.sms.sendSecureLoginAlert({
        phone,
        displayName: result.admin.displayName,
        role: 'platform',
      });
    }
    return this.platformAuth.getSessionPayload(result.admin, result.signedInAt);
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    clearAuthCookie(res, PLATFORM_AUTH_COOKIE);
    return { ok: true };
  }

  /**
   * The open dashboard checks in here every minute, which keeps the session
   * going: a fresh cookie once the current one is a few minutes old. Close the
   * dashboard and the session ends 30 minutes later.
   */
  @Get('session')
  @UseGuards(PlatformAuthGuard)
  @AllowPendingPassword()
  session(@Req() req: PlatformRequest, @Res({ passthrough: true }) res: Response) {
    if (Date.now() - req.platform.iat > 2 * 60 * 1000) {
      setAuthCookie(res, PLATFORM_AUTH_COOKIE, this.platformAuth.newSessionToken(req.platform.admin.id), this.platformAuth.getTokenTtlMs());
    }
    return this.platformAuth.getSessionPayload(
      req.platform.admin,
      new Date(req.platform.iat).toISOString(),
    );
  }

  /** Change your own password (required after signing in with a temporary one). */
  @Post('account/password')
  @UseGuards(PlatformAuthGuard)
  @AllowPendingPassword()
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  async changePassword(
    @Body() dto: ChangePlatformPasswordDto,
    @Req() req: PlatformRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const admin = await this.platformAuth.changeOwnPassword(
      req.platform.admin.id,
      dto.currentPassword,
      dto.newPassword,
    );
    // Other devices are now signed out; this one gets a new session.
    setAuthCookie(res, PLATFORM_AUTH_COOKIE, this.platformAuth.newSessionToken(admin.id), this.platformAuth.getTokenTtlMs());
    await this.audit.record({
      action: 'Password changed',
      detail: `${admin.displayName} set a new platform password`,
      actorEmail: admin.email,
    });
    return this.platformAuth.getSessionPayload(admin, new Date(req.platform.iat).toISOString());
  }

  /** Your name, and the phone number or email you sign in with. */
  @Patch('account')
  @UseGuards(PlatformAuthGuard)
  @SkipThrottle({ auth: true })
  async updateAccount(@Body() dto: UpdatePlatformAccountDto, @Req() req: PlatformRequest) {
    const admin = await this.platformAuth.updateOwnProfile(req.platform.admin.id, dto);
    return this.platformAuth.getSessionPayload(admin, new Date(req.platform.iat).toISOString());
  }

  @Get('team')
  @UseGuards(PlatformAuthGuard)
  @SkipThrottle({ auth: true })
  listTeam() {
    return this.platformAuth.listTeam();
  }

  /** Owner only: a new login with a temporary password (shown once). */
  @Post('team')
  @UseGuards(PlatformAuthGuard)
  @SkipThrottle({ auth: true })
  async createTeamMember(@Body() dto: CreatePlatformTeamMemberDto, @Req() req: PlatformRequest) {
    const result = await this.platformAuth.createTeamMember(req.platform.admin, dto);
    await this.audit.record({
      action: 'Team login added',
      detail: `${result.member.displayName} (${result.member.phone ?? result.member.loginEmail})`,
      actorEmail: req.platform.admin.email,
    });
    const smsSent = dto.sendSms ? await this.textLogin(result.member, result.tempPassword) : false;
    return { ...result, smsSent };
  }

  @Post('team/:id/reset-password')
  @UseGuards(PlatformAuthGuard)
  @SkipThrottle({ auth: true })
  async resetTeamPassword(
    @Param('id') id: string,
    @Body() dto: ResetPlatformTeamPasswordDto,
    @Req() req: PlatformRequest,
  ) {
    const result = await this.platformAuth.resetTeamPassword(req.platform.admin, id);
    await this.audit.record({
      action: 'Team password reset',
      detail: result.member.displayName,
      actorEmail: req.platform.admin.email,
    });
    const smsSent = dto.sendSms ? await this.textLogin(result.member, result.tempPassword) : false;
    return { ...result, smsSent };
  }

  @Patch('team/:id')
  @UseGuards(PlatformAuthGuard)
  @SkipThrottle({ auth: true })
  async setTeamActive(
    @Param('id') id: string,
    @Body() dto: SetPlatformTeamActiveDto,
    @Req() req: PlatformRequest,
  ) {
    const member = await this.platformAuth.setTeamActive(req.platform.admin, id, dto.active);
    await this.audit.record({
      action: dto.active ? 'Team login turned on' : 'Team login turned off',
      detail: member.displayName,
      actorEmail: req.platform.admin.email,
    });
    return member;
  }

  @Post('sessions/revoke-all')
  @UseGuards(PlatformAuthGuard)
  async revokeAllSessions(@Req() req: PlatformRequest) {
    if (req.platform.admin.role !== 'owner') throw new ForbiddenException('Only the owner can sign everyone out.');
    const result = await this.sessionRevocation.revokeAllSessions();
    this.staffAuth.clearAllActiveSessions();
    await this.audit.record({
      action: 'Global sign-out',
      detail: 'All HQ, lead, staff, and platform sessions revoked',
      actorEmail: req.platform.admin.email,
    });
    return { ok: true, ...result };
  }

  private async textLogin(member: PlatformTeamMember, tempPassword: string) {
    // With SMS off the message would only be written to the server log: never log a password.
    if (!member.phone || !this.config.get<boolean>('mnotify.enabled')) return false;
    const site = this.config.get<string>('app.publicWebUrl') ?? 'https://useparcela.com';
    return this.sms.sendSms(
      member.phone,
      `Parcela: your platform login is ready. Sign in at ${site}/platform/login with ${member.phone} and the temporary password ${tempPassword}. You will choose your own password straight away.`,
    );
  }
}
