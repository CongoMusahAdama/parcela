import * as dns from 'dns';
import * as http from 'http';
import * as https from 'https';
import { BlockList, isIP, type LookupFunction } from 'net';

export type WebsiteCheck = {
  /** active: opens normally. warning: opens, but something looks wrong. down: does not open. */
  result: 'active' | 'warning' | 'down';
  message: string;
  url: string;
  title: string | null;
  platform: 'Shopify' | 'WooCommerce' | 'WordPress' | null;
};

const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 5;
const MAX_BODY = 200_000;

/** Addresses we never connect to: this server, private networks and cloud metadata. */
const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(net, bits, 'ipv4');
}
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
// Ranges inside 2000::/3 that can carry or stand for other addresses.
blocked.addSubnet('2001::', 23, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(ip: string) {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  return family === 6 && publicV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

/**
 * DNS lookup used for the connection itself, so the address we checked is the
 * one we connect to (a site cannot swap it in between).
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, found) => {
    if (err) return callback(err, '', 4);
    const list = found as unknown as dns.LookupAddress[];
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
      const refused: NodeJS.ErrnoException = new Error('Not a public website');
      refused.code = 'EBLOCKED';
      return callback(refused, '', 4);
    }
    if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

/** 'amasboutique.com' -> https URL, or null when it is not a public web address. */
export function websiteUrl(input: string): URL | null {
  const text = input.trim();
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d+/.test(text) ? text : `https://${text}`);
    const okHost = /^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/i.test(url.hostname) && !isIP(url.hostname);
    if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password || !okHost) return null;
    return url;
  } catch {
    return null;
  }
}

/** An https address on the public web, or null. */
export function secureUrl(input: string | undefined): string | null {
  const url = input?.trim() && /^https:\/\//i.test(input.trim()) ? websiteUrl(input) : null;
  return url ? url.href : null;
}

/** Sends JSON to a business's website. Same address checks as opening it; redirects are not followed. */
export function postJson(address: string, data: unknown): Promise<number> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const request = https.request(
      address,
      {
        method: 'POST',
        lookup: safeLookup,
        agent: false,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'User-Agent': 'Parcela/1.0' },
      },
      (res) => {
        clearTimeout(timer);
        resolve(res.statusCode ?? 0);
        request.destroy();
      },
    );
    const timer = setTimeout(() => request.destroy(new Error('Timed out')), TIMEOUT_MS);
    request.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    request.end(body);
  });
}

type Page = { status: number; location?: string; body: string };

function open(url: URL): Promise<Page> {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).get(
      url,
      {
        lookup: safeLookup,
        agent: false,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WebsiteCheck/1.0)', Accept: 'text/html,*/*;q=0.5', 'Accept-Encoding': 'identity' },
      },
      (res) => {
        let body = '';
        const done = () => {
          clearTimeout(timer);
          resolve({ status: res.statusCode ?? 0, location: res.headers.location, body });
          request.destroy();
        };
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          body += chunk;
          if (body.length > MAX_BODY) done();
        });
        res.on('end', done);
        res.on('error', done);
      },
    );
    const timer = setTimeout(() => {
      const slow: NodeJS.ErrnoException = new Error('Timed out');
      slow.code = 'ETIMEDOUT';
      request.destroy(slow);
    }, TIMEOUT_MS);
    request.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

const PARKED =
  /domain (is|may be) for sale|buy this domain|this domain is parked|parked (free|domain)|sedoparking|hugedomains|account (has been )?suspended|website (is )?expired|domain has expired/i;
const UNFINISHED =
  /default web ?page|welcome to nginx|apache2? (ubuntu |debian )?default page|index of \/|it works!|site (is )?under construction|launching soon|opening soon/i;

function titleOf(html: string) {
  const raw = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '';
  const text = raw
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&#x27;|&rsquo;|&#8217;/gi, "'")
    .replace(/&quot;/g, '"')
    .replace(/&(ndash|mdash|#8211|#8212);/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.slice(0, 120) : null;
}

/** Opens a business's website and says whether it is up and looks like a working site. */
export async function checkWebsite(input: string): Promise<WebsiteCheck> {
  const first = websiteUrl(input);
  const answer = (result: WebsiteCheck['result'], message: string, url: string, page?: Page): WebsiteCheck => ({
    result,
    message,
    url,
    title: page ? titleOf(page.body) : null,
    platform: !page
      ? null
      : /cdn\.shopify\.com|\/cdn\/shop\//i.test(page.body)
        ? 'Shopify'
        : /plugins\/woocommerce|class="[^"]*\bwoocommerce/i.test(page.body)
          ? 'WooCommerce'
          : /wp-content|wp-includes/i.test(page.body)
            ? 'WordPress'
            : null,
  });
  if (!first) return answer('down', 'That is not a website address. It should look like amasboutique.com.', input.trim());

  let url = first;
  let triedHttp = false;
  for (let hop = 0; hop <= MAX_REDIRECTS; ) {
    let page: Page;
    try {
      page = await open(url);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
        return answer('down', 'This address does not exist. Check the spelling.', url.href);
      }
      if (code === 'EBLOCKED') return answer('down', 'This address is not a public website.', url.href);
      if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO/i.test(code)) {
        return answer('warning', 'The site answers, but its security certificate has a problem. Browsers will warn visitors.', url.href);
      }
      // Some small sites only answer on plain http.
      if (!triedHttp && url.protocol === 'https:' && code === 'ECONNREFUSED') {
        triedHttp = true;
        url = new URL(url.href.replace(/^https:/, 'http:'));
        continue;
      }
      return answer('down', code === 'ETIMEDOUT' ? 'The site took too long to answer. It may be down.' : 'The site is not answering. It may be down.', url.href);
    }

    if (page.status >= 300 && page.status < 400 && page.location) {
      let next: URL | null = null;
      try {
        next = websiteUrl(new URL(page.location, url).href);
      } catch {
        /* handled below */
      }
      if (!next) return answer('warning', 'The site sends visitors to an address that does not work.', url.href);
      url = next;
      hop += 1;
      continue;
    }
    if (page.status === 404 || page.status === 410) return answer('down', 'The address exists, but this page was not found.', url.href, page);
    if ([401, 403, 429].includes(page.status)) {
      return answer('warning', 'The site is online but blocks automatic checks. Open it yourself to be sure.', url.href);
    }
    if (page.status >= 400) return answer('down', `The site is showing an error (${page.status}).`, url.href, page);
    const text = page.body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
    if (PARKED.test(text)) return answer('warning', 'This looks like a parked, expired or suspended website, not a working shop.', url.href, page);
    if (UNFINISHED.test(text)) return answer('warning', 'The site opens, but it looks unfinished.', url.href, page);
    if (/<input[^>]+type=["']?password/i.test(text) && /\/password\/?$/.test(url.pathname)) {
      return answer('warning', 'The store is online but locked with a password, so customers cannot shop yet.', url.href, page);
    }
    if (url.protocol === 'http:') return answer('warning', 'The site works but is not secure (no https).', url.href, page);
    return answer('active', 'The website is online and secure.', url.href, page);
  }
  return answer('warning', 'The site keeps redirecting and never opens.', url.href);
}
