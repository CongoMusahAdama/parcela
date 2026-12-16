import { waitUntil } from '@vercel/functions';

/**
 * Keeps a Vercel function awake until work started after the response is done.
 * Without this, SMS, push alerts and saves can be paused as soon as we reply.
 * On a normal server it changes nothing.
 */
export function keepAlive<T>(work: Promise<T>): Promise<T> {
  waitUntil(work.catch(() => undefined));
  return work;
}
