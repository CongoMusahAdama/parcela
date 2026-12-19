import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as webpush from 'web-push';
import type { PushSubscribeDto } from './push.dto';
import {
  PushSubscriptionDocument,
  PushSubscriptionRecord,
} from './push-subscription.schema';

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  /** Lets the dashboard open this order when the notification is tapped. */
  orderId?: string;
  tag?: string;
  /** Number to show on the app icon (unconfirmed orders). */
  badge?: number;
};

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private configured = false;

  constructor(
    @InjectModel(PushSubscriptionRecord.name)
    private readonly subs: Model<PushSubscriptionDocument>,
    private readonly config: ConfigService,
  ) {
    const publicKey = this.publicKey;
    const privateKey = this.config.get<string>('push.privateKey') ?? '';
    if (publicKey && privateKey) {
      webpush.setVapidDetails(
        this.config.get<string>('push.subject') ?? 'https://useparcela.com',
        publicKey,
        privateKey,
      );
      this.configured = true;
    } else {
      this.logger.warn('VAPID keys not set: push notifications are off');
    }
  }

  get publicKey() {
    return this.config.get<string>('push.publicKey') ?? '';
  }

  get enabled() {
    return this.configured;
  }

  async subscribe(dto: PushSubscribeDto, adminEmail: string) {
    const existing = await this.subs.findOne({ endpoint: dto.endpoint }).lean();
    const fields = {
      p256dh: dto.keys.p256dh,
      auth: dto.keys.auth,
      adminEmail,
      userAgent: dto.userAgent,
    };
    if (existing) {
      await this.subs.updateOne({ endpoint: dto.endpoint }, { $set: fields });
    } else {
      await this.subs.create({ endpoint: dto.endpoint, ...fields });
    }
    return { ok: true, devices: await this.subs.countDocuments({}) };
  }

  /** A rider's phone, so they get a push when the team gives them an order. */
  async subscribeRider(dto: PushSubscribeDto, riderPhone: string) {
    const fields = { p256dh: dto.keys.p256dh, auth: dto.keys.auth, riderPhone, userAgent: dto.userAgent, adminEmail: undefined as string | undefined };
    const existing = await this.subs.findOne({ endpoint: dto.endpoint }).lean();
    if (existing) await this.subs.updateOne({ endpoint: dto.endpoint }, { $set: fields });
    else await this.subs.create({ endpoint: dto.endpoint, ...fields });
    return { ok: true };
  }

  /** Sends to one rider's phones. Returns how many got it. */
  /** Forget a deleted rider's phones. */
  async removeRider(riderPhone: string) {
    const subs = (await this.subs.find().lean<PushSubscriptionRecord[]>()).filter((s) => s.riderPhone === riderPhone);
    for (const sub of subs) await this.subs.deleteOne({ endpoint: (sub as { endpoint: string }).endpoint });
  }

  async sendToRider(riderPhone: string, payload: PushPayload): Promise<number> {
    if (!this.configured) return 0;
    const subs = (await this.subs.find().lean<PushSubscriptionRecord[]>()).filter((s) => s.riderPhone === riderPhone);
    return this.deliver(subs, payload);
  }

  async unsubscribe(endpoint: string) {
    await this.subs.deleteOne({ endpoint });
    return { ok: true };
  }

  /** Sends to every team device (not riders' phones). */
  async sendToAll(payload: PushPayload): Promise<number> {
    if (!this.configured) return 0;
    const subs = (await this.subs.find().lean<PushSubscriptionRecord[]>()).filter((s) => !s.riderPhone);
    return this.deliver(subs, payload);
  }

  /** Drops devices the push service says are gone. */
  private async deliver(subs: PushSubscriptionRecord[], payload: PushPayload): Promise<number> {
    const body = JSON.stringify(payload);
    let sent = 0;
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            body,
            { TTL: 60 * 60 * 24, urgency: 'high' },
          );
          sent += 1;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await this.subs.deleteOne({ endpoint: sub.endpoint });
          } else {
            this.logger.warn(`Push failed (${status ?? 'network'}): ${String(error)}`);
          }
        }
      }),
    );
    return sent;
  }
}
