import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'crypto';

const API = 'https://api.paystack.co';

/** Paystack's codes for Ghana mobile money networks. */
const MOMO_BANK_CODE: Record<string, string> = { MTN: 'MTN', Telecel: 'VOD', AT: 'ATL' };

type PaystackResponse<T> = { status: boolean; message: string; data: T };

/**
 * Paystack didn't answer (timeout, network, or its own 5xx), so we can't tell
 * whether the request went through. Money calls must treat this as "unknown",
 * never as "failed".
 */
export class PaystackUnreachableError extends Error {}

/**
 * Talks to Paystack: payment links (customers, cash hand-ins), and transfers
 * to riders' MoMo. Off until PAYSTACK_SECRET_KEY is set on the server.
 */
@Injectable()
export class PaystackService {
  private readonly logger = new Logger(PaystackService.name);

  constructor(private readonly config: ConfigService) {}

  private get secret() {
    return (this.config.get<string>('PAYSTACK_SECRET_KEY') ?? process.env.PAYSTACK_SECRET_KEY ?? '').trim();
  }

  get enabled() {
    return Boolean(this.secret);
  }

  /** "test" or "live", from the key, so the dashboard can warn about test mode. */
  get mode(): 'off' | 'test' | 'live' {
    if (!this.secret) return 'off';
    return this.secret.startsWith('sk_live_') ? 'live' : 'test';
  }

  /** Short name for the Paystack account in use, made from the key (the key can't be read back from it). */
  private get account() {
    return createHash('sha256').update(this.secret).digest('hex').slice(0, 10);
  }

  /**
   * Recipient and subaccount codes only work in the Paystack account that made them. They are
   * saved with that account's tag, so after a key change they are made again, not used by mistake.
   */
  tagCode(code: string) {
    return `${this.account}:${code}`;
  }

  /** The saved code, or null when there is none or it belongs to another Paystack account. */
  readCode(saved: string | null | undefined) {
    const tag = `${this.account}:`;
    return saved?.startsWith(tag) ? saved.slice(tag.length) : null;
  }

