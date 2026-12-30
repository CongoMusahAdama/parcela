/**
 * The developer guide for a business being onboarded, written for the person who
 * connects their website or store to Parcela. What it says depends on the
 * business's setup type. It never contains the order key: Parcela sends that
 * separately, so the guide can be passed around safely.
 */
import type { DeliveryBusinessRow } from "@/lib/platform-api";
import { SETUP_LABEL } from "@/lib/business-setup";
import { areaName, DEFAULT_LOCATIONS, type ParcelaLocation } from "@/lib/locations";

export const PARCELA_SUPPORT_PHONE = "053 635 3665";

/** For "business collects all": what the shop does once the parcel is ready. */
function packingSection(b: DeliveryBusinessRow): Line[] {
  if (b.paymentMode !== "business-collects") return [];
  return [
    "## When the order is packed",
    "",
    "When an order comes in, Parcela texts you the pickup code and a link. **Pack the parcel first, then tap the link and press Packed, call rider.** Riders are only alerted after that, so no one comes before it is ready.",
    "",
    `You take the customer's payment for the goods and the delivery. Send Parcela the delivery fee by MoMo. The rider collects no money from the customer.`,
    "",
  ];
}

export type DeveloperGuide = {
  /** Does this setup type need a developer at all? */
  forDeveloper: boolean;
  title: string;
  /** The guide as Markdown, for copying or saving as a .md file. */
  markdown: string;
  fileName: string;
  /** The PDF cover, when the guide isn't for one business. */
  cover?: { name: string; subtitle: string };
};

type Line = string | null;

const pickupPlaces = (b: DeliveryBusinessRow) =>
  (b.pickupPoints?.length ? b.pickupPoints : [{ area: b.area, address: b.address ?? "" }]).map((p) => p.area).filter(Boolean);

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "business";

function header(b: DeliveryBusinessRow, title: string, when: Date) {
  return [
    `# ${title}`,
    "",
    `**Business:** ${b.name}  `,
    `**Setup type:** ${SETUP_LABEL[b.setupType]}  `,
    `**Pickup place${pickupPlaces(b).length > 1 ? "s" : ""}:** ${pickupPlaces(b).join(", ") || "Not set yet"}  `,
    `**Prepared:** ${when.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`,
    "",
  ];
}

function footer() {
  return [
    "## Help",
    "",
    `Call or WhatsApp Parcela on **${PARCELA_SUPPORT_PHONE}**, or visit useparcela.com.`,
    "",
  ];
}

const startUpper = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;

/** The rule every website must follow: a customer's payment never sends a rider. The business does. */
function sendRule(b: DeliveryBusinessRow): Line[] {
  return [
    "## The most important rule",
    "",
    `**A customer paying does not send the order to Parcela or its riders. ${startUpper(b.name)} does, after packing it.**`,
    "",
    "| When | What happens | Who can see the order |",
    "| --- | --- | --- |",
    `| 1. The customer orders and pays | Your website books it (step 3) and shows it in the shop's own dashboard | Only ${b.name} |`,
    `| 2. The order is packed | ${startUpper(b.name)} presses **Send to Parcela** in its dashboard (step 4) | Parcela's team |`,
    "| 3. The parcel is ready to collect | Parcela alerts riders and one accepts | The rider |",
    "",
    "Booking in step 3 only makes the tracking number, the price and the payment page. Parcela keeps the order aside until step 4. So never call step 4 from the checkout, from `notifyUrl`, or by a timer. **Only a person at the shop presses it.**",
    "",
  ];
}

/** "Send to Parcela": the button in the shop's own dashboard. */
function packedStep(b: DeliveryBusinessRow, api: string, general: boolean): Line[] {
  const collectsAll = b.paymentMode === "business-collects";
  const atPickup = general || (b.riderCall ?? "at-pickup") === "at-pickup";
  return [
    "## Step 4: The business sends the order to Parcela",
    "",
    `Put a **Send to Parcela** button on each order in ${b.name === "the business" ? "the business's" : `${b.name}'s`} own dashboard. They pack the order first, then press it. Your server then sends:`,
    "",
    "```http",
    `POST ${api}/PD-7K3QX2/packed`,
    "X-Parcela-Key: <order key>",
    "```",
    "",
    "Reply:",
    "",
    "```json",
    '{ "reference": "PD-7K3QX2", "status": "new", "packedAt": "2026-12-23T10:15:00.000Z", "alreadyPacked": false }',
    "```",
    "",
    "What the dashboard should show for each Parcela order:",
    "",
    "| The order is | Show |",
    "| --- | --- |",
    general
      ? "| **One payment**, paying online, and `paid` is not `true` yet | **Waiting for payment**. No button |"
      : b.paymentMode === "one-payment"
        ? "| Paying online, and `paid` is not `true` yet | **Waiting for payment**. No button |"
        : null,
    "| Ready to pack | **Send to Parcela** button |",
    "| Sent (`packedAt` has a time) | **Sent to Parcela**, the time and the tracking link. No button |",
    "",
    "- Parcela's team gets the order only when you send this. Before that, they are not alerted.",
    atPickup
      ? "- Where Parcela has a pickup point (Accra and Sekondi-Takoradi), the business then brings the parcel there. Riders are alerted when it arrives. In other cities, riders are alerted as soon as you send this."
      : "- Riders are alerted as soon as you send this, and collect from the business.",
    "- Only signed-in shop staff may press the button, and it must call your server. The order key never goes to the browser.",
    '- Sending it twice is safe: the second time returns `"alreadyPacked": true`.',
    "- No dashboard, or it is down? The shop can also tap the link in the SMS Parcela sends with each order. It does the same thing.",
    collectsAll ? null : "- If the customer chose to pay online and there is no `payUrl` (no set price for that place), Parcela's team sees the order early, only to set the price. Riders still wait for the button.",
    "",
  ];
}

