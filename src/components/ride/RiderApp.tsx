"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Banknote,
  Camera,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CornerUpLeft,
  CornerUpRight,
  Copy,
  FileText,
  House,
  ListChecks,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Navigation,
  Package,
  Palette,
  Pencil,
  Phone,
  Power,
  RotateCw,
  ScanLine,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Store,
  Sun,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";
import { announce, metresBetween, setVoiceOn, speak, spokenMoney, useRoute, voiceOn, type LatLng, type Step } from "@/components/ride/route";
import { NotificationsScreen } from "@/components/ride/Alerts";
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from "@/components/ride/support";
import { BigButton, Card, Chip, CodeBoxes, Field, Label, Sheet } from "@/components/ride/ui";
import { FaceCheck, PhotoSlot } from "@/components/ride/Onboarding";
import { getTheme, setTheme, type RideTheme } from "@/components/ride/theme";
import { AREAS } from "@/components/home/PricingSection";
import {
  CASH_LIMIT,
  DOCS,
  MIN_WITHDRAWAL,
  NEW_ORDER,
  OPENING_BALANCE,
  PARCELA_MOMO,
  NOTIFS,
  PAST_ORDERS,
  RIDER_SHARE,
  PAYMENT_LABEL,
  RIDER,
  START_TXNS,
  earning,
  money,
  type DocStatus,
  type PastOrder,
  type PaymentType,
  type Txn,
} from "@/components/ride/mock";

/** What the voice says at each moment, so riders don't have to look at the phone. */
function arrivalLine(order: typeof NEW_ORDER, leg: "pickup" | "drop") {
  if (leg === "pickup")
    return `You've arrived at ${order.business}. Your pickup code is ${order.pickupCode.split("").join(", ")}. Collect ${order.item}.`;
  const due = spokenMoney(order.amountDue);
  if (order.payment === "cash") return `You've arrived. Collect ${due} in cash from ${order.customer}, then ask for the delivery code.`;
  if (order.payment === "momo") return `You've arrived. ${order.customer} pays ${due} to Parcela by MoMo. Wait for paid, then ask for the delivery code.`;
  return `You've arrived. This order is already paid. Ask ${order.customer} for the delivery code.`;
}

export type Scene =
  | "home"
  | "online"
  | "incoming"
  | "pickup"
  | "dropoff"
  | "arrived"
  | "delivered"
  | "orders"
  | "wallet"
  | "wallet-owed"
  | "profile"
  | "notifications"
  | "navigate";

type Tab = "home" | "orders" | "wallet" | "profile";
type Stage = null | "incoming" | "pickup" | "dropoff" | "arrived" | "delivered";

const now = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Transactions for a delivery that just finished, newest first. */
function deliveryTxns(payment: PaymentType): Txn[] {
  const t = now();
  const earned: Txn = { id: `e${Date.now()}`, kind: "earning", title: `Delivery ${NEW_ORDER.ref}`, detail: `Fee GHS ${NEW_ORDER.fee} · you keep 90%`, amount: earning(NEW_ORDER.fee), day: "Today", time: t };
  if (payment !== "cash") return [earned];
  return [{ id: `c${Date.now()}`, kind: "cash", title: `Cash collected ${NEW_ORDER.ref}`, detail: "Held for Parcela", amount: -NEW_ORDER.amountDue, day: "Today", time: t }, earned];
}

export function RiderApp({ start, payment, onLogOut }: { start: Scene; payment: PaymentType; onLogOut: () => void }) {
  const order = useMemo(() => ({ ...NEW_ORDER, payment }), [payment]);
  const startStage: Stage = start === "navigate" ? "pickup" : ((["incoming", "pickup", "dropoff", "arrived", "delivered"] as const).find((s) => s === start) ?? null);
  const [tab, setTab] = useState<Tab>(start === "orders" || start === "profile" ? start : start.startsWith("wallet") ? "wallet" : "home");
  const [online, setOnline] = useState(start !== "home" && start !== "profile" && start !== "orders" && !start.startsWith("wallet"));
  const [stage, setStage] = useState<Stage>(startStage);
  const [txns, setTxns] = useState<Txn[]>(() => (start === "wallet-owed" || start === "delivered" ? [...deliveryTxns(start === "delivered" ? payment : "cash"), ...START_TXNS] : START_TXNS));
  const [faceCheck, setFaceCheck] = useState(false);
  const spokenStage = useRef(stage);
  useEffect(() => {
    if (spokenStage.current === stage) return;
    spokenStage.current = stage;
    if (stage === "dropoff") announce(`Pickup done. Now head to ${order.customer} in ${order.dropArea}. Tap Directions for turn by turn.`);
    if (stage === "arrived") announce(arrivalLine(order, "drop"));
    if (stage === "delivered") announce(`Delivered. ${spokenMoney(earning(order.fee))} added to your wallet. Well done.`);
  }, [stage, order]);
  const [sheet, setSheet] = useState<null | "withdraw" | "handin" | "upload">(null);
  const [menu, setMenu] = useState(false);
  const [notifs, setNotifs] = useState(NOTIFS);
  const [showNotifs, setShowNotifs] = useState(start === "notifications");
  const unread = notifs.filter((n) => n.unread).length;

  const balance = useMemo(() => Math.round((OPENING_BALANCE + txns.reduce((n, t) => n + t.amount, 0)) * 100) / 100, [txns]);
  const cashHeld = useMemo(() => Math.max(0, -txns.reduce((n, t) => n + (t.kind === "cash" || t.kind === "handin" ? t.amount : 0), 0)), [txns]);
  const today = txns.filter((t) => t.day === "Today" && t.kind === "earning");
  const todayEarned = today.reduce((n, t) => n + t.amount, 0);

  // Sample: while online with nothing to do, an order arrives after a moment.
  useEffect(() => {
    if (!online || stage || tab !== "home") return;
    const id = setTimeout(() => setStage("incoming"), 3500);
    return () => clearTimeout(id);
  }, [online, stage, tab]);

  if (faceCheck)
    return (
      <FaceCheck
        mode="shift"
        onBack={() => setFaceCheck(false)}
        onDone={() => {
          setFaceCheck(false);
          setOnline(true);
        }}
      />
    );

  if (showNotifs)
    return (
      <NotificationsScreen
        items={notifs}
        onBack={() => setShowNotifs(false)}
        onReadAll={() => setNotifs((l) => l.map((n) => ({ ...n, unread: false })))}
        onOpen={(n) => {
          setNotifs((l) => l.map((x) => (x.id === n.id ? { ...x, unread: false } : x)));
          setShowNotifs(false);
          if (n.kind === "order") {
            setOnline(true);
            setStage("incoming");
          } else if (n.kind === "document") setTab("profile");
          else setTab(n.kind === "cash" || n.kind === "earning" || n.kind === "withdrawal" ? "wallet" : "home");
        }}
      />
    );

  if (stage === "pickup" || stage === "dropoff" || stage === "arrived")
    return <Delivery navigating={start === "navigate"} stage={stage} order={order} setStage={setStage} onFailed={() => { setStage(null); setTab("home"); }} />;

  if (stage === "delivered")
    return (
      <Delivered
        order={order}
        balance={balance}
        onNext={() => {
          setStage(null);
          setTab("home");
        }}
      />
    );

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-r-app">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {tab === "home" && (
          <Home
            online={online}
            onGoOnline={() => setFaceCheck(true)}
            onGoOffline={() => setOnline(false)}
            todayEarned={todayEarned}
            todayCount={today.length}
            balance={balance}
            cashHeld={cashHeld}
            onWallet={() => setTab("wallet")}
            onProfile={() => setTab("profile")}
            onHandIn={() => setSheet("handin")}
            onOrders={() => setTab("orders")}
            onMenu={() => setMenu(true)}
            onNotifications={() => setShowNotifs(true)}
            unread={unread}
            onHelp={() => window.open(whatsappLink(`Hello Parcela, I'm ${RIDER.name} (${RIDER.code}). I need help.`), "_blank", "noopener")}
          />
        )}
        {tab === "orders" && <Orders />}
        {tab === "wallet" && <WalletTab txns={txns} balance={balance} cashHeld={cashHeld} onWithdraw={() => setSheet("withdraw")} onHandIn={() => setSheet("handin")} onBack={() => setTab("home")} />}
        {tab === "profile" && <Profile onUpload={() => setSheet("upload")} onLogOut={onLogOut} onOrders={() => setTab("orders")} />}
      </div>
      <TabBar tab={tab} setTab={setTab} owed={balance < 0} />
      <SideMenu
        open={menu}
        onClose={() => setMenu(false)}
        tab={tab}
        online={online}
        onGo={(t) => {
          setTab(t);
          setMenu(false);
        }}
        onLogOut={onLogOut}
      />

      <Incoming
        open={stage === "incoming"}
        order={order}
        onAccept={() => setStage("pickup")}
        onDecline={() => setStage(null)}
      />
      <WithdrawSheet
        open={sheet === "withdraw"}
        balance={balance}
        onClose={() => setSheet(null)}
        onWithdraw={(amount) =>
          setTxns((t) => [{ id: `w${Date.now()}`, kind: "withdrawal", title: "Withdrawal to MoMo", detail: RIDER.momo, amount: -amount, day: "Today", time: now() }, ...t])
        }
      />
      <HandInSheet
        open={sheet === "handin"}
        amount={cashHeld}
        onClose={() => setSheet(null)}
        onSent={() =>
          setTxns((t) => [{ id: `h${Date.now()}`, kind: "handin", title: "Cash handed in", detail: `MoMo to Parcela · ref ${RIDER.code}`, amount: cashHeld, day: "Today", time: now() }, ...t])
        }
      />
      <UploadSheet open={sheet === "upload"} onClose={() => setSheet(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

const TODAY_LABEL = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** Slide-in menu from the left, opened from the name at the top of Home. */
function SideMenu({
  open,
  onClose,
  tab,
  online,
  onGo,
  onLogOut,
}: {
  open: boolean;
  onClose: () => void;
  tab: Tab;
  online: boolean;
  onGo: (t: Tab) => void;
  onLogOut: () => void;
}) {
  const main = [
    { id: "home", label: "Home", icon: House },
    { id: "orders", label: "My deliveries", icon: ListChecks },
    { id: "wallet", label: "Wallet", icon: Wallet },
    { id: "profile", label: "Documents and profile", icon: FileText },
  ] as const;
  const help = whatsappLink(`Hello Parcela, I'm ${RIDER.name} (${RIDER.code}). I need help.`);
  return (
    <div className={cn("absolute inset-0 z-40", !open && "pointer-events-none")} aria-hidden={!open}>
      <div className={cn("absolute inset-0 bg-black/60 transition-opacity duration-300", open ? "opacity-100" : "opacity-0")} onClick={onClose} />
      <nav
        aria-label="Menu"
        className={cn(
          "absolute inset-y-0 left-0 flex w-[82%] max-w-[320px] flex-col bg-r-card text-r-fg shadow-2xl transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-start justify-between px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div>
            <Avatar size="lg" />
            <p className="font-display mt-3 text-lg font-semibold leading-tight">{RIDER.name}</p>
            <p className="mt-0.5 text-sm text-r-fg/50">
              {RIDER.code} · <Star className="inline size-3.5 -translate-y-px fill-amber-400 text-amber-400" /> {RIDER.rating}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs">
              <span className={cn("size-2 rounded-full", online ? "bg-leaf" : "bg-white/35")} />
              {online ? "Online" : "Offline"}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex size-10 items-center justify-center rounded-full hover:bg-white/5">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto border-t border-white/[0.06] px-3 py-3">
          {main.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onGo(id)}
              className={cn(
                "flex min-h-12 w-full items-center gap-3.5 rounded-2xl px-3 text-left text-[15px]",
                tab === id ? "bg-leaf/15 font-semibold text-leaf" : "text-r-fg/85 hover:bg-white/[0.04]",
              )}
            >
              <Icon className="size-5" strokeWidth={2} />
              {label}
            </button>
          ))}
          <div className="my-3 border-t border-white/[0.06]" />
          <a href={help} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3.5 rounded-2xl px-3 text-[15px] text-r-fg/85 hover:bg-white/[0.04]">
            <MessageCircle className="size-5" /> Help and support
          </a>
          <span className="flex min-h-12 items-center gap-3.5 rounded-2xl px-3 text-[15px] text-r-fg/85">
            <ShieldCheck className="size-5" /> Rider terms
          </span>
        </div>
        <button
          type="button"
          onClick={onLogOut}
          className="mx-3 mb-[max(1rem,env(safe-area-inset-bottom))] flex min-h-12 items-center gap-3.5 rounded-2xl px-3 text-[15px] text-rose-300 hover:bg-rose-500/10"
        >
          <LogOut className="size-5" /> Log out
        </button>
      </nav>
    </div>
  );
}

function TabBar({ tab, setTab, owed }: { tab: Tab; setTab: (t: Tab) => void; owed: boolean }) {
  const items = [
    { id: "home", label: "Home", icon: House },
    { id: "orders", label: "Orders", icon: ListChecks },
    { id: "wallet", label: "Wallet", icon: Wallet },
    { id: "profile", label: "Me", icon: UserRound },
  ] as const;
  return (
    <nav className="grid shrink-0 grid-cols-4 border-t border-white/[0.07] bg-r-card pb-[max(0.25rem,env(safe-area-inset-bottom))]">
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => setTab(id)}
          aria-current={tab === id ? "page" : undefined}
          className={cn("relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", tab === id ? "text-r-fg" : "text-r-fg/45")}
        >
          <span className={cn("flex size-10 items-center justify-center rounded-full transition-colors", tab === id && "bg-leaf text-r-onleaf")}>
            <Icon className="size-[22px]" strokeWidth={tab === id ? 2.4 : 2} />
          </span>
          {label}
          {id === "wallet" && owed && <span className="absolute right-[calc(50%-20px)] top-2 size-2.5 rounded-full bg-rose-500 ring-2 ring-white" />}
        </button>
      ))}
    </nav>
  );
}

