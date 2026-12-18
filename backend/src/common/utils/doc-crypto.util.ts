import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Logger } from '@nestjs/common';

/**
 * Rider documents (Ghana Card, licence, guarantor papers, face photo) are stored
 * encrypted with AES-256-GCM. The key is RIDER_DOCS_KEY (any long random text);
 * without it nobody reading the database can see the photos.
 */
const PREFIX = 'enc:v1:';
const logger = new Logger('RiderDocs');
let warned = false;

function key(): Buffer | null {
  const raw = process.env.RIDER_DOCS_KEY?.trim();
  if (!raw) {
    if (!warned) {
      logger.warn('RIDER_DOCS_KEY is not set: rider documents are stored without encryption.');
      warned = true;
    }
    return null;
  }
  return createHash('sha256').update(raw).digest();
}

export function sealDocument(image: string): string {
  const k = key();
  if (!k) return image;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(image, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${body.toString('base64')}`;
}

export function openDocument(stored: string): string | null {
  if (!stored.startsWith(PREFIX)) return stored;
  const k = key();
  if (!k) return null;
  try {
    const [iv, tag, body] = stored.slice(PREFIX.length).split(':');
    const decipher = createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    logger.error('A rider document could not be decrypted (wrong RIDER_DOCS_KEY?).');
    return null;
  }
}