/** What happens to a "one payment" customer's money. Keep the fee in step with PAYSTACK_FEE_PERCENT in the backend. */
const ONE_PAYMENT_MONEY: string[] = [
  "Example: goods of GHS 200 and delivery of GHS 30, paid online.",
  "",
  "| Part | Amount |",
  "| --- | --- |",
  "| The customer pays once | GHS 230.00 |",
  "| Delivery fee, to Parcela | GHS 30.00 |",
  "| Paystack's fee, 1.95% of GHS 230, paid by the business | GHS 4.49 |",
  "| Sent to the business | GHS 195.51 |",
  "",
  "The split is automatic: you build nothing for it. The business gives Parcela its MoMo or bank details once and doesn't need its own Paystack account. Its money usually arrives on the next working day.",
];

/** Following an order after it is sent. */
function statusStep(base: string): Line[] {
  return [
    "## Follow an order",
    "",
    "The easiest way is to give the customer the `trackUrl` link. To show the status on your own site, or check if the order is paid, read it here. No key is needed, and it has no phone numbers or addresses:",
    "",
    "```http",
    `GET ${base}/api/deliveries/track/PD-7K3QX2`,
    "```",
    "",
    "Reply (the main fields):",
    "",
    "```json",
    '{ "reference": "PD-7K3QX2", "status": "new", "sentToParcela": false, "paid": true, "price": 210, "goodsAmount": 180 }',
    "```",
    "",
    "- `paid`: `true` once Parcela has the customer's money.",
    "- `price`: the total the customer pays Parcela. `goodsAmount`: the goods part of it, or `null`.",
    "",
    "| `status` | Meaning |",
    "| --- | --- |",
    "| `new` | Ordered. If `sentToParcela` is `false`, the shop has not packed and sent it yet |",
    "| `confirmed` | Parcela has confirmed it |",
    "| `picked_up` | The rider has the parcel |",
    "| `delivered` | The customer has it |",
    "| `cancelled` | The delivery was cancelled |",
    "",
    "Check when someone opens the order, or every few minutes, not every second: the limit is 30 checks a minute. To change or cancel an order, call Parcela.",
    "",
  ];
}

