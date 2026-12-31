import {
  ForbiddenException,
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
  RiderMomoChangeDto,
  RiderPhotoDto,
  RiderOnlineDto,
  OptionalAmountDto,
  WalletAmountDto,
  AcceptTermsDto,
} from './rider-app.dto';
import { RiderAppService } from './rider-app.service';
import { PushService } from './push.service';
import { WalletService } from './wallet.service';
import { PushSubscribeDto } from './push.dto';
import { phoneKey } from './rider-steps';

type RiderRequest = {
  headers: { authorization?: string };
  method?: string;
  originalUrl?: string;
  url?: string;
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
    // A password the team gave out must be replaced before anything else is allowed.
    if ((req.rider as { mustChangePassword?: boolean }).mustChangePassword) {
      const path = (req.originalUrl ?? req.url ?? '').split('?')[0]!.replace(/\/+$/, '');
      const allowed =
        (req.method === 'GET' && path.endsWith('/rider-app/me')) ||
        (req.method === 'POST' && (path.endsWith('/rider-app/me/password') || path.endsWith('/rider-app/me/logout')));
      if (!allowed) throw new ForbiddenException('Choose your own password first.');
    }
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

  /** Forgot password: asks the team to reset it. Same answer for any number. */
  @Post('forgot')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  askReset(@Body() dto: RiderPhoneDto) {
    return this.app.askReset(dto.phone);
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
  constructor(
    private readonly app: RiderAppService,
    private readonly push: PushService,
    private readonly wallets: WalletService,
  ) {}

  @Get()
  me(@Req() req: RiderRequest) {
    return this.app.me(req.rider);
  }

  @Post('password')
  setPassword(@Req() req: RiderRequest, @Body() dto: RiderPasswordDto) {
    return this.app.setPassword(req.rider, dto.password, req.riderToken);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Req() req: RiderRequest) {
    return this.app.logout(req.riderToken);
  }

  @Post('online')
  @HttpCode(200)
  async setOnline(@Req() req: RiderRequest, @Body() dto: RiderOnlineDto) {
    if (dto.online && (await this.wallets.summary(req.rider.riderId)).overCashLimit) {
      throw new ForbiddenException('Hand in the cash you are holding before you go online.');
    }
    return this.app.setOnline(req.rider, dto.online);
  }

  @Get('wallet')
  myWallet(@Req() req: RiderRequest) {
    return this.wallets.summary(req.rider.riderId);
  }

  @Post('wallet/withdraw')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  withdraw(@Req() req: RiderRequest, @Body() dto: WalletAmountDto) {
    return this.wallets.withdraw(req.rider, dto.amount);
  }

  @Post('wallet/hand-in')
  @HttpCode(200)
  handIn(@Req() req: RiderRequest, @Body() dto: OptionalAmountDto) {
    return this.wallets.handInLink(req.rider, dto.amount);
  }

  @Post('orders/:id/cash')
  @HttpCode(200)
  collectCash(@Req() req: RiderRequest, @Param('id') id: string) {
    if (req.rider.status !== 'active') throw new ForbiddenException('Your account is not active.');
    return this.wallets.collectCash(req.rider, id);
  }

  @Post('orders/:id/pay-link')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  payLink(@Req() req: RiderRequest, @Param('id') id: string) {
    return this.app.sendPayLink(req.rider, id);
  }

  @Get('push/config')
  pushConfig() {
    return { enabled: this.push.enabled, publicKey: this.push.publicKey };
  }

  @Post('push/subscribe')
  @HttpCode(200)
  pushSubscribe(@Req() req: RiderRequest, @Body() dto: PushSubscribeDto) {
    return this.push.subscribeRider(dto, phoneKey(req.rider.phone));
  }

  @Post('momo')
  requestMomoChange(@Req() req: RiderRequest, @Body() dto: RiderMomoChangeDto) {
    return this.app.requestMomoChange(req.rider, dto.network, dto.number);
  }

  @Post('photo')
  requestPhotoChange(@Req() req: RiderRequest, @Body() dto: RiderPhotoDto) {
    return this.app.requestPhotoChange(req.rider, dto.image);
  }


  @Put('documents')
  uploadDocument(@Req() req: RiderRequest, @Body() dto: RiderDocumentDto) {
    return this.app.uploadDocument(req.rider, dto.kind, dto.image);
  }

  @Patch('steps')
  saveStep(@Req() req: RiderRequest, @Body() dto: RiderStepDto) {
    return this.app.saveStep(req.rider, dto.step, dto.fields);
  }

  @Post('terms')
  acceptTerms(@Req() req: RiderRequest, @Body() dto: AcceptTermsDto) {
    return this.app.acceptTerms(req.rider, dto.version);
  }

  @Post('submit')
  submit(@Req() req: RiderRequest) {
    return this.app.submit(req.rider);
  }

  @Get('offers')
  offers(@Req() req: RiderRequest) {
    return this.app.offers(req.rider);
  }

  @Post('offers/:id/accept')
  @HttpCode(200)
  async acceptOffer(@Req() req: RiderRequest, @Param('id') id: string) {
    // Holding too much cash: hand it in before taking more deliveries.
    if ((await this.wallets.summary(req.rider.riderId)).overCashLimit) {
      throw new ForbiddenException('Hand in the cash you are holding before taking more deliveries.');
    }
    return this.app.acceptOffer(req.rider, id);
  }

  @Post('offers/:id/decline')
  @HttpCode(200)
  declineOffer(@Req() req: RiderRequest, @Param('id') id: string) {
    return this.app.declineOffer(req.rider, id);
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