function Avatar({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "font-display flex shrink-0 items-center justify-center rounded-full bg-leaf/15 font-bold text-leaf",
        size === "md" ? "size-11 text-base" : "size-20 text-2xl",
      )}
    >
      KA
    </span>
  );
}

/* ------------------------------------------------------------------ */

function Home(p: {
  online: boolean;
  onGoOnline: () => void;
  onGoOffline: () => void;
  todayEarned: number;
  todayCount: number;
  balance: number;
  cashHeld: number;
  onWallet: () => void;
  onProfile: () => void;
  onHandIn: () => void;
  onOrders: () => void;
  onHelp: () => void;
  onMenu: () => void;
  onNotifications: () => void;
  unread: number;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const recent = PAST_ORDERS.filter((o) => !q || `${o.ref} ${o.from} ${o.to}`.toLowerCase().includes(q));
  const due = DOCS.filter((d) => d.status === "due" || d.status === "expiring");
  const over = p.cashHeld >= CASH_LIMIT;
  return (
    <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
      <header className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={p.onMenu}
          aria-label="Open menu"
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full bg-r-card py-1.5 pl-1.5 pr-3.5 text-left ring-1 ring-white/[0.07]"
        >
          <Avatar />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-tight">{RIDER.name}</span>
            <span className="block text-[12px] text-r-fg/50">{TODAY_LABEL}</span>
          </span>
          <span className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06]">
            <Menu className="size-[18px]" />
          </span>
        </button>
        <button
          type="button"
          onClick={p.onNotifications}
          aria-label={p.unread ? `Notifications, ${p.unread} new` : "Notifications"}
          className="relative flex size-[52px] shrink-0 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]"
        >
          <Bell className="size-5" />
          {p.unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-r-app">
              {p.unread}
            </span>
          )}
        </button>
      </header>

      <div className="mt-3 flex items-center gap-2.5">
        <label className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-r-card px-5 ring-1 ring-white/[0.07] focus-within:ring-leaf/50">
          <Search className="size-5 shrink-0 text-r-fg/60" />
          <span className="sr-only">Search your deliveries</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your deliveries"
            className="ride-input min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-r-fg/45"
          />
        </label>
        <button type="button" aria-label="Scan a parcel code" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
          <ScanLine className="size-5" />
        </button>
      </div>

      {/* The one thing that matters most: online or not. Stays in view while scrolling. */}
      <div className="sticky top-0 z-20 -mx-4 mt-2 bg-r-app px-4 pb-2 pt-3">
      <div className={cn("flex min-h-[156px] items-center gap-2 overflow-hidden rounded-[26px] py-4 pl-2 pr-5", p.online ? "bg-[#ffd23f]" : "bg-leaf")}>
        <BoxesArt className="w-[42%] shrink-0" />
        <div className={cn("min-w-0 flex-1", p.online ? "text-[#1a1300]" : "text-r-onleaf")}>
          <p className={cn("flex items-center gap-1.5 text-sm", p.online ? "text-[#1a1300]/65" : "text-r-onleaf/65")}>
            <span className={cn("size-2 rounded-full", p.online ? "animate-pulse bg-[#1a1300]" : "bg-r-onleaf/40")} />
            {p.online ? "You're online" : "You're offline"}
          </p>
          <p className="font-display mt-1 text-[1.65rem] font-semibold leading-[1.1]">{p.online ? "Finding orders" : "Ready to ride?"}</p>
          <button
            type="button"
            onClick={() => {
              if (p.online) return p.onGoOffline();
              // Going online needs the phone's location for the map and nearby orders.
              navigator.geolocation?.getCurrentPosition(() => {}, () => {}, { enableHighAccuracy: true });
              p.onGoOnline();
            }}
            disabled={!p.online && over}
            className={cn(
              "mt-3.5 inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-50",
              p.online ? "bg-[#1a1300] text-[#ffd23f]" : "bg-white text-r-onleaf",
            )}
          >
            <Power className="size-4" strokeWidth={2.4} />
            {p.online ? "Go offline" : "Go online"}
          </button>
        </div>
      </div>
      {over && !p.online && <p className="mt-2 px-1 text-sm text-amber-200">Hand in your cash first. You&apos;re at the GHS {CASH_LIMIT} limit.</p>}
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2">
        {[
          { label: "Orders", icon: ListChecks, onClick: p.onOrders },
          { label: "Wallet", icon: Wallet, onClick: p.onWallet },
          { label: "Hand in", icon: Banknote, onClick: p.onHandIn },
          { label: "Help", icon: MessageCircle, onClick: p.onHelp },
        ].map(({ label, icon: Icon, onClick }) => (
          <button key={label} type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 text-[13px] text-r-fg/75">
            <span className="flex size-14 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
              <Icon className="size-[22px]" strokeWidth={1.9} />
            </span>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={p.onWallet} className="rounded-3xl bg-r-card p-4 text-left ring-1 ring-white/[0.07]">
          <p className="text-sm text-r-fg/55">Earned today</p>
          <p className="font-display mt-1 text-2xl font-semibold text-leaf">{money(p.todayEarned)}</p>
          <p className="mt-0.5 text-sm text-r-fg/55">{p.todayCount} deliveries</p>
        </button>
        <button type="button" onClick={p.onWallet} className="rounded-3xl bg-r-card p-4 text-left ring-1 ring-white/[0.07]">
          <p className="text-sm text-r-fg/55">Wallet</p>
          <p className={cn("font-display mt-1 text-2xl font-semibold", p.balance < 0 ? "text-rose-300" : "text-sky-300")}>{money(p.balance)}</p>
          <p className="mt-0.5 text-sm text-r-fg/55">{p.balance < 0 ? "You owe Parcela" : "Ready to withdraw"}</p>
        </button>
      </div>

      <Card className="mt-3">
        <div className="flex items-center justify-between">
          <p className="font-display font-bold">Cash you&apos;re holding</p>
          <p className="font-display font-bold">
            {money(p.cashHeld)} <span className="font-body text-sm font-normal text-r-fg/45">/ {CASH_LIMIT}</span>
          </p>
        </div>
        {p.cashHeld > 0 ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-sm text-r-fg/60">Hand in within 24 hours</p>
            <button type="button" onClick={p.onHandIn} className="min-h-11 shrink-0 rounded-xl bg-r-card2 px-4 text-sm font-bold text-white">
              Hand in
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-r-fg/55">Nothing to hand in</p>
        )}
      </Card>

      <div className="mt-6 flex items-center justify-between">
        <p className="font-display text-lg font-semibold">Recent deliveries</p>
        <button type="button" onClick={p.onOrders} className="text-sm font-medium text-leaf">
          See all
        </button>
      </div>
      {recent.length === 0 && <p className="mt-2 rounded-3xl bg-r-card p-4 text-sm text-r-fg/55">No delivery matches “{query}”.</p>}
      <ul className={cn("mt-2 divide-y divide-white/[0.06] rounded-3xl bg-r-card px-4 ring-1 ring-white/[0.07]", recent.length === 0 && "hidden")}>
        {(q ? recent : recent.slice(0, 3)).map((o) => (
          <li key={o.ref} className="flex items-center gap-3 py-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-r-fg/80">
              <Package className="size-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-r-fg/45">{o.ref}</span>
              <span className="block truncate font-medium">
                {o.from} → {o.to}
              </span>
            </span>
            <span className={cn("text-sm font-medium", o.status === "Delivered" ? "text-leaf" : "text-rose-300")}>{o.status}</span>
          </li>
        ))}
      </ul>

      {due.length > 0 && (
        <div className="mt-5">
          <Label>Needs your attention</Label>
          <ul className="mt-2 space-y-2">
            {due.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={p.onProfile} className="flex w-full items-center gap-3 rounded-3xl bg-amber-400/10 p-3.5 text-left ring-1 ring-amber-400/25">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                    <AlertTriangle className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-display block font-bold text-amber-100">{d.label}</span>
                    <span className="block text-sm text-amber-100/80">{d.note}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-amber-100/50" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Two stacked parcels, flat colours only. */
function BoxesArt({ className }: { className?: string }) {
  const box = (x: number, y: number, s: number) => {
    const h = s * 0.5;
    return (
      <g transform={`translate(${x} ${y})`}>
        <path d={`M0 ${h} L${s} 0 L${s * 2} ${h} L${s} ${h * 2} Z`} fill="#f2c27b" />
        <path d={`M0 ${h} L${s} ${h * 2} L${s} ${h * 2 + s * 1.05} L0 ${h + s * 1.05} Z`} fill="#d79a4e" />
        <path d={`M${s} ${h * 2} L${s * 2} ${h} L${s * 2} ${h + s * 1.05} L${s} ${h * 2 + s * 1.05} Z`} fill="#bf8139" />
        <path d={`M${s * 0.5} ${h * 0.5} L${s * 1.5} ${h * 1.5}`} stroke="#fbe3b9" strokeWidth={s * 0.16} />
        <path d={`M${s * 1.5} ${h * 1.5} L${s * 1.5} ${h * 1.5 + s * 1.05}`} stroke="#e6b66f" strokeWidth={s * 0.16} />
        <rect x={s * 0.2} y={h + s * 0.55} width={s * 0.38} height={s * 0.24} rx="2" fill="#fff" opacity="0.85" transform={`skewY(26.6) translate(0 ${-s * 0.1})`} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 160 150" className={className} aria-hidden>
      <ellipse cx="82" cy="138" rx="66" ry="9" fill="#000" opacity="0.12" />
      {box(8, 52, 46)}
      {box(70, 70, 38)}
      {box(28, 2, 34)}
    </svg>
  );
}

/* ------------------------------------------------------------------ */

/** Where things are on the sample order (Market Circle to Anaji). */
const SPOTS = {
  pickup: [4.8974, -1.7578] as LatLng,
  drop: [4.9172, -1.7897] as LatLng,
  riderStart: [4.8893, -1.7449] as LatLng,
  riderOnWay: [4.9061, -1.7726] as LatLng,
};

/** The real map, loaded in the browser only (Leaflet needs the window). */
const RideMap = dynamic(() => import("@/components/ride/RideMapInner").then((m) => m.RideMapInner), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-[#151817]" />,
});

/** Words for one turn of the directions. */
function say(st: Step | undefined, place: string) {
  if (!st) return "Finding the best route";
  const road = st.street;
  const onto = road ? ` onto ${road}` : "";
  const way = st.modifier.replace("slight ", "slightly ").replace("sharp ", "sharply ");
  switch (st.type) {
    case "arrive":
      return `Arrive at ${place}`;
    case "roundabout":
    case "rotary":
      return `At the roundabout, go ${way || "straight"}${onto}`;
    case "exit roundabout":
    case "exit rotary":
      return road ? `Leave the roundabout onto ${road}` : "Leave the roundabout";
    case "turn":
    case "end of road":
      return way === "straight" ? `Go straight${onto}` : `Turn ${way}${onto}`;
    case "fork":
    case "merge":
    case "on ramp":
    case "off ramp":
      return `Keep ${way || "straight"}${onto}`;
    default:
      return road ? `Continue onto ${road}` : "Continue straight";
  }
}

function TurnIcon({ st, className }: { st: Step | undefined; className?: string }) {
  const m = st?.modifier ?? "";
  if (st?.type === "arrive") return <MapPin className={className} />;
  if (st?.type?.includes("roundabout") || st?.type?.includes("rotary")) return <RotateCw className={className} />;
  if (m.includes("left")) return <CornerUpLeft className={className} />;
  if (m.includes("right")) return <CornerUpRight className={className} />;
  return <ArrowUp className={className} />;
}

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const spokenDistance = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(1)} kilometres` : `${Math.max(10, Math.round(m / 50) * 50 || 10)} metres`;
const far = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);

/** Turn-by-turn directions, like a ride app: the next turn on top, time to go below. */
function Navigate({
  from,
  to,
  place,
  address,
  leg,
  arrival,
  onExit,
  onArrived,
}: {
  from: LatLng;
  to: LatLng;
  place: string;
  address: string;
  leg: "pickup" | "drop";
  arrival: string;
  onExit: () => void;
  onArrived: () => void;
}) {
  const route = useRoute(from, to);
  const [i, setI] = useState(1);
  const [muted, setMuted] = useState(() => !voiceOn());
  const [gps, setGps] = useState<LatLng | null>(null);
  const steps = route.steps;
  const destination = steps[steps.length - 1]?.at ?? to;

  // Follow the phone's GPS when the rider is actually near this route.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const here: LatLng = [p.coords.latitude, p.coords.longitude];
        if (metresBetween(here, from) < 5000 || metresBetween(here, to) < 5000) setGps(here);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 2000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [from, to]);

  // With GPS: move on to the next turn once the rider has passed this one.
  useEffect(() => {
    if (!gps || !steps[i]) return;
    if (metresBetween(gps, steps[i].at) < 30) setI((n) => Math.min(n + 1, steps.length - 1));
  }, [gps, i, steps]);

  // Speak each new direction, and say when the rider is almost there.
  const spoken = useRef<{ step: number; now: number; near: boolean; here: boolean }>({ step: -1, now: -1, near: false, here: false });
  const voice = (text: string) => !muted && speak(text);
  useEffect(() => {
    const st = steps[i];
    if (!st || spoken.current.step === i) return;
    const first = spoken.current.step === -1;
    spoken.current.step = i;
    const dist = steps[i - 1]?.metres ?? 0;
    const line = st.type === "arrive" ? `You're almost at ${place}` : `In ${spokenDistance(dist)}, ${lower(say(st, place))}`;
    const mins = Math.max(1, Math.round((route.seconds || 600) / 60));
    voice(first ? `Starting the route to ${place}. About ${mins} minutes. ${line}` : line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, steps]);
  useEffect(() => {
    if (!gps) return;
    const st = steps[i];
    if (st && st.type !== "arrive" && spoken.current.now !== i && metresBetween(gps, st.at) < 60) {
      spoken.current.now = i;
      voice(`${say(st, place)} now`);
    }
    if (!spoken.current.near && metresBetween(gps, destination) < 150) {
      spoken.current.near = true;
      voice(`You're almost at ${place}`);
    }
    if (!spoken.current.here && metresBetween(gps, destination) < 30) {
      spoken.current.here = true;
      voice(arrival);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gps]);
  const next = steps[i];
  const then = steps[i + 1];
  const toNext = steps[i - 1]?.metres ?? 0;
  const left = steps.slice(i).reduce((n, st) => n + st.metres, 0) + toNext;
  const mins = Math.max(1, Math.round(((route.seconds || 600) * (left / (route.metres || 1))) / 60));
  const eta = new Date(Date.now() + mins * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="ride-keep-dark relative h-full min-h-0 bg-r-app text-r-fg">
      <div className="absolute inset-0">
        <RideMap
          rider={gps ?? from}
          pickup={SPOTS.pickup}
          drop={SPOTS.drop}
          leg={leg}
          navigate
          padding={[40, 40]}
          insets={{ top: 170, bottom: 300 }}
        />
      </div>

      {/* Next turn */}
      <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10">
        <button
          type="button"
          onClick={() => setI((n) => Math.min(n + 1, Math.max(1, steps.length - 1)))}
          className="flex w-full items-center gap-3.5 rounded-[22px] bg-leaf p-4 text-left text-r-onleaf shadow-[0_10px_30px_rgb(0_0_0/0.45)]"
        >
          <span className="flex shrink-0 flex-col items-center">
            <TurnIcon st={next} className="size-9" />
            <span className="mt-1 text-sm font-semibold">{steps.length ? far(toNext) : ""}</span>
          </span>
          <span className="font-display min-w-0 flex-1 text-[1.25rem] font-semibold leading-tight">{say(next, place)}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setVoiceOn(muted);
            setMuted((m) => !m);
          }}
          aria-label={muted ? "Turn voice on" : "Mute voice"}
          className="absolute right-0 top-[calc(100%+0.5rem)] flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.08]"
        >
          {muted ? <VolumeX className="size-5 text-r-fg/60" /> : <Volume2 className="size-5 text-leaf" />}
        </button>
        {then && then.type !== "arrive" && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-r-card/95 px-3 py-1.5 text-sm ring-1 ring-white/[0.08]">
            Then <TurnIcon st={then} className="size-4" />
            <span className="max-w-[14rem] truncate text-r-fg/70">{then.street || "continue"}</span>
          </p>
        )}
      </div>

      {/* Time to go */}
      <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-[28px] bg-r-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-[0_-10px_30px_rgb(0_0_0/0.45)]">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onExit} aria-label="Exit directions" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
            <X className="size-5" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            {steps.length ? (
              <>
                <p className="font-display text-2xl font-semibold leading-tight">
                  <span className="text-leaf">{mins} min</span> · {far(left || route.metres)}
                </p>
                <p className="text-sm text-r-fg/50">Arrive {eta}</p>
              </>
            ) : (
              <p className="py-2 text-[15px] text-r-fg/60">Working out the route…</p>
            )}
          </div>
          <a href="tel:+233245550142" aria-label="Call" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
            <Phone className="size-5" />
          </a>
        </div>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3.5 py-3">
          {leg === "pickup" ? <Store className="size-5 shrink-0 text-r-fg/60" /> : <MapPin className="size-5 shrink-0 text-leaf" />}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{place}</span>
            <span className="block truncate text-sm text-r-fg/50">{address}</span>
          </span>
        </div>
        <BigButton className="mt-3" onClick={onArrived}>
          {leg === "pickup" ? "I'm at the shop" : "I've arrived"}
        </BigButton>
      </div>
    </div>
  );
}

/** The map for each step: 0 new order, 1 to the shop, 2 to the customer, 3 arrived. */
function RouteMap({ at, padding }: { at: 0 | 1 | 2 | 3; padding?: [number, number] }) {
  const rider = at <= 1 ? SPOTS.riderStart : at === 2 ? SPOTS.riderOnWay : SPOTS.drop;
  return <RideMap rider={rider} pickup={SPOTS.pickup} drop={SPOTS.drop} leg={at <= 1 ? "pickup" : "drop"} padding={padding} />;
}

function Incoming({ open, order, onAccept, onDecline }: { open: boolean; order: typeof NEW_ORDER; onAccept: () => void; onDecline: () => void }) {
  const [left, setLeft] = useState(30);
  useEffect(() => {
    if (open)
      announce(
        `New order. ${spokenMoney(earning(order.fee))} for you. ${order.pickupArea} to ${order.dropArea}, ${order.km} kilometres. Tap accept to take it.`,
      );
  }, [open, order]);
  useEffect(() => {
    if (!open) return;
    setLeft(30);
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [open]);
  useEffect(() => {
    if (open && left === 0) onDecline();
  }, [open, left, onDecline]);

  return (
    <Sheet open={open}>
      <div className="flex items-center justify-between">
        <Chip tone="ink">
          <Bell className="size-3.5" /> New order
        </Chip>
        <span className="relative flex size-12 items-center justify-center">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#eef2f0" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#88e07b" strokeWidth="3" pathLength={30} strokeDasharray={`${left} 30`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />
          </svg>
          <span className="font-display text-sm font-bold">{left}s</span>
        </span>
      </div>
      <p className="mt-3 text-[15px] text-r-fg/60">You earn</p>
      <p className="font-display text-5xl font-semibold tracking-tight">{money(earning(order.fee))}</p>
      <p className="mt-1 text-[15px] text-r-fg/55">
        Delivery fee {money(order.fee)} · {order.km} km · about {order.minutes} min
      </p>

      <div className="mt-4 h-44 overflow-hidden rounded-3xl ring-1 ring-white/[0.06]">
        <RouteMap at={0} padding={[28, 28]} />
      </div>

      <Stops order={order} />
      <PaymentLine order={order} className="mt-3" />

      <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2">
        <BigButton variant="light" onClick={onDecline}>
          Decline
        </BigButton>
        <BigButton onClick={onAccept}>Accept</BigButton>
      </div>
    </Sheet>
  );
}

function Stops({ order, compact }: { order: typeof NEW_ORDER; compact?: boolean }) {
  return (
    <ol className={cn("relative mt-4 space-y-4", compact && "mt-3")}>
      <span className="absolute left-[19px] top-10 h-[calc(100%-4.5rem)] w-0.5 bg-white/10" aria-hidden />
      <li className="flex gap-3">
        <span className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-r-card2 text-leaf">
          <Store className="size-5" />
        </span>
        <span>
          <span className="block text-xs font-semibold uppercase tracking-wide text-r-fg/45">Pick up</span>
          <span className="font-display block font-bold">
            {order.business} · {order.pickupArea}
          </span>
          {!compact && <span className="block text-sm text-r-fg/55">{order.pickupAddress}</span>}
        </span>
      </li>
      <li className="flex gap-3">
        <span className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf text-r-onleaf">
          <MapPin className="size-5" />
        </span>
        <span>
          <span className="block text-xs font-semibold uppercase tracking-wide text-r-fg/45">Deliver to</span>
          <span className="font-display block font-bold">{order.dropArea}</span>
          {!compact && <span className="block text-sm text-r-fg/55">{order.dropAddress}</span>}
        </span>
      </li>
    </ol>
  );
}

function PaymentLine({ order, className }: { order: typeof NEW_ORDER; className?: string }) {
  const cash = order.payment === "cash";
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl p-3", cash ? "bg-amber-400/10 text-amber-100" : "bg-leaf/15", className)}>
      {cash ? <Banknote className="size-6 shrink-0 text-amber-300" /> : order.payment === "momo" ? <Smartphone className="size-6 shrink-0 text-leaf" /> : <CheckCircle2 className="size-6 shrink-0 text-leaf" />}
      <p className="text-[15px]">
        <b>{PAYMENT_LABEL[order.payment]}</b>
        <span className="block text-sm opacity-75">
          {order.payment === "prepaid" ? "Nothing to collect" : order.payment === "cash" ? `Collect ${money(order.amountDue)} in cash` : `Customer pays ${money(order.amountDue)} to Parcela`}
        </span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Delivery({
  stage,
  order,
  setStage,
  onFailed,
  navigating = false,
}: {
  stage: "pickup" | "dropoff" | "arrived";
  order: typeof NEW_ORDER;
  setStage: (s: Stage) => void;
  onFailed: () => void;
  navigating?: boolean;
}) {
  const [nav, setNav] = useState(navigating);
  const [cash, setCash] = useState("");
  const [collected, setCollected] = useState(false);
  const [momoPaid, setMomoPaid] = useState(false);
  const [code, setCode] = useState("");
  const [failing, setFailing] = useState(false);

  // Sample: the customer's MoMo payment arrives a few seconds after the rider does.
  useEffect(() => {
    if (stage !== "arrived" || order.payment !== "momo") return;
    const id = setTimeout(() => setMomoPaid(true), 4000);
    return () => clearTimeout(id);
  }, [stage, order.payment]);

  const paid = order.payment === "prepaid" || (order.payment === "momo" && momoPaid) || (order.payment === "cash" && collected);
  const wrongCode = code.length === 4 && code !== order.deliveryCode;
  const steps = ["Pick up", "Deliver", "Hand over"];
  const current = stage === "pickup" ? 0 : stage === "dropoff" ? 1 : 2;
  const atPickup = stage === "pickup";

  if (nav && stage !== "arrived")
    return (
      <Navigate
        from={atPickup ? SPOTS.riderStart : SPOTS.riderOnWay}
        to={atPickup ? SPOTS.pickup : SPOTS.drop}
        place={atPickup ? order.business : order.customer}
        address={atPickup ? `${order.pickupAddress}, ${order.pickupArea}` : `${order.dropAddress}, ${order.dropArea}`}
        leg={atPickup ? "pickup" : "drop"}
        arrival={arrivalLine(order, atPickup ? "pickup" : "drop")}
        onExit={() => setNav(false)}
        onArrived={() => {
          setNav(false);
          if (atPickup) announce(arrivalLine(order, "pickup"));
          else setStage("arrived");
        }}
      />
    );

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-r-app">
      <div className="relative h-[40%] shrink-0">
        <RouteMap at={stage === "pickup" ? 1 : stage === "dropoff" ? 2 : 3} padding={[40, 56]} />
        <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 flex items-center justify-between">
          <Chip tone="ink" size="lg">
            <Package className="size-4" /> {order.ref}
          </Chip>
          <Chip tone="white" size="lg">
            {money(earning(order.fee))} for you
          </Chip>
        </div>
      </div>

      <div className="relative z-10 -mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-t-[28px] bg-r-card px-4 pb-4 pt-4 shadow-[0_-10px_30px_rgb(0_0_0/0.45)]">
        <ol className="flex gap-1.5">
          {steps.map((s, i) => (
            <li key={s} className="flex-1">
              <span className={cn("block h-1.5 rounded-full", i <= current ? "bg-leaf" : "bg-white/10")} />
              <span className={cn("mt-1.5 block text-xs font-semibold", i === current ? "text-r-fg" : "text-r-fg/40")}>{s}</span>
            </li>
          ))}
        </ol>

        {stage !== "arrived" && (
          <>
            <div className="mt-5 flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06]">
                {atPickup ? <Store className="size-6" /> : <MapPin className="size-6 text-leaf" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-medium uppercase tracking-[0.08em] text-r-fg/45">{atPickup ? "Pick up from" : "Deliver to"}</span>
                <span className="font-display block truncate text-xl font-semibold leading-tight">{atPickup ? order.business : order.customer}</span>
                <span className="block truncate text-[14px] text-r-fg/55">
                  {atPickup ? `${order.pickupAddress}, ${order.pickupArea}` : `${order.dropAddress}, ${order.dropArea}`}
                </span>
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/[0.07] text-[15px] font-semibold">
                <Phone className="size-[18px]" /> Call
              </button>
              <button type="button" onClick={() => setNav(true)} className="flex h-12 items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf">
                <Navigation className="size-[18px]" /> Directions
              </button>
            </div>
            {atPickup ? (
              <div className="mt-4 rounded-[22px] bg-leaf p-4 text-r-onleaf">
                <p className="text-[14px] font-medium text-r-onleaf/70">Pickup code · say it to the shop</p>
                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {order.pickupCode.split("").map((n, i) => (
                    <span key={i} className="font-display flex h-14 items-center justify-center rounded-2xl bg-white/45 text-[1.9rem] font-semibold">
                      {n}
                    </span>
                  ))}
                </div>
                <p className="mt-3 flex items-center gap-2 text-[14px] text-r-onleaf/75">
                  <Package className="size-4 shrink-0" /> {order.item} · {order.size}
                </p>
              </div>
            ) : (
              <PaymentLine order={order} className="mt-4" />
            )}
          </>
        )}

        {stage === "arrived" && (
          <>
            <p className="font-display mt-5 text-2xl font-semibold leading-tight">You&apos;ve arrived</p>
            <p className="mt-1 text-[17px] text-r-fg/65">
              {order.customer} · {order.dropArea}
            </p>

            {/* 1. Payment */}
            <section className="mt-4 rounded-3xl p-4 ring-1 ring-white/10">
              <p className="flex items-center gap-2 text-sm font-semibold text-r-fg/55">
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", paid ? "bg-leaf text-white" : "bg-r-card2 text-white")}>{paid ? "✓" : "1"}</span>
                Payment
              </p>
              {order.payment === "prepaid" && (
                <p className="mt-2 flex items-center gap-2 text-lg font-semibold text-leaf">
                  <CheckCircle2 className="size-6" /> Paid already. Nothing to collect.
                </p>
              )}
              {order.payment === "momo" &&
                (momoPaid ? (
                  <p className="mt-2 flex items-center gap-2 text-lg font-semibold text-leaf">
                    <CheckCircle2 className="size-6" /> {money(order.amountDue)} received by MoMo
                  </p>
                ) : (
                  <div className="mt-2">
                    <p className="text-[17px]">
                      Ask the customer to send <b>{money(order.amountDue)}</b> to Parcela MoMo <b>{PARCELA_MOMO}</b>, reference <b>{order.ref}</b>.
                    </p>
                    <p className="mt-3 flex items-center gap-2 rounded-2xl bg-r-app p-3 text-[15px] text-r-fg/70">
                      <Loader2 className="size-5 animate-spin" /> Waiting for the payment… this updates by itself.
                    </p>
                  </div>
                ))}
              {order.payment === "cash" &&
                (collected ? (
                  <div className="mt-2">
                    <p className="flex items-center gap-2 text-lg font-semibold text-leaf">
                      <CheckCircle2 className="size-6" /> Cash collected: {money(order.amountDue)}
                    </p>
                    <p className="mt-1 text-sm text-r-fg/60">The customer gets an SMS. This amount comes off your wallet until you hand it in.</p>
                  </div>
                ) : (
                  <div className="mt-2 space-y-3">
                    <div className="rounded-2xl bg-amber-400/10 p-3 text-amber-100">
                      <p className="text-sm">Collect in cash</p>
                      <p className="font-display text-3xl font-semibold">{money(order.amountDue)}</p>
                      <p className="text-sm opacity-75">Goods {money(order.amountDue - order.fee)} + delivery {money(order.fee)}</p>
                    </div>
                    <Field label="Cash you received" value={cash} onChange={setCash} inputMode="decimal" prefix="GHS" placeholder="0.00" />
                    {cash !== "" && Number(cash) !== order.amountDue && <p className="text-sm font-semibold text-rose-300">It must be exactly {money(order.amountDue)}.</p>}
                    <BigButton variant="dark" disabled={Number(cash) !== order.amountDue} onClick={() => setCollected(true)}>
                      Cash collected: {money(order.amountDue)}
                    </BigButton>
                  </div>
                ))}
            </section>

            {/* 2. Delivery code */}
            <section className={cn("mt-3 rounded-3xl p-4 ring-1 ring-white/10", !paid && "opacity-45")}>
              <p className="flex items-center gap-2 text-sm font-semibold text-r-fg/55">
                <span className="flex size-6 items-center justify-center rounded-full bg-r-card2 text-xs text-white">2</span>
                Delivery code
              </p>
              <p className="mt-2 text-[17px]">Ask {order.customer.split(" ")[0]} for the 4-digit code in their SMS.</p>
              <div className={cn("mt-3", !paid && "pointer-events-none")}>
                <CodeBoxes length={4} value={code} onChange={setCode} />
              </div>
              {wrongCode && <p className="mt-2 text-center text-sm font-semibold text-rose-300">That code is not right. Ask again.</p>}
              {paid && (
                <button type="button" onClick={() => setCode(order.deliveryCode)} className="mx-auto mt-3 block text-sm text-r-fg/40 underline">
                  Fill in the sample code
                </button>
              )}
            </section>
          </>
        )}

        <button type="button" onClick={() => setFailing(true)} className="mx-auto mt-4 block py-2 text-[15px] font-semibold text-rose-300">
          Can&apos;t complete this delivery?
        </button>
      </div>

      <div className="shrink-0 border-t border-white/[0.07] bg-r-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {stage === "pickup" && <BigButton onClick={() => setStage("dropoff")}>I&apos;ve picked it up</BigButton>}
        {stage === "dropoff" && <BigButton onClick={() => setStage("arrived")}>I&apos;ve arrived</BigButton>}
        {stage === "arrived" && (
          <BigButton disabled={!paid || code !== order.deliveryCode} onClick={() => setStage("delivered")}>
            Complete delivery
          </BigButton>
        )}
      </div>

      <Sheet open={failing} onClose={() => setFailing(false)} title="What happened?">
        <ul className="space-y-2">
          {["Customer is not answering", "Wrong or unclear address", "Customer refused the parcel", "Customer can't pay", "Problem with the parcel", "My motorbike broke down"].map((r) => (
            <li key={r}>
              <button type="button" onClick={onFailed} className="flex min-h-14 w-full items-center justify-between rounded-2xl bg-r-app px-4 text-left text-[17px] font-semibold">
                {r} <ChevronRight className="size-5 text-r-fg/30" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-r-fg/55">Parcela is told straight away and will call you about the parcel.</p>
      </Sheet>
    </div>
  );
}

function Delivered({ order, balance, onNext }: { order: typeof NEW_ORDER; balance: number; onNext: () => void }) {
  return (
    <div className="flex h-full flex-col bg-r-card2 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-white">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-leaf text-r-fg">
          <CheckCircle2 className="size-14" />
        </span>
        <p className="ride-brand mt-6 text-4xl font-semibold">Delivered!</p>
        <p className="mt-2 text-[17px] text-white/65">
          {order.ref} to {order.customer}
        </p>
        <div className="mt-8 w-full space-y-2 rounded-3xl bg-white/[0.07] p-4 text-left ring-1 ring-white/10">
          <Row label="Your earnings (90%)" value={`+${money(earning(order.fee))}`} tone="text-leaf" />
          {order.payment === "cash" && <Row label="Cash to hand in" value={money(-order.amountDue)} tone="text-amber-300" />}
          <div className="border-t border-white/10 pt-2">
            <Row label="Wallet now" value={money(balance)} tone={balance < 0 ? "text-rose-300" : "text-white"} />
          </div>
        </div>
        {order.payment === "cash" && <p className="mt-3 text-sm text-white/55">Hand in the cash within 24 hours to clear it.</p>}
      </div>
      <BigButton onClick={onNext}>Find the next order</BigButton>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <p className="flex items-center justify-between gap-3 text-[17px]">
      <span className="text-white/70">{label}</span>
      <span className={cn("font-display font-bold", tone)}>{value}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ */

const ORDER_FILTERS = ["All", "Delivered", "Failed"] as const;

function Orders() {
  const [filter, setFilter] = useState<(typeof ORDER_FILTERS)[number]>("All");
  const [open, setOpen] = useState<PastOrder | null>(null);
  if (open) return <OrderDetails order={open} onBack={() => setOpen(null)} />;

  const list = PAST_ORDERS.filter((o) => filter === "All" || o.status === filter);
  const days = ["Today", "Yesterday"] as const;

  return (
    <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
      <h1 className="font-display text-[1.6rem] font-semibold tracking-[-0.02em]">Orders</h1>

      <div className="mt-4 grid grid-cols-3 divide-x divide-white/[0.07] rounded-[22px] bg-r-card py-3.5 ring-1 ring-white/[0.06]">
        {[
          ["Today", "2"],
          ["This week", "14"],
          ["Rating", `${RIDER.rating}`],
        ].map(([l, v]) => (
          <div key={l} className="text-center">
            <p className="font-display flex items-center justify-center gap-1 text-[1.35rem] font-semibold">
              {v}
              {l === "Rating" && <Star className="size-4 fill-amber-300 text-amber-300" />}
            </p>
            <p className="text-[13px] text-r-fg/50">{l}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-2">
        {ORDER_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={cn(
              "h-9 rounded-full px-4 text-[14px] font-medium transition-colors",
              filter === f ? "bg-leaf text-r-onleaf" : "bg-r-card text-r-fg/65 ring-1 ring-white/[0.07]",
            )}
          >
            {f}
          </button>
        ))}
      </div>

      {days.map((day) => {
        const rows = list.filter((o) => o.day === day);
        if (!rows.length) return null;
        return (
          <section key={day} className="mt-5">
            <p className="px-1 text-[13px] font-medium text-r-fg/45">{day}</p>
            <ul className="mt-2 space-y-2.5">
              {rows.map((o) => {
                const ok = o.status === "Delivered";
                return (
                  <li key={o.ref}>
                    <button type="button" onClick={() => setOpen(o)} className="w-full rounded-[22px] bg-r-card p-4 text-left ring-1 ring-white/[0.06] transition-colors hover:bg-r-card2">
                      <span className="flex items-center justify-between">
                        <span className="text-[13px] text-r-fg/50">
                          #{o.ref} · {o.time}
                        </span>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-semibold", ok ? "bg-leaf/15 text-leaf" : "bg-rose-500/15 text-rose-300")}>
                          {o.status}
                        </span>
                      </span>
                      <span className="mt-3 flex items-end gap-3">
                        <span className="relative min-w-0 flex-1 space-y-2 pl-5">
                          <span className="absolute bottom-2 left-[5px] top-2 w-px bg-white/15" />
                          <span className="flex items-center gap-2">
                            <span className="absolute left-0 size-[11px] rounded-full border-2 border-r-fg/60 bg-r-card" />
                            <span className="truncate text-[15px] font-medium">{o.from}</span>
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="absolute left-0 size-[11px] rounded-full bg-leaf" />
                            <span className="truncate text-[15px] font-medium">{o.to}</span>
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={cn("font-display block text-[17px] font-semibold", ok ? "text-leaf" : "text-r-fg/40")}>
                            {ok ? `+${money(o.earned)}` : "No fee"}
                          </span>
                          <span className="text-[12px] text-r-fg/45">{o.km} km</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!list.length && <p className="mt-10 text-center text-[15px] text-r-fg/50">No orders here yet.</p>}
    </div>
  );
}

function DetailCard({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[22px] bg-r-card p-4 ring-1 ring-white/[0.06]", className)}>
      {title && <h2 className="mb-3 text-[16px] font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

function PriceLine({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-[15px]">
      <span className="text-r-fg/55">{label}</span>
      <span className={cn("tabular-nums", muted && "text-r-fg/55")}>{value}</span>
    </div>
  );
}

/** One past order: who, where, what, and what the rider earned. */
function OrderDetails({ order: o, onBack }: { order: PastOrder; onBack: () => void }) {
  const ok = o.status === "Delivered";
  const initials = o.customer
    .split(" ")
    .map((w) => w[0])
    .join("");
  const cut = o.fee - o.earned;
  const help = whatsappLink(`Hello Parcela, I'm ${RIDER.name} (${RIDER.code}). I need help with order ${o.ref}.`);
  const paidBy =
    o.payment === "prepaid"
      ? "Paid before pickup"
      : o.collected
        ? `${o.payment === "cash" ? "Cash" : "MoMo"} ${money(o.collected)}`
        : "Not paid";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 items-center justify-center rounded-2xl bg-r-card ring-1 ring-white/[0.07]">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="flex-1 text-center text-[17px] font-semibold">Order details</h1>
        <span className="w-11 text-right text-[13px] text-r-fg/45">#{o.ref}</span>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        <div className={cn("flex items-center gap-3 rounded-[22px] p-4", ok ? "bg-leaf/10 ring-1 ring-leaf/20" : "bg-rose-500/10 ring-1 ring-rose-400/20")}>
          {ok ? <CheckCircle2 className="size-6 shrink-0 text-leaf" /> : <AlertTriangle className="size-6 shrink-0 text-rose-300" />}
          <span className="min-w-0">
            <span className={cn("block text-[15px] font-semibold", ok ? "text-leaf" : "text-rose-200")}>
              {ok ? `Delivered ${o.when.toLowerCase()}` : `Failed ${o.when.toLowerCase()}`}
            </span>
            <span className="block text-[13px] text-r-fg/60">{ok ? `${o.minutes} min · ${o.km} km` : o.reason}</span>
          </span>
        </div>

        <DetailCard title="Customer">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-r-card2 text-[15px] font-semibold text-leaf">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-medium">{o.customer}</span>
              <span className="block text-[13px] text-r-fg/50">{o.customerPhone}</span>
            </span>
            <a href={`tel:${o.customerPhone.replace(/\s/g, "")}`} aria-label={`Call ${o.customer}`} className="flex size-11 items-center justify-center rounded-2xl bg-r-card2">
              <Phone className="size-5" />
            </a>
          </div>
          <p className="mt-3 flex items-start gap-2 text-[14px] text-r-fg/60">
            <MapPin className="mt-0.5 size-4 shrink-0" />
            {o.dropAddress}
          </p>
        </DetailCard>

        <DetailCard title="Trip">
          <ol className="relative space-y-4 pl-7">
            <span className="absolute bottom-5 left-[9px] top-5 w-px bg-white/15" />
            <li className="relative">
              <span className="absolute -left-7 top-0.5 flex size-[19px] items-center justify-center rounded-full bg-r-card2">
                <Store className="size-3 text-r-fg/70" />
              </span>
              <span className="flex justify-between gap-2">
                <span className="text-[15px] font-medium">{o.shop}</span>
                <span className="text-[13px] text-r-fg/50">Picked up {o.pickedAt}</span>
              </span>
              <span className="block text-[13px] text-r-fg/50">{o.shopAddress}</span>
            </li>
            <li className="relative">
              <span className="absolute -left-7 top-0.5 flex size-[19px] items-center justify-center rounded-full bg-leaf">
                <MapPin className="size-3 text-r-onleaf" />
              </span>
              <span className="flex justify-between gap-2">
                <span className="text-[15px] font-medium">{o.to}</span>
                <span className="text-[13px] text-r-fg/50">{ok ? `Delivered ${o.time}` : "Not delivered"}</span>
              </span>
              <span className="block text-[13px] text-r-fg/50">{o.km} km from the shop</span>
            </li>
          </ol>
        </DetailCard>

        <DetailCard title="Order summary">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-r-card2">
              <Package className="size-5 text-r-fg/70" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{o.item}</span>
              <span className="block text-[13px] text-r-fg/50">{o.size} parcel · {paidBy}</span>
            </span>
          </div>

          <div className="mt-4 border-t border-white/[0.07] pt-3">
            <h3 className="mb-1 text-[15px] font-semibold">Your earnings</h3>
            {ok ? (
              <>
                <PriceLine label="Delivery fee" value={money(o.fee)} />
                <PriceLine label="Parcela (10%)" value={`−${money(cut)}`} muted />
                {o.payment === "cash" && o.collected > 0 && <PriceLine label="Cash collected" value={`${money(o.collected)} · handed in`} muted />}
              </>
            ) : (
              <p className="py-1.5 text-[14px] text-r-fg/55">This delivery wasn&apos;t completed, so there&apos;s no fee.</p>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/[0.07] pt-3">
            <span className="text-[15px] font-medium">You earned</span>
            <span className={cn("font-display text-[1.6rem] font-semibold", ok ? "text-leaf" : "text-r-fg/40")}>{ok ? money(o.earned) : money(0)}</span>
          </div>
        </DetailCard>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-3 px-4 pb-4 pt-2">
        <a href={help} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-between rounded-2xl bg-rose-500/90 pl-4 pr-3 text-[15px] font-medium text-white">
          Report issue
          <span className="flex h-7 items-center border-l border-white/30 pl-3">
            <AlertTriangle className="size-5" />
          </span>
        </a>
        <a href={help} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-between rounded-2xl bg-leaf pl-4 pr-3 text-[15px] font-medium text-r-onleaf">
          Get help
          <span className="flex h-7 items-center border-l border-r-onleaf/25 pl-3">
            <MessageCircle className="size-5" />
          </span>
        </a>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const TXN_STYLE: Record<Txn["kind"], { icon: typeof Wallet; tone: string }> = {
  earning: { icon: ArrowDownToLine, tone: "bg-leaf/15 text-leaf" },
  cash: { icon: Banknote, tone: "bg-amber-400/15 text-amber-300" },
  handin: { icon: CheckCircle2, tone: "bg-sky-400/15 text-sky-300" },
  withdrawal: { icon: ArrowUpRight, tone: "bg-white/10 text-white/70" },
  bag: { icon: Package, tone: "bg-white/10 text-white/70" },
};

/** A titled box that folds open and shut, like the sections of a summary. */
function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="mt-3 rounded-[26px] bg-r-card ring-1 ring-white/[0.06]">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-5 py-4 text-left">
        <span className="font-display text-lg font-semibold">{title}</span>
        <ChevronDown className={cn("size-5 text-r-fg/60 transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="border-t border-white/[0.06] px-5 pb-5 pt-4">{children}</div>}
    </section>
  );
}

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between py-1.5", strong && "mt-1 border-t border-white/[0.06] pt-3")}>
      <span className={cn("text-[15px]", strong ? "font-semibold" : "text-r-fg/60")}>{label}</span>
      <span className={cn("tabular-nums", strong ? "font-display text-lg font-semibold" : "text-[15px]")}>{value}</span>
    </div>
  );
}

const WEEK_EARNED = 312.5;
const WEEK_DELIVERIES = 14;

function WalletTab({
  txns,
  balance,
  cashHeld,
  onWithdraw,
  onHandIn,
  onBack,
}: {
  txns: Txn[];
  balance: number;
  cashHeld: number;
  onWithdraw: () => void;
  onHandIn: () => void;
  onBack: () => void;
}) {
  const owed = balance < 0;
  const days = [...new Set(txns.map((t) => t.day))];
  const fees = WEEK_EARNED / RIDER_SHARE;
  const handedIn = txns.filter((t) => t.kind === "handin").reduce((n, t) => n + t.amount, 0);
  const withdrawn = -txns.filter((t) => t.kind === "withdrawal").reduce((n, t) => n + t.amount, 0);
  const onCard = owed ? "text-white" : "text-r-onleaf";
  const soft = owed ? "text-white/70" : "text-r-onleaf/65";

  return (
    <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.06]">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="font-display text-xl font-semibold">Wallet</h1>
        <button type="button" aria-label="More" className="flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.06]">
          <MoreHorizontal className="size-5" />
        </button>
      </header>

      <Section title="Balance">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06]">
            <Smartphone className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{RIDER.momoNetwork}</span>
            <span className="block text-sm text-r-fg/50">{RIDER.momo}</span>
          </span>
          <button type="button" className="rounded-full bg-white/[0.06] px-4 py-2 text-sm font-medium">
            Change
          </button>
        </div>

        <div className={cn("mt-4 rounded-[22px] p-4", owed ? "bg-[#c2384a]" : "bg-leaf")}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
            {[
              [owed ? "You owe" : "Available", money(owed ? -balance : balance)],
              ["Cash held", money(cashHeld)],
              ["Earned this week", money(WEEK_EARNED)],
              ["Deliveries", String(WEEK_DELIVERIES)],
            ].map(([k, v], i) => (
              <div key={k}>
                <dt className={cn("text-[13px]", soft)}>{k}</dt>
                <dd className={cn("font-display font-semibold", onCard, i === 0 ? "text-2xl" : "text-[17px]")}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onWithdraw}
            disabled={owed || balance < MIN_WITHDRAWAL}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-white font-semibold text-r-onleaf disabled:opacity-30"
          >
            <ArrowUpRight className="size-5" /> Withdraw
          </button>
          <button
            type="button"
            onClick={onHandIn}
            disabled={cashHeld === 0}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/[0.08] font-semibold disabled:opacity-30"
          >
            <Banknote className="size-5" /> Hand in
          </button>
        </div>
        {owed && <p className="mt-3 text-center text-sm text-rose-300">Hand in {money(cashHeld)} within 24 hours.</p>}
      </Section>

      <Section title="This week">
        <SummaryRow label="Delivery fees" value={money(fees)} />
        <SummaryRow label={`Parcela (${Math.round((1 - RIDER_SHARE) * 100)}%)`} value={`−${money(fees - WEEK_EARNED)}`} />
        <SummaryRow label="Cash handed in" value={money(handedIn)} />
        <SummaryRow label="Withdrawn" value={money(withdrawn)} />
        <SummaryRow label="You earned" value={money(WEEK_EARNED)} strong />
      </Section>

      <Section title="Activity">
        {days.map((day, n) => (
          <div key={day} className={cn(n > 0 && "mt-4")}>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-r-fg/40">{day}</p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {txns
                .filter((t) => t.day === day)
                .map((t) => {
                  const { icon: Icon, tone } = TXN_STYLE[t.kind];
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-3">
                      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tone)}>
                        <Icon className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{t.title}</span>
                        <span className="block truncate text-sm text-r-fg/50">{t.time}</span>
                      </span>
                      <span className={cn("shrink-0 font-semibold tabular-nums", t.amount > 0 ? "text-leaf" : "text-r-fg")}>
                        {t.amount > 0 ? "+" : ""}
                        {money(t.amount)}
                      </span>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </Section>
    </div>
  );
}

function WithdrawSheet({ open, balance, onClose, onWithdraw }: { open: boolean; balance: number; onClose: () => void; onWithdraw: (n: number) => void }) {
  const [amount, setAmount] = useState("");
  const [sent, setSent] = useState<number | null>(null);
  useEffect(() => {
    if (open) {
      setAmount(balance > 0 ? String(Math.floor(balance)) : "");
      setSent(null);
    }
  }, [open, balance]);
  const n = Number(amount);
  const problem = !amount ? "" : n < MIN_WITHDRAWAL ? `The least you can withdraw is GHS ${MIN_WITHDRAWAL}.` : n > balance ? "That is more than your balance." : "";

  return (
    <Sheet open={open} onClose={onClose} title={sent ? undefined : "Withdraw"}>
      {sent ? (
        <div className="py-4 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-leaf/15 text-leaf">
            <CheckCircle2 className="size-9" />
          </span>
          <p className="font-display mt-4 text-2xl font-semibold">{money(sent)} is on its way</p>
          <p className="mt-1 text-r-fg/60">
            To {RIDER.momoNetwork} {RIDER.momo}
          </p>
          <BigButton className="mt-6" onClick={onClose}>
            Done
          </BigButton>
        </div>
      ) : (
        <>
          <Field label="Amount" value={amount} onChange={setAmount} inputMode="decimal" prefix="GHS" />
          <div className="mt-2 flex gap-2">
            {[50, 100].map((q) => (
              <button key={q} type="button" onClick={() => setAmount(String(q))} className="min-h-11 rounded-xl bg-r-app px-4 font-semibold">
                GHS {q}
              </button>
            ))}
            <button type="button" onClick={() => setAmount(String(balance))} className="min-h-11 rounded-xl bg-r-app px-4 font-semibold">
              All
            </button>
          </div>
          {problem && <p className="mt-2 text-sm font-semibold text-rose-300">{problem}</p>}
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-r-app p-3.5">
            <Smartphone className="size-6 shrink-0 text-leaf" />
            <p className="min-w-0 flex-1 text-[15px]">
              <b>
                {RIDER.momoNetwork} · {RIDER.momo}
              </b>
              <span className="block text-sm text-r-fg/55">In your name. To change it, ask Parcela.</span>
            </p>
          </div>
          <BigButton
            className="mt-4"
            disabled={!amount || Boolean(problem)}
            onClick={() => {
              onWithdraw(n);
              setSent(n);
            }}
          >
            Withdraw {amount && !problem ? money(n) : ""}
          </BigButton>
        </>
      )}
    </Sheet>
  );
}

function HandInSheet({ open, amount, onClose, onSent }: { open: boolean; amount: number; onClose: () => void; onSent: () => void }) {
  const [how, setHow] = useState<"momo" | "office">("momo");
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (open) setDone(false);
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title={done ? undefined : "Hand in cash"}>
      {done ? (
        <div className="py-4 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-sky-400/15 text-sky-300">
            <CheckCircle2 className="size-9" />
          </span>
          <p className="font-display mt-4 text-2xl font-semibold">Thanks, {RIDER.firstName}</p>
          <p className="mt-1 text-r-fg/60">Your wallet is cleared once Parcela sees the money.</p>
          <BigButton className="mt-6" onClick={onClose}>
            Done
          </BigButton>
        </div>
      ) : (
        <>
          <div className="rounded-3xl bg-amber-400/10 p-4 text-amber-100">
            <p className="text-sm">Cash you&apos;re holding</p>
            <p className="font-display text-4xl font-semibold">{money(amount)}</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(
              [
                ["momo", "Send by MoMo", Smartphone],
                ["office", "At the office", Building2],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setHow(id)}
                aria-pressed={how === id}
                className={cn("flex min-h-14 items-center justify-center gap-2 rounded-2xl font-semibold ring-1", how === id ? "bg-r-card2 text-white ring-white/10" : "bg-r-card ring-white/15")}
              >
                <Icon className="size-5" /> {label}
              </button>
            ))}
          </div>
          {how === "momo" ? (
            <div className="mt-4 space-y-2 rounded-3xl bg-r-app p-4 text-[17px]">
              <p className="flex justify-between gap-2">
                <span className="text-r-fg/60">Send to</span> <b>Parcela · {PARCELA_MOMO}</b>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="text-r-fg/60">Reference</span>
                <b className="flex items-center gap-1.5">
                  {RIDER.code} <Copy className="size-4 text-r-fg/40" />
                </b>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-r-fg/60">Amount</span> <b>{money(amount)}</b>
              </p>
            </div>
          ) : (
            <div className="mt-4 rounded-3xl bg-r-app p-4 text-center">
              <p className="text-r-fg/60">Show this to the Parcela team</p>
              <p className="font-display mt-1 text-4xl font-semibold tracking-widest">{RIDER.code}</p>
            </div>
          )}
          <BigButton
            className="mt-4"
            onClick={() => {
              onSent();
              setDone(true);
            }}
          >
            {how === "momo" ? "I've sent it" : "I've handed it in"}
          </BigButton>
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */

const DOC_CHIP: Record<DocStatus, { label: string; tone: "mint" | "amber" | "rose" | "stone" | "sky" }> = {
  approved: { label: "Approved", tone: "mint" },
  review: { label: "Checking", tone: "sky" },
  expiring: { label: "Expiring", tone: "amber" },
  due: { label: "Due soon", tone: "amber" },
  todo: { label: "Missing", tone: "rose" },
};

/** On/off switch row for the voice guide. */
function VoiceRow() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(voiceOn()), []);
  return (
    <li>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => {
          setVoiceOn(!on);
          setOn(!on);
          if (!on) speak("Voice guide is on. I'll read out orders, directions and codes.");
        }}
        className="flex min-h-[52px] w-full items-center gap-3.5 px-4 text-left"
      >
        <Volume2 className="size-5 shrink-0 text-r-fg/55" strokeWidth={1.9} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-r-fg/85">Voice guide</span>
          <span className="block text-[12px] text-r-fg/45">Reads out orders, turns and codes</span>
        </span>
        <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-leaf" : "bg-white/15")}>
          <span className={cn("absolute top-1 size-5 rounded-full bg-white transition-[left]", on ? "left-6" : "left-1")} />
        </span>
      </button>
    </li>
  );
}

/** Dark, light, or follow the phone. */
function ThemeRow() {
  const [theme, setThemeState] = useState<RideTheme>("dark");
  useEffect(() => setThemeState(getTheme()), []);
  const options: { id: RideTheme; label: string; icon: typeof Moon }[] = [
    { id: "dark", label: "Dark", icon: Moon },
    { id: "light", label: "Light", icon: Sun },
    { id: "system", label: "Phone", icon: Smartphone },
  ];
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3.5">
        <Palette className="size-5 shrink-0 text-r-fg/55" strokeWidth={1.9} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-r-fg/85">Theme</span>
          <span className="block text-[12px] text-r-fg/45">How the app looks</span>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-r-card2 p-1">
        {options.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={theme === id}
            onClick={() => {
              setTheme(id);
              setThemeState(id);
            }}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium transition-colors",
              theme === id ? "bg-leaf text-r-onleaf" : "text-r-fg/60",
            )}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
    </li>
  );
}

/** A profile sub-page: back button, title, content. */
function SubPage({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
      <header className="relative flex h-11 items-center justify-center">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="absolute left-0 flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.06]"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="font-display text-xl font-semibold">{title}</h1>
      </header>
      {children}
    </div>
  );
}

function InfoList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-5 divide-y divide-white/[0.06] rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex min-h-[52px] items-center justify-between gap-3 px-4">
          <dt className="text-[14px] text-r-fg/55">{k}</dt>
          <dd className="truncate text-right text-[15px] font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Notice({ children, tone = "mint" }: { children: ReactNode; tone?: "mint" | "amber" }) {
  return (
    <p className={cn("mt-4 rounded-2xl px-4 py-3 text-[14px]", tone === "mint" ? "bg-leaf/10 text-r-fg/80" : "bg-amber-400/10 text-amber-200")}>
      {children}
    </p>
  );
}

function EditProfilePage({ onBack }: { onBack: () => void }) {
  const [area, setArea] = useState("Anaji");
  const [saved, setSaved] = useState(false);
  return (
    <SubPage title="Edit profile" onBack={onBack}>
      <div className="mt-5 flex flex-col items-center">
        <Avatar size="lg" />
        <button type="button" className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-r-card px-4 text-[14px] font-medium ring-1 ring-white/[0.08]">
          <Camera className="size-4" /> Change photo
        </button>
        <p className="mt-1.5 text-center text-[12px] text-r-fg/45">A new photo is checked by Parcela before it goes on your ID card.</p>
      </div>
      <InfoList rows={[["Name", RIDER.name], ["Rider ID", RIDER.code], ["Phone", RIDER.phone]]} />
      <p className="mt-2 px-1 text-[12px] text-r-fg/45">To change your name or phone number, call Parcela. They must match your Ghana Card.</p>
      <label className="mt-5 block">
        <span className="px-1 text-[13px] text-r-fg/55">Area you live in</span>
        <select
          value={area}
          onChange={(e) => {
            setArea(e.target.value);
            setSaved(false);
          }}
          className="mt-1.5 h-12 w-full rounded-2xl bg-r-card px-4 text-[15px] text-r-fg ring-1 ring-white/[0.08] outline-none focus:ring-leaf"
        >
          {AREAS.map((a) => (
            <option key={a.name}>{a.name}</option>
          ))}
        </select>
      </label>
      <BigButton className="mt-6" onClick={() => setSaved(true)}>
        {saved ? "Saved" : "Save changes"}
      </BigButton>
    </SubPage>
  );
}

function MomoPage({ onBack }: { onBack: () => void }) {
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const [network, setNetwork] = useState("MTN");
  const [number, setNumber] = useState("");
  return (
    <SubPage title="MoMo number" onBack={onBack}>
      <InfoList rows={[["Network", RIDER.momoNetwork], ["Number", RIDER.momo], ["Name on account", RIDER.name]]} />
      <Notice>Your earnings are paid here. It must be registered in your own name.</Notice>
      {sent ? (
        <Notice tone="amber">Change requested. Parcela will check the new number is in your name, then switch it. Until then, payouts go to the old number.</Notice>
      ) : asking ? (
        <div className="mt-5 space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-full bg-r-card p-1 ring-1 ring-white/[0.06]">
            {["MTN", "Telecel", "AT"].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNetwork(n)}
                className={cn("h-10 rounded-full text-[14px] font-medium", network === n ? "bg-leaf text-r-onleaf" : "text-r-fg/60")}
              >
                {n}
              </button>
            ))}
          </div>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            inputMode="tel"
            placeholder="New MoMo number"
            className="h-12 w-full rounded-2xl bg-r-card px-4 text-[15px] text-r-fg ring-1 ring-white/[0.08] outline-none placeholder:text-r-fg/35 focus:ring-leaf"
          />
          <BigButton disabled={number.replace(/\D/g, "").length < 10} onClick={() => setSent(true)}>
            Send request
          </BigButton>
        </div>
      ) : (
        <BigButton className="mt-6" variant="light" onClick={() => setAsking(true)}>
          Change MoMo number
        </BigButton>
      )}
    </SubPage>
  );
}

function GuarantorPage({ onBack }: { onBack: () => void }) {
  const g = RIDER.guarantor;
  return (
    <SubPage title="Guarantor" onBack={onBack}>
      <div className="mt-5 flex items-center gap-3 rounded-[22px] bg-r-card p-4 ring-1 ring-white/[0.06]">
        <span className="flex size-12 items-center justify-center rounded-full bg-leaf/15 text-[16px] font-semibold text-leaf">
          {g.name.split(" ").map((w) => w[0]).join("")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold">{g.name}</span>
          <span className="block text-[13px] text-r-fg/50">{g.relationship}</span>
        </span>
        <Chip tone="mint">Confirmed</Chip>
      </div>
      <InfoList rows={[["Phone", g.phone], ["Ghana Card", "Uploaded"], ["Signed form", "Uploaded"]]} />
      <a
        href={`tel:${g.phone.replace(/\s/g, "")}`}
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-r-card text-[15px] font-medium ring-1 ring-white/[0.08]"
      >
        <Phone className="size-4" /> Call {g.name.split(" ")[0]}
      </a>
      <Notice>Your guarantor vouches for you and is responsible for any cash not handed in. To change your guarantor, call Parcela.</Notice>
    </SubPage>
  );
}

function ProfileRow({
  icon: Icon,
  label,
  value,
  badge,
  onClick,
  href,
  danger,
}: {
  icon: typeof Wallet;
  label: string;
  value?: string;
  badge?: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
}) {
  const body = (
    <>
      <Icon className={cn("size-5 shrink-0", danger ? "text-rose-300" : "text-r-fg/55")} strokeWidth={1.9} />
      <span className={cn("min-w-0 flex-1 truncate text-[15px]", danger ? "text-rose-300" : "text-r-fg/85")}>{label}</span>
      {badge && <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-300">{badge}</span>}
      {value && <span className="max-w-[45%] shrink-0 truncate text-sm text-r-fg/45">{value}</span>}
      {!danger && <ChevronRight className="size-[18px] shrink-0 text-r-fg/35" />}
    </>
  );
  const cls = "flex min-h-[52px] w-full items-center gap-3.5 px-4 text-left";
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
          {body}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {body}
        </button>
      )}
    </li>
  );
}

function ProfileGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <p className="px-1 text-[15px] font-semibold">{title}</p>
      <ul className="mt-2 divide-y divide-white/[0.06] rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">{children}</ul>
    </section>
  );
}

function Profile({
  onUpload,
  onLogOut,
  onOrders,
}: {
  onUpload: () => void;
  onLogOut: () => void;
  onOrders: () => void;
}) {
  const [view, setView] = useState<"main" | "documents" | "edit" | "momo" | "guarantor">("main");
  const attention = DOCS.filter((d) => d.status !== "approved").length;
  const help = whatsappLink(`Hello Parcela, I'm ${RIDER.name} (${RIDER.code}). I need help.`);

  if (view === "edit") return <EditProfilePage onBack={() => setView("main")} />;
  if (view === "momo") return <MomoPage onBack={() => setView("main")} />;
  if (view === "guarantor") return <GuarantorPage onBack={() => setView("main")} />;
  if (view === "documents")
    return (
      <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="relative flex h-11 items-center justify-center">
          <button
            type="button"
            onClick={() => setView("main")}
            aria-label="Back"
            className="absolute left-0 flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.06]"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="font-display text-xl font-semibold">Documents</h1>
        </header>
        <ul className="mt-5 divide-y divide-white/[0.06] rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">
          {DOCS.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={d.status === "approved" ? undefined : onUpload} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left">
                <FileText className="size-5 shrink-0 text-r-fg/55" strokeWidth={1.9} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{d.label}</span>
                  <span className="block truncate text-sm text-r-fg/50">{d.detail}</span>
                </span>
                {d.status === "approved" ? (
                  <Chip tone={DOC_CHIP[d.status].tone}>{DOC_CHIP[d.status].label}</Chip>
                ) : (
                  <span className="shrink-0 rounded-full bg-leaf px-3.5 py-1.5 text-sm font-semibold text-r-onleaf">Upload</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 px-1 text-sm text-r-fg/50">We&apos;ll remind you before anything expires.</p>
      </div>
    );

  return (
    <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
      {/* Stays at the top while the rest scrolls */}
      <div className="sticky top-0 z-20 -mx-4 bg-r-app px-4 pb-2">
        <h1 className="font-display flex h-11 items-center justify-center text-xl font-semibold">Profile</h1>
        <div className="mt-2 flex items-center gap-4 rounded-[24px] bg-r-card p-4 ring-1 ring-white/[0.06]">
          <Avatar size="lg" />
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-lg font-semibold leading-tight">{RIDER.name}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-r-fg/50">
              <Star className="size-3.5 fill-amber-400 text-amber-400" /> {RIDER.rating} · {RIDER.deliveries} deliveries
            </p>
            <button
              type="button"
              onClick={() => setView("edit")}
              className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-leaf px-3.5 text-[13px] font-semibold text-r-onleaf"
            >
              Edit profile <Pencil className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <ProfileGroup title="Account">
        <ProfileRow icon={FileText} label="Documents" badge={attention ? `${attention} to do` : undefined} onClick={() => setView("documents")} />
        <ProfileRow icon={Smartphone} label="MoMo number" value={RIDER.momo} onClick={() => setView("momo")} />
        <ProfileRow icon={Users} label="Guarantor" value={RIDER.guarantor.name} onClick={() => setView("guarantor")} />
        <ProfileRow icon={ListChecks} label="Delivery history" onClick={onOrders} />
      </ProfileGroup>

      <ProfileGroup title="App">
        <ThemeRow />
        <VoiceRow />
      </ProfileGroup>

      <ProfileGroup title="Help">
        <ProfileRow icon={MessageCircle} label="Chat on WhatsApp" href={help} />
        <ProfileRow icon={Phone} label="Call Parcela" value={WHATSAPP_DISPLAY} href={`tel:+${WHATSAPP_NUMBER}`} />
      </ProfileGroup>

      <ul className="mt-6 rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">
        <ProfileRow icon={LogOut} label="Log out" onClick={onLogOut} danger />
      </ul>
    </div>
  );
}

function UploadSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [exp, setExp] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="Upload a document">
      <p className="text-[15px] text-r-fg/65">Take a clear photo. The Parcela team checks it, usually the same day.</p>
      <div className="mt-4 space-y-4">
        <PhotoSlot label="Renewed riding licence" hint="The side with your photo" />
        <Field label="New expiry date" value={exp} onChange={setExp} placeholder="DD / MM / YYYY" inputMode="numeric" />
      </div>
      <BigButton className="mt-5" onClick={onClose}>
        Send for checking
      </BigButton>
    </Sheet>
  );
}