/** With `general`, the guide fits any business: every option is explained instead of only this one's. */
function websiteGuide(b: DeliveryBusinessRow, base: string, when: Date, general = false): Line[] {
  const api = `${base}/api/deliveries/incoming`;
  const onePayment = b.paymentMode === "one-payment";
  const collectsAll = b.paymentMode === "business-collects";
  const firstPickup = pickupPlaces(b)[0] ?? "Market Circle";
  const several = general || pickupPlaces(b).length > 1;
  return [
    ...(general ? [] : header(b, `Parcela delivery: developer guide for ${b.name}`, when)),
    "## What you are building",
    "",
    `Add **Parcela delivery** as a delivery option on ${b.name}'s checkout. When a customer picks it:`,
    "",
    "1. The checkout shows the areas Parcela delivers to and the delivery price.",
    "2. When the order is placed, the website's **server** books it with Parcela. It stays with the business for now.",
    "3. Parcela replies with a tracking number (PD-XXXXXX) and a tracking link. Show these to the customer.",
    collectsAll
      ? null
      : onePayment
        ? "4. If the customer pays online, your website sends them to the payment page in the reply (`payUrl`). They pay once, for the goods and the delivery."
        : general
          ? "4. If the customer pays Parcela online, your website sends them to the payment page in the reply (`payUrl`). For **one payment** businesses, that page takes the goods and the delivery together."
          : "4. If the customer pays the delivery fee online, your website sends them to the payment page in the reply (`payUrl`).",
    `${collectsAll ? 4 : 5}. ${startUpper(b.name)} packs the order and presses **Send to Parcela** in its own dashboard. Only now do Parcela's team, and then riders, get the order.`,
    "",
    `When the customer orders, Parcela texts them the tracking link and texts ${b.name} a pickup code.`,
    "",
    ...sendRule(b),
    "## Before you start",
    "",
    `- **Order key.** Parcela sends it to you separately. It starts with \`pk_\`${b.orderKeyHint ? ` and ends with \`${b.orderKeyHint}\`` : ""}.`,
    "- Keep the key on the **server only**: put it in an environment variable such as `PARCELA_ORDER_KEY`. Never put it in browser JavaScript, a mobile app, or a public repository. Anyone with the key can send orders as this business.",
    collectsAll
      ? null
      : "- **You don't need a Paystack key for Parcela.** Parcela makes the payment page itself. The order key is the only secret you get from us. We never send Paystack keys, so never accept or use one that claims to be Parcela's.",
    "- Every request sends the key in the `X-Parcela-Key` header.",
    "- Requests and replies are JSON. Prices are in Ghana cedis (GHS).",
    `- Base address: \`${api}\``,
    "",
    "If the key leaks, tell Parcela. We make a new one and the old one stops working at once.",
    "",
    "## Step 1: Get the areas for the checkout",
    "",
    "```http",
    `GET ${api}/areas`,
    "X-Parcela-Key: <order key>",
    "```",
    "",
    "Reply:",
    "",
    "```json",
    `{ "pickupPlaces": ${JSON.stringify(pickupPlaces(b).length ? pickupPlaces(b) : [firstPickup])}, "areas": ["Anaji", "Effia", "Fijai", "..."] }`,
    "```",
    "",
    "- `areas`: places with a set delivery price. Use them for the customer's \"Delivery area\" list. Load them when the page loads, or once a day, not on every keystroke.",
    "- You may let the customer type another place. Parcela still delivers there and confirms the price by SMS.",
    several
      ? general
        ? "- `pickupPlaces`: where the business ships from. If there is more than one, send the right one as `pickupArea` in steps 2 and 3."
        : "- `pickupPlaces`: this business ships from more than one place. Send the right one as `pickupArea` in steps 2 and 3."
      : "- `pickupPlaces`: where the rider collects the parcel. You don't need to send it: Parcela uses it for you.",
    "",
    "## Step 2: Show the delivery price",
    "",
    "```http",
    `GET ${api}/quote?dropoffArea=Anaji&size=small`,
    "X-Parcela-Key: <order key>",
    "```",
    "",
    "Reply:",
    "",
    "```json",
    `{ "pickupArea": "${firstPickup}", "dropoffArea": "Anaji", "size": "small", "price": 25, "currency": "GHS" }`,
    "```",
    "",
    "- `size`: `small` (fits in a bag), `medium` (a box) or `large` (a big box). Leave it out for small.",
    several ? "- `pickupArea` (optional): which of their pickup places. Leave it out for the main one." : null,
    "- `price` is the most the delivery will cost. It can be a little higher in busy hours, so ask again at checkout instead of saving it.",
    "- `price` is `null` when that place has no set price, for example another city. Show \"Delivery price confirmed by SMS\" instead of a number.",
    "- Call this from your server (it needs the key), then pass the price to the page.",
    "",
    "## Step 3: Book the order",
    "",
    "This makes the tracking number and the payment page. It does **not** send the order to Parcela's team or riders: step 4 does.",
    "",
    onePayment
      ? "Book it as soon as the customer places the order, **before** any payment. Parcela takes the payment in the next step."
      : general
        ? "Book it as soon as the customer places the order. If the website takes its own payment for the goods, do that first. For **one payment**, don't take any payment: Parcela does it in the next step."
        : "Book it once the customer has placed the order (and paid, if the website takes payment).",
    "",
    "```http",
    `POST ${api}`,
    "Content-Type: application/json",
    "X-Parcela-Key: <order key>",
    "```",
    "",
    "| Field | Required | What to send |",
    "| --- | --- | --- |",
    "| `customerName` | Yes | 2 to 120 characters |",
    "| `customerPhone` | Yes | Ghana number, digits, spaces or +, e.g. `024 412 7781` |",
    "| `dropoffArea` | Yes | The area from step 1, e.g. `Anaji` |",
    "| `dropoffAddress` | Yes | House, street and landmark, 2 to 240 characters. Add a GPS address if you have it |",
    "| `item` | Yes | What is in the parcel, e.g. `2 dresses`, 2 to 160 characters |",
    "| `size` | No | `small`, `medium` or `large`. Default `small` |",
    "| `orderNumber` | Recommended | Your own order number, up to 60 characters. If the same number is sent again, Parcela returns the first delivery instead of booking a second one |",
    "| `notes` | No | For the rider, e.g. `Call before you arrive`, up to 480 characters |",
    collectsAll ? null : "| `payChoice` | No | `online`: the customer pays Parcela on Paystack right after ordering (see `payUrl` below). `on-delivery`: the customer pays the rider |",
    collectsAll ? null : "| `returnUrl` | No | Your order page. The customer comes back here after paying. A public `https://` address. Without it they land on Parcela's tracking page |",
    collectsAll ? null : "| `notifyUrl` | Recommended for online payment | An address on your server that Parcela calls when the order is paid. A public `https://` address |",
    several ? "| `pickupArea` | No | Which of their pickup places. Default: the main one |" : null,
    general
      ? "| `goodsAmount` | Only for **one payment** | The price of the goods in GHS, e.g. `180`. See Payment below |"
      : null,
    onePayment
      ? "| `goodsAmount` | Yes, for this business | The price of the goods in GHS, e.g. `180`. Parcela collects goods and delivery together and pays the business |"
      : null,
    "",
    "Send only these fields. Any other field is refused.",
    "",
    "Example:",
    "",
    "```json",
    "{",
    '  "orderNumber": "1042",',
    '  "customerName": "Esi Mensah",',
    '  "customerPhone": "055 903 1124",',
    '  "dropoffArea": "Anaji",',
    '  "dropoffAddress": "Anaji Estates, blue gate near the church",',
    '  "item": "2 dresses",',
    '  "size": "small",',
    collectsAll
      ? '  "notes": "Call before you arrive"'
      : `  "notes": "Call before you arrive",${onePayment ? '\n  "goodsAmount": 180,' : ""}`,
    ...(collectsAll
      ? []
      : onePayment || general
        ? [
            '  "payChoice": "online",',
            '  "returnUrl": "https://yourshop.com/orders/1042",',
            '  "notifyUrl": "https://yourshop.com/api/parcela-paid"',
          ]
        : ['  "payChoice": "on-delivery"']),
    "}",
    "```",
    "",
    "Reply (`201 Created`):",
    "",
    "```json",
    `{ "reference": "PD-7K3QX2", "trackUrl": "${base.replace(/\/$/, "")}/d/PD-7K3QX2", "status": "new", "payUrl": ${collectsAll ? "null" : '"https://checkout.paystack.com/..."'} }`,
    "```",
    "",
    "Save `reference` with the order. Show the customer the tracking number and the `trackUrl` link on the order confirmation page and in your confirmation email.",
    "",
    ...(collectsAll
      ? []
      : [
          "### Paying online: `payUrl`",
          "",
          `When you send \`payChoice\` as \`online\`, the reply has \`payUrl\`: Parcela's own Paystack page for this order. Send the customer there straight away. They pay by MoMo or card.${onePayment ? " The page asks for the goods and the delivery together." : general ? " For **one payment** businesses it asks for the goods and the delivery together. Otherwise it asks for the delivery fee only." : ""}`,
          "",
          onePayment ? null : "- If your website takes its own payment for the goods, do that first. Then book the order with Parcela and open `payUrl` as the last step.",
          onePayment || general ? "- **One payment:** show the customer the total before they order: the goods plus the `price` from step 2. That is what the payment page asks for." : null,
          "- Open it in the same tab, and only if it starts with `https://checkout.paystack.com/`. Paystack does not open inside a frame.",
          "- After paying, the customer goes to your `returnUrl`, or to Parcela's tracking page if you didn't send one. **Coming back is not proof of payment**: check as shown below. If they close the page before paying, they can still pay from the `trackUrl` link.",
          "- `payUrl` can be `null`: the place has no set price, or online payment is not available at that moment. The order is still booked. Tell the customer \"Parcela will text you a link to pay\".",
          "- Sending the same `orderNumber` again returns the same `payUrl` until it is paid.",
          "",
          "### Know when it is paid",
          "",
          "When the customer has paid, Parcela sends this to your `notifyUrl`:",
          "",
          "```json",
          '{ "event": "payment.received", "reference": "PD-7K3QX2", "orderNumber": "1042" }',
          "```",
          "",
          "1. Answer `200` within 8 seconds. If you don't, Parcela tries once more a few seconds later, and then stops.",
          "2. **Don't trust the message by itself**: anyone could send one. Use it as a signal to check. Take the `reference` you saved for that order and read `paid` from **Follow an order** below.",
          "3. Mark the order paid only when `paid` is `true`. The message can arrive twice, so make that safe.",
          "4. Check `paid` on your `returnUrl` page too, and every few minutes for orders still unpaid. Then a lost message does no harm.",
          "",
          onePayment || general
            ? "**One payment:** don't pack or ship an online order until `paid` is `true`. Parcela also texts the business when the money is in, and refuses **Send to Parcela** (step 4) before that."
            : null,
          "",
        ]),
    "## Payment",
    "",
    ...(general
      ? [
          "Each business chooses one of these with Parcela. Ask which one applies before you build.",
          "",
          "| Option | Who the customer pays | What to send |",
          "| --- | --- | --- |",
          "| **Delivery fee only** | The website for the goods, Parcela for the delivery | `payChoice`: `online` (open `payUrl`, Parcela's Paystack page) or `on-delivery`. No `goodsAmount` |",
          "| **One payment** | Parcela, once, for goods and delivery | Always send `goodsAmount`. Don't also charge for the goods on the website |",
          "| **Business collects all** | The website, for goods and delivery. The business sends Parcela the delivery fee | Neither `payChoice` nor `goodsAmount` |",
          "",
          "### One payment: where the money goes",
          "",
          ...ONE_PAYMENT_MONEY,
        ]
      : [
    collectsAll
      ? `${b.name} uses **business collects all**: the website takes the customer's payment for the goods **and** the delivery fee. ${b.name} then sends Parcela the delivery fee by MoMo. Parcela never asks the customer for money and the rider collects nothing, so don't send \`payChoice\` or \`goodsAmount\`.`
      : onePayment
        ? `${b.name} uses **one payment**: the customer pays Parcela once for the goods and the delivery. Always send \`goodsAmount\`. Don't also charge the customer for the goods on the website, or they will pay twice.`
        : `${b.name} uses **delivery fee only**: the website takes payment for the goods as usual. Parcela collects only the delivery fee, either online (\`payChoice: "online"\`, on Parcela's Paystack page from \`payUrl\`) or from the customer at the door (\`"on-delivery"\`). Don't send \`goodsAmount\`.`,
    ...(onePayment ? ["", ...ONE_PAYMENT_MONEY] : []),
        ]),
    "",
    ...packedStep(b, api, general),
    ...statusStep(base.replace(/\/$/, "")),
    "## Code examples",
    "",
    "### Node.js (server)",
    "",
    "```js",
    `const PARCELA = "${api}";`,
    "const headers = { \"Content-Type\": \"application/json\", \"X-Parcela-Key\": process.env.PARCELA_ORDER_KEY };",
    "",
    "export async function parcelaPrice(area, size = \"small\") {",
    "  const q = new URLSearchParams({ dropoffArea: area, size });",
    "  const res = await fetch(`${PARCELA}/quote?${q}`, { headers });",
    "  if (!res.ok) throw new Error((await res.json()).message);",
    "  return (await res.json()).price; // number, or null: confirmed by SMS",
    "}",
    "",
    "// Step 3, at checkout: books the order. Riders are not called.",
    "export async function bookWithParcela(order) {",
    "  const res = await fetch(PARCELA, {",
    "    method: \"POST\",",
    "    headers,",
    "    body: JSON.stringify({",
    "      orderNumber: String(order.number),",
    "      customerName: order.customer.name,",
    "      customerPhone: order.customer.phone,",
    "      dropoffArea: order.delivery.area,",
    "      dropoffAddress: order.delivery.address,",
    "      item: order.summary,",
    "      notes: order.deliveryNote || undefined,",
    onePayment ? "      goodsAmount: order.goodsTotal," : general ? "      // goodsAmount: order.goodsTotal, // one payment only" : null,
    collectsAll ? null : "      payChoice: order.payOnline ? \"online\" : \"on-delivery\",",
    collectsAll ? null : "      returnUrl: `https://yourshop.com/orders/${order.number}`,",
    collectsAll ? null : "      notifyUrl: \"https://yourshop.com/api/parcela-paid\",",
    "    }),",
    "  });",
    "  const data = await res.json();",
    "  if (!res.ok) throw new Error(Array.isArray(data.message) ? data.message.join(\", \") : data.message);",
    collectsAll ? "  return data; // { reference, trackUrl, status }" : "  return data; // { reference, trackUrl, status, payUrl }",
    "}",
    "",
    "// Step 4: ONLY from the Send to Parcela button in the shop's dashboard, after packing.",
    "// Check that a signed-in member of the shop's staff pressed it.",
    "export async function sendToParcela(reference) {",
    "  const res = await fetch(`${PARCELA}/${encodeURIComponent(reference)}/packed`, { method: \"POST\", headers });",
    "  const data = await res.json();",
    "  if (!res.ok) throw new Error(data.message); // show it to the shop, e.g. not paid yet",
    "  return data.packedAt; // save it: the order is now with Parcela",
    "}",
    ...(collectsAll
      ? []
      : [
          "",
          "// After booking the order: where the customer goes next.",
          "export function nextPage(order, parcel) {",
          "  const pay = parcel.payUrl?.startsWith(\"https://checkout.paystack.com/\") ? parcel.payUrl : null;",
          "  return pay ?? `/orders/${order.number}`; // no payUrl: show the order page with the tracking link",
          "}",
          "",
          "// Is it paid? Ask Parcela, with the reference you saved. Use it for notifyUrl and returnUrl.",
          "export async function isPaid(reference) {",
          `  const res = await fetch(\`${base.replace(/\/$/, "")}/api/deliveries/track/\${encodeURIComponent(reference)}\`);`,
          "  return res.ok && (await res.json()).paid === true;",
          "}",
        ]),
    "```",
    "",
    "### PHP (server)",
    "",
    "Step 3, at checkout:",
    "",
    "```php",
    "$ch = curl_init('" + api + "');",
    "curl_setopt_array($ch, [",
    "  CURLOPT_POST => true,",
    "  CURLOPT_RETURNTRANSFER => true,",
    "  CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Parcela-Key: ' . getenv('PARCELA_ORDER_KEY')],",
    "  CURLOPT_POSTFIELDS => json_encode([",
    "    'orderNumber' => (string) $order['number'],",
    "    'customerName' => $order['name'],",
    "    'customerPhone' => $order['phone'],",
    "    'dropoffArea' => $order['area'],",
    "    'dropoffAddress' => $order['address'],",
    "    'item' => $order['summary'],",
    onePayment ? "    'goodsAmount' => $order['goods_total']," : general ? "    // 'goodsAmount' => $order['goods_total'], // one payment only" : null,
    collectsAll ? null : "    'payChoice' => $order['pay_online'] ? 'online' : 'on-delivery',",
    collectsAll ? null : "    'returnUrl' => 'https://yourshop.com/orders/' . $order['number'],",
    collectsAll ? null : "    'notifyUrl' => 'https://yourshop.com/parcela-paid.php',",
    "  ]),",
    "]);",
    "$data = json_decode(curl_exec($ch), true);",
    "$status = curl_getinfo($ch, CURLINFO_HTTP_CODE); // 201 for a new order, also 201 for a repeat",
    ...(collectsAll
      ? []
      : [
          "",
          "// Save $data['reference'] with the order first, then send the customer to pay.",
          "$payUrl = $data['payUrl'] ?? '';",
          "if ($status === 201 && strpos($payUrl, 'https://checkout.paystack.com/') === 0) {",
          "  header('Location: ' . $payUrl);",
          "  exit;",
          "}",
        ]),
    "```",
    "",
    "Step 4, only from the **Send to Parcela** button in the shop's dashboard:",
    "",
    "```php",
    "// First check that a signed-in member of the shop's staff pressed it.",
    `$ch = curl_init('${api}/' . rawurlencode($order['parcela_reference']) . '/packed');`,
    "curl_setopt_array($ch, [",
    "  CURLOPT_POST => true,",
    "  CURLOPT_POSTFIELDS => '',",
    "  CURLOPT_RETURNTRANSFER => true,",
    "  CURLOPT_HTTPHEADER => ['X-Parcela-Key: ' . getenv('PARCELA_ORDER_KEY')],",
    "]);",
    "$data = json_decode(curl_exec($ch), true);",
    "$sent = curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200; // if not, show $data['message'] to the shop",
    "```",
    "",
    "### Try it from a terminal",
    "",
    "```bash",
    `curl -X POST "${api}" \\`,
    "  -H \"Content-Type: application/json\" \\",
    "  -H \"X-Parcela-Key: $PARCELA_ORDER_KEY\" \\",
    `  -d '{"orderNumber":"TEST-1","customerName":"Test Customer","customerPhone":"<your own phone>","dropoffArea":"Anaji","dropoffAddress":"TEST ORDER, please cancel","item":"Test parcel"${onePayment ? ',"goodsAmount":1' : ""}}'`,
    "```",
    "",
    "## Errors",
    "",
    "Errors are JSON with a `message` (a sentence, or a list of sentences for wrong fields).",
    "",
    "| Status | Meaning | What to do |",
    "| --- | --- | --- |",
    collectsAll ? "| `400` | A field is missing or wrong | Show the message, fix the field |" : "| `400` | A field is missing or wrong. For **Send to Parcela**: the customer has not paid yet | Show the message, fix the field |",
    "| `401` | No key, or the key is wrong or was replaced | Check `PARCELA_ORDER_KEY`. Ask Parcela for a new key |",
    "| `403` | Deliveries for this business are paused | Call Parcela |",
    "| `429` | Too many requests (over 60 orders a minute) | Wait a few seconds and try again |",
    "| `5xx` or no answer | Parcela is unreachable | Keep the order and try again in a minute. Don't lose it |",
    "",
    "Don't block the customer's checkout if Parcela can't be reached: save the order, confirm it to the customer, and retry in the background. Always send `orderNumber`: then retrying is safe. A repeat returns the same `reference` with `\"duplicate\": true`.",
    "",
    "## Before going live",
    "",
    "- [ ] The key is only on the server, in an environment variable",
    "- [ ] The checkout lists the areas and shows the price (or \"confirmed by SMS\")",
    "- [ ] One test order sent, with your own phone number as the customer. Parcela does **not** get it when you order or pay",
    "- [ ] The shop's dashboard has a **Send to Parcela** button. Press it on the test order: now Parcela sees it, and cancels it",
    "- [ ] Nothing else calls step 4: not the checkout, not `notifyUrl`, not a timer",
    "- [ ] The confirmation page and email show the PD- number and tracking link",
    collectsAll ? null : "- [ ] Choosing to pay online opens `payUrl`, and the customer comes back to the shop after paying",
    collectsAll ? null : "- [ ] The order is marked paid only after `paid` is `true`, never just because the customer came back",
    onePayment || general ? "- [ ] One payment: the website doesn't charge for the goods itself, and shows the full total" : null,
    collectsAll ? null : "- [ ] One small real online payment made together with Parcela, and the right amounts received",
    "- [ ] Errors are shown or retried, never silently dropped",
    "- [ ] Tell Parcela you're ready. We go live together",
    "",
    ...(general ? [] : footer()),
  ];
}

