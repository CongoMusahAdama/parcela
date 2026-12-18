import { Controller, ForbiddenException, Headers, HttpCode, Logger, Post, Req } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DeliveriesService } from './deliveries.service';
import { PaystackService } from './paystack.service';
import { WalletService } from './wallet.service';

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
      } else if (event === 'transfer.success') {
        await this.wallet.transferResult(reference, 'done');
      } else if (event === 'transfer.failed' || event === 'transfer.reversed') {
        await this.wallet.transferResult(reference, 'failed');
      }
    } catch (err) {
      // Answer 200 anyway so Paystack doesn't retry forever; the log shows what went wrong.
      this.logger.error(`Paystack ${event} ${reference} failed: ${String(err)}`);
      this.wallet.alertTeam(`Paystack ${event} not saved`, `${reference}: ${String(err)}. Check it in Paystack.`);
    }
    return { ok: true };
  }
}
