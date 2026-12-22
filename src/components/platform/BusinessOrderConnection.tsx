"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpenText,
  Check,
  Code2,
  Copy,
  ExternalLink,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  PencilLine,
  PlugZap,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  revealBusinessKeyApi,
  rotateBusinessKeyApi,
  sendBusinessTestOrderApi,
  type DeliveryBusinessRow,
} from "@/lib/platform-api";
import { formatPlatformWhenRelative } from "@/lib/platform-demo";
import { DeveloperGuideModal } from "@/components/platform/DeveloperGuideModal";
import { showPasswordPrompt, showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

/** A revealed key hides itself again after this long. */
const REVEAL_MS = 2 * 60_000;

const origin = () => (typeof window === "undefined" ? "https://www.useparcela.com" : window.location.origin);
const incomingUrl = () => `${origin()}/api/deliveries/incoming`;
const storeUrl = (key: string) => `${origin()}/api/deliveries/store/${key}`;
const maskedKey = (hint: string | null) => `pk_${"•".repeat(12)}${hint ?? ""}`;
export const shopUrl = (slug: string) => `${origin()}/shop/${slug}`;

function waLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("233") ? digits : digits.startsWith("0") ? `233${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

/** Code BigM puts on the website's server, run when a customer picks Parcela delivery. */
function websiteSnippet() {
  return `// Run on the website's SERVER when a customer checks out with Parcela delivery.
// Keep the key secret: put it in an environment variable, never in browser JavaScript.
await fetch("${incomingUrl()}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Parcela-Key": process.env.PARCELA_ORDER_KEY,
  },
  body: JSON.stringify({
    orderNumber: order.number,          // their own order number (optional)
    customerName: order.customer.name,
    customerPhone: order.customer.phone,
    pickupArea: order.branch,           // optional: one of their pickup places, e.g. "Adum, Kumasi"
    dropoffArea: order.delivery.area,   // e.g. "Anaji"
    dropoffAddress: order.delivery.address,
    item: order.summary,                // e.g. "2 dresses"
    size: "small",                      // small | medium | large (optional)
    notes: order.deliveryNote,          // optional
    payChoice: "on-delivery",           // or "online": Parcela texts a payment link (optional)
  }),
});
// Reply: { reference: "PD-7K3QX2", trackUrl: "…/d/PD-7K3QX2" }. Show the tracking link to the customer.
// Prices for the checkout: GET ${incomingUrl()}/quote?dropoffArea=Anaji&size=small (same header).
// The full developer guide (areas, prices, errors) is under "Developer guide".`;
}

const smallBtn =
  "font-display inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 ring-1 ring-stone-200 hover:ring-stone-300 disabled:opacity-50";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
      className={cn(smallBtn, "shrink-0 px-2 py-1")}
    >
      {done ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
      {done ? "Copied" : label}
    </button>
  );
}

function Line({ icon, children, action }: { icon: React.ReactNode; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-stone-50 px-2.5 py-2 ring-1 ring-stone-200/70">
      <span className="shrink-0 text-stone-400">{icon}</span>
      <code className="min-w-0 flex-1 truncate text-[11px] text-stone-800">{children}</code>
      {action}
    </div>
  );
}

/**
 * The business's secret order key. Only a hint is shown; the full key needs the
 * admin's password and hides itself again after two minutes.
 */