function storeGuide(b: DeliveryBusinessRow, when: Date, general = false): Line[] {
  if (general) return storeSteps(b);
  return [
    ...header(b, `Parcela delivery: store setup guide for ${b.name}`, when),
    ...storeSteps(b),
    ...packingSection(b),
    "## Before going live",
    "",
    "- [ ] The delivery option's name contains **Parcela**",
    "- [ ] The webhook is on, for new orders only, with the private link",
    "- [ ] Checkout asks for a phone number",
    "- [ ] One test order placed with Parcela delivery. After you tap the link in the SMS, Parcela sees it and cancels it",
    "",
    ...footer(),
  ];
}

function storeSteps(b: DeliveryBusinessRow): Line[] {
  return [
    "## How it works",
    "",
    "1. Add a delivery option called **Parcela delivery** to the store's checkout.",
    "2. Point the store's \"order created\" webhook at the store's **private Parcela link**.",
    "3. The store sends every new order to Parcela. Parcela keeps only the orders where the customer chose a delivery option with **Parcela** in its name and ignores the rest.",
    "4. **The order stays with the shop.** Parcela texts the shop a link. The shop packs the order, taps the link and presses the button. Only then do Parcela's team and riders get it.",
    "",
    "No code is needed.",
    "",
    "## Before you start",
    "",
    `- **Private link.** Parcela sends it to you separately. It looks like \`…/api/deliveries/store/pk_…${b.orderKeyHint ?? ""}\`.`,
    "- Treat it like a password: anyone with it can send orders for this store. Don't post it publicly. If it leaks, Parcela makes a new one and the old one stops working.",
    "",
    "## Shopify",
    "",
    "1. **Settings → Shipping and delivery.** Add a rate named **Parcela delivery** for the areas Parcela covers. Set the price from Parcela's price list.",
    "2. **Settings → Notifications → Webhooks → Create webhook.** Event: **Order creation**. Format: **JSON**.",
    "3. Paste the private link as the URL and save.",
    "4. Make sure checkout asks for the customer's **phone number** (Settings → Checkout → Customer contact). The rider needs it.",
    "",
    "## WooCommerce",
    "",
    "1. **WooCommerce → Settings → Shipping.** Add a shipping method titled **Parcela delivery** to the zones Parcela covers.",
    "2. **WooCommerce → Settings → Advanced → Webhooks → Add webhook.** Status: **Active**. Topic: **Order created**.",
    "3. Paste the private link as the **Delivery URL** and save. WooCommerce sends a ping when you save: Parcela answers OK.",
    "4. Keep the billing or shipping **phone** field required.",
    "",
    "## What Parcela reads from each order",
    "",
    "- Order number, customer name and phone (shipping, then billing).",
    "- Address: address lines and city. Put the **area** (e.g. Anaji) in address line 2 or the city field so it is matched.",
    "- The items, joined into one line.",
    "- Orders are matched by order number, so a webhook sent twice doesn't book twice.",
    "",
  ];
}

