import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'crypto';

/**
 * Keeps API keys safe at rest. Each key is stored two ways, never in plain text:
 *  - a keyed hash (HMAC-SHA256), used to recognise the key when it is sent to us;
 *  - an AES-256-GCM sealed copy, opened only when an admin re-enters their password.
 * Both are derived from one server secret, so a copy of the database alone is useless.
 */
export class SecretBox {
  private readonly hashKey: Buffer;
  private readonly sealKey: Buffer;

  constructor(serverSecret: string) {
    if (!serverSecret || serverSecret.length < 32) {
      throw new Error('ORDER_KEY_SECRET (or STAFF_TOKEN_SECRET) must be at least 32 characters');
    }
    const derive = (info: string) =>
      Buffer.from(hkdfSync('sha256', serverSecret, 'parcela-secret-box', info, 32));
    this.hashKey = derive('order-key-hash');
    this.sealKey = derive('order-key-seal');
  }

  hash(plain: string): string {
    return createHmac('sha256', this.hashKey).update(plain).digest('hex');
  }

  matches(plain: string, storedHash: string): boolean {
    const a = Buffer.from(this.hash(plain), 'hex');
    const b = Buffer.from(storedHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.sealKey, iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return ['v1', iv.toString('base64url'), tag.toString('base64url'), body.toString('base64url')].join('.');
  }

  open(sealed: string): string {
    const [version, iv, tag, body] = sealed.split('.');
    if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unknown sealed secret format');
    const decipher = createDecipheriv('aes-256-gcm', this.sealKey, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  }
}
