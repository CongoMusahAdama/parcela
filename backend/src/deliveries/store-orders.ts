import { matchCity } from './delivery-cities';

/**
 * Shopify and WooCommerce send every new order to the store's private Parcela link
 * (an order webhook). We keep only orders where the customer chose a delivery option
 * with "Parcela" in its name, and turn them into a delivery.
 */

/** Same areas as the website (src/components/home/PricingSection.tsx). */
const AREAS = [
  'Market Circle',
  'Takoradi Harbour',
  'Beach Road',
  'Airport Ridge',
  'Tanokrom',
  'Kwesimintsim',
  'Anaji',
  'Effiakuma',
  'Effia',
  'Apremdo',
  'Fijai',
  'Mpintsin',
  'Ketan',
  'Essikado',
  'Kojokrom',
  'Sekondi',
];

type Json = Record<string, unknown>;

export type StoreOrder = {
  platform: 'shopify' | 'woocommerce';
  choseParcela: boolean;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  dropoffArea: string;
  dropoffAddress: string;
  item: string;
  notes?: string;
};

const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const join = (...parts: unknown[]) => parts.map(str).filter(Boolean).join(', ');
const fullName = (a: Json) => join(a.first_name, a.last_name).replace(', ', ' ') || str(a.name);

/** Another city we serve (the last text is the city), else the first known area mentioned, else what they typed. */
export function matchArea(...texts: string[]) {
  const city = matchCity(texts[texts.length - 1] ?? '');
  if (city) return city;
  const haystack = texts.join(' ').toLowerCase();
  const found = AREAS.find((area) => haystack.includes(area.toLowerCase()));
  return found ?? (texts.find((t) => t.trim().length >= 2)?.trim() || 'Sekondi-Takoradi');
}

function items(lines: Json[], nameKey: 'title' | 'name') {
  const list = lines
    .map((line) => {
      const name = str(line[nameKey]) || str(line.name) || str(line.title);
      const qty = Number(line.quantity) || 1;
      return name ? (qty > 1 ? `${qty} × ${name}` : name) : '';
    })
    .filter(Boolean);
  const text = list.join(', ') || 'Online order';
  return text.length > 150 ? `${text.slice(0, 147)}...` : text;
}

/** null when the body is not an order (e.g. WooCommerce's "webhook_id" ping). */
export function parseStoreOrder(body: unknown, headers: Record<string, string | undefined>): StoreOrder | null {
  const order = obj(body);
  const isShopify =
    Boolean(headers['x-shopify-topic']) || str(order.admin_graphql_api_id).startsWith('gid://shopify/Order');
  const isWoo = Boolean(headers['x-wc-webhook-topic']) || ('shipping_lines' in order && 'billing' in order);

  if (isShopify) {
    const ship = obj(order.shipping_address);
    const bill = obj(order.billing_address);
    const customer = obj(order.customer);
    const lines = arr(order.shipping_lines);
    return {
      platform: 'shopify',
      choseParcela: lines.some((l) => /parcela/i.test(`${str(l.title)} ${str(l.code)}`)),
      orderNumber: str(order.name).replace(/^#/, '') || str(order.order_number),
      customerName: fullName(ship) || fullName(customer) || 'Customer',
      customerPhone: str(ship.phone) || str(order.phone) || str(customer.phone) || str(bill.phone),
      dropoffArea: matchArea(str(ship.address2), str(ship.address1), str(ship.city)),
      dropoffAddress: join(ship.address1, ship.address2, ship.city) || 'Not given',
      item: items(arr(order.line_items), 'title'),
      notes: str(order.note) || undefined,
    };
  }

  if (isWoo) {
    const ship = obj(order.shipping);
    const bill = obj(order.billing);
    const lines = arr(order.shipping_lines);
    return {
      platform: 'woocommerce',
      choseParcela: lines.some((l) => /parcela/i.test(`${str(l.method_title)} ${str(l.method_id)}`)),
      orderNumber: str(order.number) || str(order.id),
      customerName: fullName(ship) || fullName(bill) || 'Customer',
      customerPhone: str(ship.phone) || str(bill.phone),
      dropoffArea: matchArea(str(ship.address_2), str(ship.address_1), str(ship.city)),
      dropoffAddress: join(ship.address_1, ship.address_2, ship.city) || join(bill.address_1, bill.city) || 'Not given',
      item: items(arr(order.line_items), 'name'),
      notes: str(order.customer_note) || undefined,
    };
  }

  return null;
}