function noDeveloperGuide(b: DeliveryBusinessRow, base: string, when: Date): Line[] {
  const shop = b.bookingSlug ? `${base}/shop/${b.bookingSlug}` : null;
  const steps =
    b.setupType === "instagram"
      ? [
          `1. Put your "Deliver with Parcela" link in your Instagram bio${shop ? `: ${shop}` : "."}`,
          "2. When someone buys, send them the link in the chat.",
          "3. They fill in where it goes and see the price. The order comes to Parcela with your pickup details already in.",
        ]
      : b.setupType === "whatsapp"
        ? [
            `1. Save Parcela's number: ${PARCELA_SUPPORT_PHONE}.`,
            b.paymentMode === "business-collects"
              ? "2. For each order, send on WhatsApp: customer name and phone, area and address, and what the item is."
              : "2. For each order, send on WhatsApp: customer name and phone, area and address, what the item is, and whether it's paid or pay on delivery.",
            "3. Parcela enters it, texts the customer a tracking link and texts you the pickup code.",
          ]
        : [
            `1. Turn on SMS alerts for new orders in your store, to Parcela's number: ${PARCELA_SUPPORT_PHONE}.`,
            "2. Each alert reaches Parcela's team, who enter the order.",
            "3. Parcela texts the customer a tracking link and texts you the pickup code.",
          ];
  return [
    ...header(b, `Parcela delivery: how ${b.name} sends orders`, when),
    `**No developer is needed for ${SETUP_LABEL[b.setupType]}.**`,
    "",
    "## Steps",
    "",
    ...steps,
    "",
    ...packingSection(b),
    "Give the rider the pickup code when they collect the parcel.",
    "",
    "If you later get a website with a checkout, ask Parcela to switch you to **Website** and we'll send a developer guide.",
    "",
    ...footer(),
  ];
}

