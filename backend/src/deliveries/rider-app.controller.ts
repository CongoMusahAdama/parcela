import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { readBearerToken } from '../common/utils/auth-cookie.util';
import {
  RiderDocumentDto,
  RiderLoginDto,
  RiderOrderStatusDto,
  RiderPasswordDto,
  RiderPhoneDto,
  RiderRegisterDto,
  RiderStepDto,
  RiderVerifyDto,
} from './rider-app.dto';
import { RiderAppService } from './rider-app.service';

type RiderRequest = {
  headers: { authorization?: string };
  rider: Awaited<ReturnType<RiderAppService['resolve']>>;
  riderToken: string;
};

/** Rider app requests carry "Authorization: Bearer <token>" from log-in. */
@Injectable()
export class RiderAuthGuard implements CanActivate {
  constructor(private readonly app: RiderAppService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<RiderRequest>();
    const token = readBearerToken(req.headers.authorization);
    if (!token) throw new UnauthorizedException('Please log in.');
    req.rider = await this.app.resolve(token);
    req.riderToken = token;
    return true;
  }
}

/** Sign-up and log-in for the rider app. */
@Controller('rider-app')
export class RiderAuthController {
  constructor(private readonly app: RiderAppService) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(@Body() dto: RiderRegisterDto) {
    return this.app.register(dto);
  }

  @Post('code')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestCode(@Body() dto: RiderPhoneDto) {
    return this.app.requestCode(dto.phone);
  }

  @Post('verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verify(@Body() dto: RiderVerifyDto) {
    return this.app.verifyCode(dto.phone, dto.code);
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: RiderLoginDto) {
    return this.app.login(dto.phone, dto.password);
  }
}

/** Everything a logged-in rider does. */
@Controller('rider-app/me')
@UseGuards(RiderAuthGuard)
@SkipThrottle({ auth: true })
export class RiderMeController {
  constructor(private readonly app: RiderAppService) {}

  @Get()
  me(@Req() req: RiderRequest) {
    return this.app.me(req.rider);
  }

  @Post('password')
  setPassword(@Req() req: RiderRequest, @Body() dto: RiderPasswordDto) {
    return this.app.setPassword(req.rider, dto.password);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Req() req: RiderRequest) {
    return this.app.logout(req.riderToken);
  }

  @Put('documents')
  uploadDocument(@Req() req: RiderRequest, @Body() dto: RiderDocumentDto) {
    return this.app.uploadDocument(req.rider, dto.kind, dto.image);
  }

  @Patch('steps')
  saveStep(@Req() req: RiderRequest, @Body() dto: RiderStepDto) {
    return this.app.saveStep(req.rider, dto.step, dto.fields);
  }

  @Post('submit')
  submit(@Req() req: RiderRequest) {
    return this.app.submit(req.rider);
  }

  @Get('orders')
  orders(@Req() req: RiderRequest) {
    return this.app.orders(req.rider);
  }

  @Patch('orders/:id/status')
  orderStatus(@Req() req: RiderRequest, @Param('id') id: string, @Body() dto: RiderOrderStatusDto) {
    return this.app.updateOrderStatus(req.rider, id, dto.status);
  }
}