function useOrderKey(business: DeliveryBusinessRow, sample: boolean, onChange: (row: DeliveryBusinessRow) => void) {
  const [revealed, setRevealed] = useState<{ id: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Only show it while it is still this business's current key.
  const key =
    revealed && revealed.id === business.id && revealed.key.endsWith(business.orderKeyHint ?? "") ? revealed.key : null;

  useEffect(() => {
    if (!revealed) return;
    const t = window.setTimeout(() => setRevealed(null), REVEAL_MS);
    return () => window.clearTimeout(t);
  }, [revealed]);

  const fakeKey = () => `pk_sample${Math.random().toString(36).slice(2, 12)}${business.orderKeyHint ?? ""}`;

  async function reveal() {
    const value = await showPasswordPrompt({
      title: "Show the order key?",
      text: "This key lets a website send orders as this business. Enter your password to see it.",
      confirmText: "Show key",
      verify: async (password) => (sample ? fakeKey() : (await revealBusinessKeyApi(business.id, password)).orderKey),
    });
    if (value) setRevealed({ id: business.id, key: value });
  }

  async function rotate() {
    const result = await showPasswordPrompt({
      title: business.hasOrderKey ? "Make a new order key?" : "Make an order key?",
      text: business.hasOrderKey
        ? "The old key stops working at once. The website or store must be updated with the new one, or its orders will fail."
        : "Orders from their website or store are sent with this key.",
      confirmText: business.hasOrderKey ? "Make new key" : "Make key",
      verify: async (password) => {
        setBusy(true);
        try {
          if (sample) {
            const k = fakeKey();
            return { orderKey: k, business: { ...business, hasOrderKey: true, orderKeyHint: k.slice(-4) } };
          }
          return await rotateBusinessKeyApi(business.id, password);
        } finally {
          setBusy(false);
        }
      },
    });
    if (!result) return;
    onChange(result.business);
    setRevealed({ id: business.id, key: result.orderKey });
  }

  return { key, hide: () => setRevealed(null), reveal, rotate, busy };
}

function KeyButtons({
  keyState,
  hasKey,
}: {
  keyState: ReturnType<typeof useOrderKey>;
  hasKey: boolean;
}) {
  return (
    <>
      {hasKey &&
        (keyState.key ? (
          <button type="button" onClick={keyState.hide} className={smallBtn}>
            <EyeOff className="size-3" /> Hide
          </button>
        ) : (
          <button type="button" onClick={() => void keyState.reveal()} className={smallBtn}>
            <Lock className="size-3" /> Show
          </button>
        ))}
      <button type="button" disabled={keyState.busy} onClick={() => void keyState.rotate()} className={smallBtn}>
        {keyState.busy ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
        {hasKey ? "New key" : "Make key"}
      </button>
    </>
  );
}

function Panel({
  title,
  subtitle,
  tone,
  business,
  children,
}: {
  title: string;
  subtitle: string;
  tone: "sky" | "lime" | "pink" | "emerald" | "amber";
  business: DeliveryBusinessRow;
  children: React.ReactNode;
}) {
  const ring = {
    sky: "border-sky-200",
    lime: "border-lime-200",
    pink: "border-pink-200",
    emerald: "border-emerald-200",
    amber: "border-amber-200",
  }[tone];
  const connected = Boolean(business.lastOrderAt);
  const [guideOpen, setGuideOpen] = useState(false);
  const forDeveloper = business.setupType === "your-website" || business.setupType === "shopify-woocommerce";
  return (
    <div className={cn("rounded-xl border bg-white p-4", ring)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display flex items-center gap-1.5 text-sm font-bold text-stone-900">
            <PlugZap className="size-4 text-forest" /> {title}
          </p>
          <p className="font-body mt-0.5 text-[11px] text-stone-500">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => setGuideOpen(true)} className={cn(smallBtn, "text-forest ring-emerald-200")}>
            <BookOpenText className="size-3" /> {forDeveloper ? "Developer guide" : "Setup guide"}
          </button>
          <span
            className={cn(
              "font-display shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
              connected ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
            )}
          >
            {connected ? `Last order ${formatPlatformWhenRelative(business.lastOrderAt)}` : "No orders yet"}
          </span>
        </div>
      </div>
      {children}
      {guideOpen && <DeveloperGuideModal business={business} onClose={() => setGuideOpen(false)} />}
    </div>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="font-body mt-3 space-y-1 text-xs text-stone-700">
      {items.map((item, i) => (
        <li key={i} className="flex gap-1.5">
          <b className="font-semibold">{i + 1}.</b>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

function TestOrderButton({ business, sample, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  async function run() {
    if (sample) {
      await showSuccessAlert({ title: "Sample business", text: "Test orders work on real businesses. This one is sample data." });
      return;
    }
    setBusy(true);
    try {
      const res = await sendBusinessTestOrderApi(business.id);
      onChange({ ...business, lastOrderAt: new Date().toISOString() });
      await showSuccessAlert({
        title: `Test order ${res.reference} received`,
        text: "It is now in Deliveries, the bell and your push alerts, like a real order. Cancel it there when you're done.",
      });
    } catch (err) {
      await showValidationAlert({ title: "Test order failed", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void run()}
      className="font-display inline-flex min-h-8 items-center gap-1 rounded-lg bg-forest px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-ink disabled:opacity-50"
    >
      {busy ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />} Send test order
    </button>
  );
}

type Props = { business: DeliveryBusinessRow; sample: boolean; onChange: (row: DeliveryBusinessRow) => void };

/** Website built by BigM: the checkout's server sends each order with the key. */
function WebsitePanel(props: Props) {
  const { business } = props;
  const keyState = useOrderKey(business, props.sample, props.onChange);
  const [showCode, setShowCode] = useState(false);
  return (
    <Panel title="Website order connection" subtitle="Their checkout sends orders straight to Parcela." tone="sky" business={business}>
      <Steps
        items={[
          "A customer picks Parcela delivery at checkout on their website.",
          "The website's server sends the order to Parcela with the secret key.",
          "It lands in Deliveries with a push alert. The customer gets the tracking SMS; the business gets the pickup code.",
        ]}
      />
      <div className="mt-3 space-y-2">
        <Line
          icon={<KeyRound className="size-3.5" />}
          action={keyState.key ? <CopyButton text={keyState.key} label="Copy key" /> : undefined}
        >
          {keyState.key ?? (business.hasOrderKey ? maskedKey(business.orderKeyHint) : "No key yet")}
        </Line>
        <Line icon={<span className="font-display text-[10px] font-bold">POST</span>} action={<CopyButton text={incomingUrl()} label="Copy" />}>
          {incomingUrl()}
        </Line>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <KeyButtons keyState={keyState} hasKey={business.hasOrderKey} />
        <button type="button" onClick={() => setShowCode((v) => !v)} className={smallBtn}>
          <Code2 className="size-3" /> {showCode ? "Hide code" : "Code for BigM"}
        </button>
        <TestOrderButton {...props} />
      </div>
      {showCode && (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-body text-[11px] text-stone-500">Send this to the BigM developer. The key goes in PARCELA_ORDER_KEY.</p>
            <CopyButton text={websiteSnippet()} label="Copy code" />
          </div>
          <pre className="mt-1.5 max-h-64 overflow-auto rounded-lg bg-stone-900 p-3 text-[10.5px] leading-relaxed text-stone-100">
            {websiteSnippet()}
          </pre>
        </div>
      )}
    </Panel>
  );
}

/** Shopify / WooCommerce: the store's order webhook points at their private link. */
function StorePanel(props: Props) {
  const { business } = props;
  const keyState = useOrderKey(business, props.sample, props.onChange);
  const [platform, setPlatform] = useState<"shopify" | "woocommerce">(
    /woo|wordpress/i.test(business.storeLink ?? "") ? "woocommerce" : "shopify",
  );
  const link = keyState.key ? storeUrl(keyState.key) : null;
  const steps =
    platform === "shopify"
      ? [
          <>Settings → Shipping and delivery: add a rate named <b>Parcela delivery</b> for Sekondi-Takoradi.</>,
          <>Settings → Notifications → Webhooks → <b>Create webhook</b>. Event: <b>Order creation</b>, format JSON.</>,
          <>Paste the private link as the URL and save. New Parcela orders now come in by themselves.</>,
        ]
      : [
          <>WooCommerce → Settings → Shipping: add a method titled <b>Parcela delivery</b>.</>,
          <>WooCommerce → Settings → Advanced → Webhooks → <b>Add webhook</b>. Status Active, topic <b>Order created</b>.</>,
          <>Paste the private link as the Delivery URL and save. New Parcela orders now come in by themselves.</>,
        ];
  return (
    <Panel
      title="Store order connection"
      subtitle="Their store sends every order; we keep the ones that chose Parcela delivery."
      tone="lime"
      business={business}
    >
      <div className="mt-3 inline-flex rounded-lg bg-stone-100 p-0.5">
        {(["shopify", "woocommerce"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlatform(p)}
            className={cn(
              "font-display rounded-md px-3 py-1 text-[11px] font-bold",
              platform === p ? "bg-white text-stone-900 shadow-sm" : "text-stone-500",
            )}
          >
            {p === "shopify" ? "Shopify" : "WooCommerce"}
          </button>
        ))}
      </div>
      <Steps items={steps} />
      <div className="mt-3">
        <Line icon={<Link2 className="size-3.5" />} action={link ? <CopyButton text={link} label="Copy link" /> : undefined}>
          {link ?? (business.hasOrderKey ? storeUrl(maskedKey(business.orderKeyHint)) : "No private link yet")}
        </Line>
        <p className="font-body mt-1.5 text-[11px] text-stone-500">
          The link is secret like a password: anyone with it can send orders for this store.
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <KeyButtons keyState={keyState} hasKey={business.hasOrderKey} />
        {link && (
          <a
            href={waLink(
              business.phone,
              `Hello ${business.contactName ?? business.name}, here is your private Parcela link for ${
                platform === "shopify" ? "Shopify" : "WooCommerce"
              }. Paste it as the webhook URL for new orders (we'll guide you):\n${link}\nPlease don't share it publicly.`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(smallBtn, "text-emerald-800 ring-emerald-200")}
          >
            <MessageCircle className="size-3" /> Send link on WhatsApp
          </a>
        )}
        <TestOrderButton {...props} />
      </div>
    </Panel>
  );
}

/** Instagram / WhatsApp sellers: their own public booking page. */
function ShopLinkPanel({ business, compact }: { business: DeliveryBusinessRow; compact?: boolean }) {
  if (!business.bookingSlug) return null;
  const url = shopUrl(business.bookingSlug);
  const body = (
    <>
      {!compact && (
        <Steps
          items={[
            "They put this link in their Instagram bio and send it in chats when someone buys.",
            "The customer fills in where it goes and sees the price.",
            "The order comes to Parcela with the shop's pickup details already in.",
          ]}
        />
      )}
      <div className="mt-3">
        <Line icon={<Link2 className="size-3.5" />} action={<CopyButton text={url} label="Copy link" />}>
          {url}
        </Line>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <a
          href={waLink(
            business.phone,
            `Hello ${business.contactName ?? business.name}, here is your "Deliver with Parcela" link. Put it in your Instagram bio and send it to customers when they buy:\n${url}`,
          )}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(smallBtn, "text-emerald-800 ring-emerald-200")}
        >
          <MessageCircle className="size-3" /> Send to the business
        </a>
        <a href={url} target="_blank" rel="noopener noreferrer" className={smallBtn}>
          <ExternalLink className="size-3" /> Open page
        </a>
      </div>
    </>
  );
  if (compact) {
    return (
      <div className="mt-4 border-t border-stone-100 pt-3">
        <p className="font-display text-xs font-bold text-stone-900">Their booking link (optional)</p>
        <p className="font-body mt-0.5 text-[11px] text-stone-500">
          Customers can also book delivery from this shop themselves.
        </p>
        {body}
      </div>
    );
  }
  return (
    <Panel title="“Deliver with Parcela” link" subtitle="Their own booking page. No website needed." tone="pink" business={business}>
      {body}
    </Panel>
  );
}

/** WhatsApp / SMS alerts: orders reach our team, who type them in. */
function TeamEntryPanel({ business, kind }: { business: DeliveryBusinessRow; kind: "whatsapp" | "sms-alerts" }) {
  const router = useRouter();
  return (
    <Panel
      title={kind === "whatsapp" ? "Orders on WhatsApp" : "SMS order alerts"}
      subtitle="Our team enters each order. It takes about a minute."
      tone={kind === "whatsapp" ? "emerald" : "amber"}
      business={business}
    >
      <Steps
        items={
          kind === "whatsapp"
            ? [
                "The business sends the order details, or a screenshot, to Parcela's WhatsApp.",
                "Tap the button below and type it in. Their pickup details fill in by themselves.",
                "The customer gets the tracking SMS and the business gets the pickup code.",
              ]
            : [
                "Their store texts each new order to Parcela's number.",
                "Tap the button below and type in the order number and customer details.",
                "The customer gets the tracking SMS and the business gets the pickup code.",
              ]
        }
      />
      <button
        type="button"
        onClick={() => router.push(`/platform/deliveries?new=${encodeURIComponent(business.id)}`)}
        className="font-display mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-forest px-3 text-xs font-bold text-white hover:bg-ink sm:w-auto"
      >
        <PencilLine className="size-3.5" /> Enter an order for {business.name}
      </button>
      <ShopLinkPanel business={business} compact />
    </Panel>
  );
}

/**
 * How orders from this business reach Parcela, for each setup type: the website
 * key, the store's private link, their booking link, or team entry.
 */
export function BusinessOrderConnection(props: Props) {
  switch (props.business.setupType) {
    case "your-website":
      return <WebsitePanel {...props} />;
    case "shopify-woocommerce":
      return <StorePanel {...props} />;
    case "instagram":
      return <ShopLinkPanel business={props.business} />;
    case "whatsapp":
    case "sms-alerts":
      return <TeamEntryPanel business={props.business} kind={props.business.setupType} />;
    default:
      return null;
  }
}