export function buildDeveloperGuide(b: DeliveryBusinessRow, base: string, when = new Date()): DeveloperGuide {
  const clean = base.replace(/\/$/, "");
  const forDeveloper = b.setupType === "your-website" || b.setupType === "shopify-woocommerce";
  const lines =
    b.setupType === "your-website"
      ? websiteGuide(b, clean, when)
      : b.setupType === "shopify-woocommerce"
        ? storeGuide(b, when)
        : noDeveloperGuide(b, clean, when);
  // Lines that don't apply to this business are null.
  const markdown = lines.filter((l): l is string => l !== null).join("\n");
  return {
    forDeveloper,
    title: lines[0]!.replace(/^# /, ""),
    markdown,
    fileName: `parcela-${forDeveloper ? "developer-guide" : "guide"}-${slug(b.name)}`,
  };
}

/** Stands in for the business in the general guide. */
const ANY_BUSINESS = { name: "the business", area: "Market Circle", pickupPoints: [{ area: "Market Circle" }], setupType: "your-website" } as DeliveryBusinessRow;

/**
 * One guide for any developer (BigM Technologies or anyone else) connecting any
 * business: the website API with every option, then Shopify and WooCommerce.
 */
export function buildGeneralGuide(base: string, locations: ParcelaLocation[] = DEFAULT_LOCATIONS, when = new Date()): DeveloperGuide {
  const clean = base.replace(/\/$/, "");
  // The store part follows the website part, so its headings say which it is.
  const store = storeGuide(ANY_BUSINESS, when, true).map((l) =>
    l === "## How it works" ? "## Shopify and WooCommerce: no code needed" : l === "## Before you start" ? "### The private link" : l === "No code is needed." ? null : (l?.replace(/^## (Shopify|WooCommerce|What Parcela reads)/, "### $1") ?? null),
  );
  const lines: Line[] = [
    "# Parcela delivery: developer guide",
    "",
    "**For:** Any developer connecting a business  ",
    "**Works with:** Custom websites and apps, Shopify, WooCommerce  ",
    `**Prepared:** ${when.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`,
    "",
    "## Which part do I need?",
    "",
    "| The business has | Use |",
    "| --- | --- |",
    "| A custom website or app with its own server | Steps 1 to 4 |",
    "| A Shopify or WooCommerce store | **Shopify and WooCommerce**, near the end. No code needed |",
    "| No website (WhatsApp, Instagram) | No developer needed. Ask Parcela for their booking link |",
    "",
    "Parcela must add the business first. Then we send you its order key or private link. Each business has its own: never share one between businesses.",
    "",
    ...websiteGuide(ANY_BUSINESS, clean, when, true),
    ...store,
    "## Parcela pickup points",
    "",
    "| City | Place | Address | Phone |",
    "| --- | --- | --- | --- |",
    ...locations.map((l) => `| ${l.city} | ${areaName(l)} | ${l.address || "Call for directions"} | ${l.phone || PARCELA_SUPPORT_PHONE} |`),
    "",
    ...footer(),
  ];
  return {
    forDeveloper: true,
    title: "Parcela delivery: developer guide",
    markdown: lines.filter((l): l is string => l !== null).join("\n"),
    fileName: "parcela-developer-guide",
    cover: { name: "Connect to Parcela delivery", subtitle: "For developers adding Parcela to a website, app or online store" },
  };
}

/* ---------- Markdown → HTML, just the parts the guide uses ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(s: string) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(https?:\/\/[^\s<)]+)/g, (url) => (url.includes("&lt;") ? url : `<a href="${url}">${url}</a>`));
}

export function guideToHtmlBody(md: string): string {
  const out: string[] = [];
  const lines = md.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.startsWith("```")) code.push(lines[i++]!);
      i++;
      out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith("|")) {
        const cells = lines[i]!.split("|").slice(1, -1).map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        `<table><thead><tr>${(head ?? []).map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
      continue;
    }
    const h = /^(#{1,3}) (.*)$/.exec(line);
    if (h) {
      out.push(`<h${h[1]!.length}>${inline(h[2]!)}</h${h[1]!.length}>`);
      i++;
      continue;
    }
    if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i]!) : lines[i]!.startsWith("- "))) {
        const text = lines[i]!.replace(/^(- |\d+\. )/, "");
        const box = /^\[( |x)\] /.exec(text);
        items.push(box ? `<li class="check"><span class="box"></span>${inline(text.slice(4))}</li>` : `<li>${inline(text)}</li>`);
        i++;
      }
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    if (line.trim() === "") {
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== "" && !/^(#|```|\||- |\d+\. )/.test(lines[i]!)) para.push(lines[i++]!.replace(/ {2}$/, ""));
    out.push(`<p>${para.map(inline).join("<br>")}</p>`);
  }
  return out.join("\n");
}

export const GUIDE_CSS = `
.dev-guide{font-family:Manrope,system-ui,-apple-system,"Segoe UI",sans-serif;color:#0E3B36;line-height:1.6;font-size:14px}
.dev-guide h1{font-size:24px;line-height:1.25;margin:0 0 12px;padding-bottom:12px;border-bottom:4px solid #8BE07A}
.dev-guide h2{font-size:17px;margin:28px 0 8px;padding-top:4px}
.dev-guide h3{font-size:14px;margin:18px 0 6px;color:#1A6B5E}
.dev-guide p,.dev-guide ul,.dev-guide ol{margin:0 0 10px}
.dev-guide ul,.dev-guide ol{padding-left:22px}
.dev-guide li{margin:3px 0}
.dev-guide li.check{list-style:none;margin-left:-22px;display:flex;gap:8px;align-items:flex-start}
.dev-guide .box{width:13px;height:13px;border:2px solid #0E3B36;border-radius:3px;flex-shrink:0;margin-top:4px}
.dev-guide code{font-family:"JetBrains Mono",ui-monospace,Consolas,monospace;font-size:12px;background:#EEF8EC;padding:1px 5px;border-radius:4px}
.dev-guide pre{background:#0E3B36;color:#E9F7E6;padding:12px 14px;border-radius:10px;overflow-x:auto;font-size:12px;line-height:1.55;margin:0 0 12px}
.dev-guide pre code{background:none;padding:0;color:inherit}
.dev-guide table{border-collapse:collapse;width:100%;margin:0 0 12px;font-size:12.5px}
.dev-guide th,.dev-guide td{border:1px solid #CFE5CA;padding:6px 8px;text-align:left;vertical-align:top}
.dev-guide th{background:#EEF8EC}
.dev-guide a{color:#1A6B5E}
@media print{.dev-guide pre{white-space:pre-wrap;break-inside:avoid}.dev-guide h2{break-after:avoid}.dev-guide table{break-inside:avoid}}
`;
