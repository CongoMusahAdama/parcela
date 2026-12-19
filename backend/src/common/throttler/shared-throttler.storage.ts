import { Injectable, Logger, Optional } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { PgService } from '../../database/pg.service';

/**
 * Strict limits (logins, codes, bookings: anything at or under this per window) are
 * counted in Postgres, so they hold across every serverless instance and cold start.
 * Loose limits stay in memory, so ordinary requests don't pay a database round trip.
 */
const SHARED_AT_OR_BELOW = 30;

@Injectable()
export class SharedThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(SharedThrottlerStorage.name);
  private readonly memory = new ThrottlerStorageService();
  private ready: Promise<void> | null = null;

  constructor(@Optional() private readonly pg?: PgService) {}

  private setup() {
    this.ready ??= this.pg!.pool
      .query(
        `CREATE TABLE IF NOT EXISTS throttle_hits (
           key text PRIMARY KEY,
           hits integer NOT NULL,
           expires_at timestamptz NOT NULL
         )`,
      )
      .then(() => undefined)
      .catch((err) => {
        this.ready = null;
        throw err;
      });
    return this.ready;
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number, name: string): Promise<ThrottlerStorageRecord> {
    if (!this.pg || limit > SHARED_AT_OR_BELOW) return this.memory.increment(key, ttl, limit, blockDuration, name);
    try {
      await this.setup();
      const windowMs = Math.max(ttl, blockDuration);
      const result = await this.pg.pool.query<{ hits: number; left_ms: string }>(
        `INSERT INTO throttle_hits (key, hits, expires_at)
         VALUES ($1, 1, now() + ($2::text || ' milliseconds')::interval)
         ON CONFLICT (key) DO UPDATE SET
           hits = CASE WHEN throttle_hits.expires_at <= now() THEN 1 ELSE throttle_hits.hits + 1 END,
           expires_at = CASE WHEN throttle_hits.expires_at <= now()
             THEN now() + ($2::text || ' milliseconds')::interval ELSE throttle_hits.expires_at END
         RETURNING hits, (extract(epoch FROM expires_at - now()) * 1000)::bigint::text AS left_ms`,
        [`${name}:${key}`, String(windowMs)],
      );
      const hits = result.rows[0]?.hits ?? 1;
      const leftSec = Math.max(1, Math.ceil(Number(result.rows[0]?.left_ms ?? ttl) / 1000));
      // Now and then, clear out old windows.
      if (Math.random() < 0.01) void this.pg.pool.query('DELETE FROM throttle_hits WHERE expires_at < now()').catch(() => undefined);
      return { totalHits: hits, timeToExpire: leftSec, isBlocked: hits > limit, timeToBlockExpire: hits > limit ? leftSec : 0 };
    } catch (err) {
      // Never take the API down because the limiter's table is unreachable.
      this.logger.warn(`Shared rate limit unavailable, using memory: ${String(err)}`);
      return this.memory.increment(key, ttl, limit, blockDuration, name);
    }
  }
}

/**
 * Rate limits keyed on the real visitor: Vercel's own header (it can't be faked by the
 * client), then the first forwarded address, then the socket.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    const headers = (req.headers ?? {}) as Record<string, string | string[] | undefined>;
    const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.split(',')[0]?.trim();
    return Promise.resolve(first(headers['x-vercel-forwarded-for']) || first(headers['x-real-ip']) || (req.ip as string) || 'unknown');
  }
}
