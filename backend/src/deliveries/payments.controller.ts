import { Controller, ForbiddenException, Get, Headers, HttpCode, Logger, Post, Req, ServiceUnavailableException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { SkipThrottle } from '@nestjs/throttler';
import { DeliveriesService } from './deliveries.service';
import { PaystackService, PaystackUnreachableError } from './paystack.service';
import { WalletService } from './wallet.service';
import { BusinessPayoutsService } from './business-payouts.service';

type PaystackEvent = {
  event: string;
  data: {
    reference?: string;
    amount?: number;
    status?: string;
    metadata?: { kind?: string; riderId?: string; orderId?: string } | null;
  };
};

/**
 * Paystack calls this when a payment or transfer finishes.
 * Set it in Paystack: Settings → API Keys & Webhooks → Webhook URL
 * https://<api host>/api/payments/paystack/webhook
 */
@Controller('payments/paystack')
@SkipThrottle()
export class PaystackWebhookController {
  private readonly logger = new Logger(PaystackWebhookController.name);

  constructor(
    private readonly paystack: PaystackService,
    private readonly deliveries: DeliveriesService,
    private readonly wallet: WalletService,
    private readonly payouts: BusinessPayoutsService,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  async webhook(@Req() req: { rawBody?: Buffer; body: PaystackEvent }, @Headers('x-paystack-signature') signature?: string) {
    if (!this.paystack.checkSignature(req.rawBody, signature)) throw new ForbiddenException('Bad signature.');
    const { event, data } = req.body;
    const reference = data?.reference ?? '';
    try {
      if (event === 'charge.success') {
        const kind = data.metadata?.kind;
        if (kind === 'order') {
          await this.deliveries.markPaidByPaystack(reference, data.metadata?.orderId);
        } else if (kind === 'handin' && data.metadata?.riderId) {
          // Check with Paystack before counting the money.
          const tx = await this.paystack.verify(reference);
          if (tx.status === 'success' && tx.currency === 'GHS') {
            await this.wallet.recordHandIn(data.metadata.riderId, tx.amount / 100, reference, 'paystack');
          }
        }
      } else if (event === 'transfer.success' || event === 'transfer.failed' || event === 'transfer.reversed') {
        const result = event === 'transfer.success' ? 'done' : 'failed';
        // Goods money to a business ("biz-..."), otherwise a rider's withdrawal.
        if (reference.startsWith('biz-')) await this.payouts.transferResult(reference, result);
        else await this.wallet.transferResult(reference, result);
      }
    } catch (err) {
      // Paystack itself didn't answer our check: ask Paystack to send this event again later
      // (saving it twice is safe). Any other error: answer 200 so it doesn't retry forever.
      if (err instanceof PaystackUnreachableError) {
        this.logger.warn(`Paystack ${event} ${reference}: verify unreachable, asking for a retry`);
        throw new ServiceUnavailableException('Try again later.');
      }
      this.logger.error(`Paystack ${event} ${reference} failed: ${String(err)}`);
      this.wallet.alertTeam(`Paystack ${event} not saved`, `${reference}: ${String(err)}. Check it in Paystack.`);
    }
    return { ok: true };
  }
}

/**
 * Vercel runs this once a day (see "crons" in backend/vercel.json) to send
 * "one payment" businesses their goods money. Vercel sends CRON_SECRET as a
 * Bearer token; without that secret set on the server, nothing runs.
 */
@Controller('payments/business-payouts')
@SkipThrottle()
export class BusinessPayoutCronController {
  constructor(
    private readonly payouts: BusinessPayoutsService,
    private readonly wallet: WalletService,
    private readonly deliveries: DeliveriesService,
  ) {}

  @Get('run')
  async run(@Headers('authorization') auth?: string) {
    const secret = (process.env.CRON_SECRET ?? '').trim();
    const given = Buffer.from(auth ?? '');
    const wanted = Buffer.from(`Bearer ${secret}`);
    if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
      throw new ForbiddenException('Not allowed.');
    }
    // Payments Paystack has but we were never told about.
    const payments = await this.deliveries.recheckPayments();
    // Businesses their goods money, then riders anything still waiting in their wallets.
    const businesses = await this.payouts.runDaily();
    const riders = await this.wallet.autoPayoutAll();
    return { payments, businesses, riders };
  }
}