  private async call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    if (!this.enabled) throw new BadRequestException('Paystack is not set up yet.');
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method: init.method ?? 'GET',
        headers: { Authorization: `Bearer ${this.secret}`, 'Content-Type': 'application/json' },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      this.logger.warn(`Paystack ${path} did not answer: ${String(err)}`);
      throw new PaystackUnreachableError('Paystack did not answer.');
    }
    if (res.status >= 500) {
      this.logger.warn(`Paystack ${path} answered ${res.status}`);
      throw new PaystackUnreachableError(`Paystack error ${res.status}`);
    }
    const json = (await res.json().catch(() => null)) as PaystackResponse<T> | null;
    if (!res.ok || !json?.status) {
      const message = json?.message ?? `Paystack error ${res.status}`;
      this.logger.warn(`Paystack ${path} failed: ${message}`);
      throw new BadRequestException(`Paystack: ${message}`);
    }
    return json.data;
  }

  /**
   * A payment page for an amount in GHS. Customers pay by MoMo or card.
   * Paystack needs an email; we use one on our own domain per payment.
   */
  async createPaymentLink(input: {
    reference: string;
    amount: number;
    metadata: Record<string, string>;
    callbackUrl?: string;
    /** Payment methods offered (default MoMo and card). */
    channels?: Array<'mobile_money' | 'card'>;
    /** Split: the business's subaccount gets everything except Parcela's part. */
    split?: { subaccount: string; parcelaAmount: number; businessPaysFee: boolean };
  }) {
    const data = await this.call<{ authorization_url: string; reference: string }>('/transaction/initialize', {
      method: 'POST',
      body: {
        email: `pay+${input.reference.toLowerCase().replace(/[^a-z0-9-]/g, '')}@useparcela.com`,
        amount: Math.round(input.amount * 100),
        currency: 'GHS',
        reference: input.reference,
        channels: input.channels ?? ['mobile_money', 'card'],
        metadata: input.metadata,
        callback_url: input.callbackUrl,
        ...(input.split
          ? {
              subaccount: input.split.subaccount,
              // Parcela's flat part (the delivery fee); the rest goes to the business.
              transaction_charge: Math.round(input.split.parcelaAmount * 100),
              // Paystack's fee comes out of the business's part (see businessFee).
              bearer: input.split.businessPaysFee ? 'subaccount' : 'account',
            }
          : {}),
      },
    });
    return { url: data.authorization_url, reference: data.reference };
  }

  /** Checks a payment with Paystack directly (used with the webhook as a second check). */
  async verify(reference: string) {
    return this.call<{ status: string; amount: number; fees?: number | null; currency: string; channel: string; metadata: Record<string, string> | null }>(
      `/transaction/verify/${encodeURIComponent(reference)}`,
    );
  }

  /** A saved MoMo account to send transfers to. */
  async createRecipient(input: { name: string; number: string; network: string }) {
    const bankCode = MOMO_BANK_CODE[input.network];
    if (!bankCode) throw new BadRequestException('Unknown MoMo network.');
    const data = await this.call<{ recipient_code: string }>('/transferrecipient', {
      method: 'POST',
      body: { type: 'mobile_money', name: input.name, account_number: input.number, bank_code: bankCode, currency: 'GHS' },
    });
    return data.recipient_code;
  }

  /** A saved Ghana bank account to send transfers to (bank code from listBanks). */
  async createBankRecipient(input: { name: string; number: string; bankCode: string }) {
    const data = await this.call<{ recipient_code: string }>('/transferrecipient', {
      method: 'POST',
      body: { type: 'ghipss', name: input.name, account_number: input.number, bank_code: input.bankCode, currency: 'GHS' },
    });
    return data.recipient_code;
  }

  /** A business's MoMo or bank account as a Paystack subaccount, for split payments. */
  async createSubaccount(input: { businessName: string; method: 'momo' | 'bank'; network: string; number: string; phone?: string }) {
    const bank = input.method === 'bank' ? input.network : MOMO_BANK_CODE[input.network];
    if (!bank) throw new BadRequestException('Unknown MoMo network.');
    const data = await this.call<{ subaccount_code: string }>('/subaccount', {
      method: 'POST',
      body: {
        business_name: input.businessName.slice(0, 100),
        settlement_bank: bank,
        account_number: input.number,
        // Unused when each payment sets Parcela's flat part, but Paystack requires it.
        percentage_charge: 0,
        primary_contact_phone: input.phone,
        description: 'Parcela one-payment business',
      },
    });
    return data.subaccount_code;
  }

  /** Ghana banks Paystack can send to, for the business payout form. */
  async listBanks() {
    if (!this.enabled) return [];
    const data = await this.call<Array<{ name: string; code: string; type: string }>>('/bank?currency=GHS&type=ghipss');
    return data.map((b) => ({ name: b.name, code: b.code }));
  }

  /** Sends money from Parcela's Paystack balance to a rider's MoMo. */
  async transfer(input: { recipient: string; amount: number; reference: string; reason: string }) {
    return this.call<{ transfer_code: string; status: string }>('/transfer', {
      method: 'POST',
      body: {
        source: 'balance',
        amount: Math.round(input.amount * 100),
        recipient: input.recipient,
        reference: input.reference,
        reason: input.reason,
        currency: 'GHS',
      },
    });
  }

  /** How a transfer ended, asked from Paystack by our own reference. */
  async verifyTransfer(reference: string) {
    return this.call<{ status: string; transfer_code: string }>(`/transfer/verify/${encodeURIComponent(reference)}`);
  }

  /** True when the webhook really came from Paystack (signed with our secret key). */
  checkSignature(raw: Buffer | undefined, signature: string | undefined) {
    if (!this.enabled || !raw || !signature) return false;
    const expected = createHmac('sha512', this.secret).update(raw).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
