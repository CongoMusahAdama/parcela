import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PLATFORM_AUTH_COOKIE, readAuthToken } from '../../common/utils/auth-cookie.util';
import { PlatformAuthService } from '../services/platform-auth.service';

const ALLOW_PENDING_PASSWORD = 'platform:allow-pending-password';

/**
 * Routes a login with a temporary password may still use (session, change password,
 * sign out). Everything else answers 403 until they choose their own password.
 */
export const AllowPendingPassword = () => SetMetadata(ALLOW_PENDING_PASSWORD, true);

@Injectable()
export class PlatformAuthGuard implements CanActivate {
  constructor(
    private readonly platformAuth: PlatformAuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      cookies?: Record<string, string>;
      platform?: Awaited<ReturnType<PlatformAuthService['resolveAdminFromToken']>>;
    }>();

    const token = readAuthToken(
      request.headers.authorization,
      request.cookies,
      PLATFORM_AUTH_COOKIE,
    );
    if (!token) {
      throw new UnauthorizedException('Platform authorization required');
    }

    request.platform = await this.platformAuth.resolveAdminFromToken(token);

    if (request.platform.admin.mustChangePassword) {
      const allowed = this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (!allowed) {
        throw new ForbiddenException('Choose your own password before using the platform.');
      }
    }
    return true;
  }
}
