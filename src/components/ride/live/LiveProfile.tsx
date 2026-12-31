"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { toPng } from "html-to-image";
import { ArrowLeft, Bike, Camera, ChevronRight, Download, FileText, Loader2, LogOut, MessageCircle, Moon, Phone, Smartphone, Star, Sun, Tag, UserRound, Wallet } from "lucide-react";
import { RiderCardBack, RiderCardFront } from "@/components/platform/RiderIdCard";
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from "@/components/ride/support";
import { getTheme, setTheme, type RideTheme } from "@/components/ride/theme";
import type { DeliveryRiderRow } from "@/lib/platform-api";
import { RIDER_LABELS_PDF } from "@/lib/empty-labels";
import { resizePhoto } from "@/lib/rider-card";
import { choosePhoto } from "@/components/ride/confirm";
import { riderApi, type RiderMe } from "@/lib/rider-api";
import { cn } from "@/lib/utils";
import { missingBikePhotos } from "@/lib/bike-photos";
import { AgreementPanel } from "./AgreementPanel";
import { BikePhotosPanel } from "./LiveSteps";

const NETWORKS = [
  { value: "MTN", label: "MTN MoMo" },
  { value: "Telecel", label: "Telecel Cash" },
  { value: "AT", label: "AT Money" },
];

const networkLabel = (v: string | null | undefined) => NETWORKS.find((n) => n.value === v)?.label ?? v ?? "";
const prettyPhone = (p: string | null | undefined) => (p ? p.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3") : "");

/** Empty labels for a parcel the shop did not label. */
function LabelsPanel() {
  return (
    <div className="mt-4">
      <p className="text-[14px] leading-relaxed text-r-fg/65">
        Print some and keep them in your bag. If a parcel has no label, add one before you leave with it.
      </p>
      <ol className="mt-4 space-y-3 rounded-[22px] bg-r-card p-4 text-[15px] ring-1 ring-white/[0.06]">
        {[
          "Download the file. There are 4 labels on the page.",
          "Print it on sticker paper, or on plain paper and use clear tape.",
          "Copy the tracking number, name, phone and area from the order in this app.",
        ].map((step, i) => (
          <li key={step} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-leaf/15 text-[13px] font-semibold text-leaf">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <a
        href={RIDER_LABELS_PDF}
        download="Parcela empty labels.pdf"
        className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf"
      >
        <Download className="size-4" /> Download empty labels
      </a>
      <p className="mt-3 text-center text-[13px] text-r-fg/50">No printer? A print shop can print it from your phone.</p>
    </div>
  );
}

/** The ID card only needs these; the rest of the admin row is left empty. */
function asCardRider(me: RiderMe): DeliveryRiderRow {
  return {
    id: me.id,
    code: me.code,
    name: me.name,
    phone: me.phone,
    area: me.area,
    ghanaCard: null,
    bikePlate: me.bikePlate,
    bikeModel: me.bikeModel,
    emergencyName: null,
    emergencyPhone: null,
    photo: me.photo,
    status: "active",
    notes: null,
  } as DeliveryRiderRow;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="px-1 text-[13px] font-medium text-r-fg/45">{title}</h2>
      <div className="mt-2 overflow-hidden rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">{children}</div>
    </section>
  );
}

function Row({
  icon,
  label,
  value,
  onClick,
  href,
  first,
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  onClick?: () => void;
  href?: string;
  first?: boolean;
}) {
  const body = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf/12 text-leaf">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {value && <span className="block truncate text-[13px] text-r-fg/50">{value}</span>}
      </span>
      {(onClick || href) && <ChevronRight className="size-4 text-r-fg/30" />}
    </>
  );
  const cls = cn("flex w-full items-center gap-3 px-4 py-3 text-left", !first && "border-t border-white/[0.05]");
  if (href)
    return (
      <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className={cls}>
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

function ThemePicker() {
  const [theme, setLocal] = useState<RideTheme>("system");
  useEffect(() => setLocal(getTheme()), []);
  const options: { value: RideTheme; label: string; icon: ReactNode }[] = [
    { value: "dark", label: "Dark", icon: <Moon className="size-4" /> },
    { value: "light", label: "Light", icon: <Sun className="size-4" /> },
    { value: "system", label: "Phone", icon: <Smartphone className="size-4" /> },
  ];
  return (
    <div className="grid grid-cols-3 gap-1.5 p-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            setTheme(o.value);
            setLocal(o.value);
          }}
          className={cn(
            "flex h-11 items-center justify-center gap-1.5 rounded-2xl text-[14px] font-medium",
            theme === o.value ? "bg-leaf text-r-onleaf" : "text-r-fg/70",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Front and back of the rider's ID card, with a Download button (PNG). */
function IdCardPanel({ me }: { me: RiderMe }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const rider = asCardRider(me);

  async function download() {
    if (!sheet.current) return;
    setBusy(true);
    try {
      const url = await toPng(sheet.current, { pixelRatio: 3, cacheBust: true, backgroundColor: "#ffffff" });
      const a = document.createElement("a");
      a.href = url;
      a.download = `Parcela rider card ${me.code}.png`;
      a.click();
    } catch {
      window.alert("The card could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mt-4 overflow-x-auto rounded-[22px] bg-white p-3">
        <div ref={sheet} className="flex w-max gap-3 bg-white p-2">
          <RiderCardFront rider={rider} />
          <RiderCardBack rider={rider} />
        </div>
      </div>
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        Download my ID card
      </button>
      <p className="mt-2 text-center text-[12px] text-r-fg/45">Show it to shops and customers. Parcela gives you a printed card too.</p>
    </>
  );
}

function MomoChange({ me, onSaved }: { me: RiderMe; onSaved: (m: RiderMe) => void }) {
  const [network, setNetwork] = useState(me.momoNetwork ?? "MTN");
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    setBusy(true);
    setError("");
    try {
      onSaved(await riderApi.requestMomoChange(network, number));
      setNumber("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-[22px] bg-r-card p-4 ring-1 ring-white/[0.06]">
      <p className="text-[13px] text-r-fg/50">Paid to now</p>
      <p className="mt-0.5 text-[17px] font-semibold">
        {me.momoNumber ? `${networkLabel(me.momoNetwork)} · ${prettyPhone(me.momoNumber)}` : "Not added yet"}
      </p>

      {me.pendingMomoNumber ? (
        <p className="mt-4 rounded-2xl bg-amber-400/10 p-3 text-[14px] text-amber-200">
          Waiting for Parcela to approve {networkLabel(me.pendingMomoNetwork)} · {prettyPhone(me.pendingMomoNumber)}. We&apos;ll text you.
        </p>
      ) : (
        <>
          <p className="mt-5 text-[15px] font-semibold">Change MoMo number</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {NETWORKS.map((n) => (
              <button
                key={n.value}
                type="button"
                onClick={() => setNetwork(n.value)}
                className={cn(
                  "h-10 rounded-xl text-[13px] font-medium ring-1",
                  network === n.value ? "bg-leaf text-r-onleaf ring-leaf" : "ring-white/10 text-r-fg/70",
                )}
              >
                {n.label}
              </button>
            ))}
          </div>
          <input
            inputMode="tel"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="New MoMo number"
            className="mt-2 h-12 w-full rounded-xl bg-r-card2 px-4 text-[16px] outline-none ring-1 ring-white/10 focus:ring-leaf"
          />
          <p className="mt-2 text-[12px] text-r-fg/45">It must be in your own name. Parcela checks it before your payouts move.</p>
          {error && <p className="mt-2 text-[13px] text-rose-300">{error}</p>}
          <button
            type="button"
            disabled={busy || number.replace(/\D/g, "").length < 10}
            onClick={send}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-40"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            Send for approval
          </button>
        </>
      )}
    </div>
  );
}

/** The rider's picture, with a button to send a new one for the team to check. */
function ProfilePhoto({ me, onMe }: { me: RiderMe; onMe: (m: RiderMe) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const initials = me.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  const waiting = Boolean(me.pendingPhoto);
  const shown = me.pendingPhoto ?? me.photo;

  async function change() {
    const file = await choosePhoto({ title: "New profile picture", camera: "user" });
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      onMe(await riderApi.requestPhotoChange(await resizePhoto(file, 480)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center">
      <button type="button" onClick={() => void change()} disabled={busy} aria-label="Change profile picture" className="relative">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" className={cn("size-24 rounded-full object-cover ring-2", waiting ? "ring-amber-400" : "ring-leaf/40")} />
        ) : (
          <span className="flex size-24 items-center justify-center rounded-full bg-leaf/15 text-[28px] font-semibold text-leaf">{initials}</span>
        )}
        <span className="absolute -bottom-0.5 -right-0.5 flex size-9 items-center justify-center rounded-full bg-leaf text-r-onleaf ring-4 ring-r-app">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
        </span>
      </button>
      <button type="button" onClick={() => void change()} disabled={busy} className="mt-2 min-h-10 px-3 text-[14px] font-semibold text-leaf disabled:opacity-60">
        {busy ? "Sending…" : waiting ? "Send another picture" : "Change picture"}
      </button>
      {waiting && !busy && (
        <p className="max-w-[18rem] text-[13px] text-r-fg/65">
          Parcela is checking your new picture. Your old one stays on your ID card until then. We&apos;ll text you.
        </p>
      )}
      {error && (
        <p role="alert" className="max-w-[18rem] text-[13px] text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

export type ProfilePage = "main" | "card" | "momo" | "agreement" | "labels" | "bike";

export function LiveProfile({
  me,
  start = "main",
  onBack,
  onMe,
  onLogOut,
}: {
  me: RiderMe;
  /** The page to open first. */
  start?: ProfilePage;
  onBack: () => void;
  onMe: (m: RiderMe) => void;
  onLogOut: () => void;
}) {
  const [page, setPage] = useState<ProfilePage>(start);
  const title = page === "card" ? "My ID card" : page === "momo" ? "MoMo number" : page === "agreement" ? "My agreement" : page === "labels" ? "Empty labels" : page === "bike" ? "Motorbike photos" : "Profile";

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="relative flex h-11 items-center justify-center">
          <button
            type="button"
            onClick={() => (page === "main" ? onBack() : setPage("main"))}
            aria-label="Back"
            className="absolute left-0 flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <h1 className="text-[17px] font-semibold">{title}</h1>
        </header>

        {page === "card" && <IdCardPanel me={me} />}
        {page === "momo" && <MomoChange me={me} onSaved={onMe} />}

        {page === "agreement" && <AgreementPanel me={me} />}
        {page === "labels" && <LabelsPanel />}
        {page === "bike" && <BikePhotosPanel me={me} onMe={onMe} />}

        {page === "main" && (
          <>
            <div className="mt-5 flex flex-col items-center text-center">
              <ProfilePhoto me={me} onMe={onMe} />
              <p className="mt-3 text-[19px] font-semibold">{me.name}</p>
              <p className="text-[13px] text-r-fg/50">
                {me.code} · {prettyPhone(me.phone)}
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-[15px] font-semibold">
                <Star className={cn("size-4", me.rating?.count ? "fill-amber-400 text-amber-400" : "text-r-fg/30")} />
                {me.rating?.average != null ? (
                  <>
                    {me.rating.average.toFixed(1)}
                    <span className="font-normal text-r-fg/50">
                      from {me.rating.count} customer{me.rating.count === 1 ? "" : "s"}
                    </span>
                  </>
                ) : (
                  <span className="font-normal text-r-fg/50">No stars yet</span>
                )}
              </p>
              <p className="mt-2 max-w-[17rem] text-[12px] text-r-fg/45">
                Your picture is on your ID card. Show your face clearly, with no cap or sunglasses.
              </p>
            </div>

            <Group title="Account">
              <Row first icon={<UserRound className="size-4" />} label="My ID card" value="View and download" onClick={() => setPage("card")} />
              <Row icon={<FileText className="size-4" />} label="My agreement" value="Read and download" onClick={() => setPage("agreement")} />
              <Row
                icon={<Bike className="size-4" />}
                label="Motorbike photos"
                value={missingBikePhotos(me.documents).length ? `${missingBikePhotos(me.documents).length} of 4 left to add` : "All 4 added"}
                onClick={() => setPage("bike")}
              />
              <Row icon={<Tag className="size-4" />} label="Empty labels" value="Download and print" onClick={() => setPage("labels")} />
              <Row
                icon={<Wallet className="size-4" />}
                label="MoMo number"
                value={
                  me.pendingMomoNumber
                    ? "Change waiting for approval"
                    : me.momoNumber
                      ? `${networkLabel(me.momoNetwork)} · ${prettyPhone(me.momoNumber)}`
                      : "Not added"
                }
                onClick={() => setPage("momo")}
              />
              <Row
                icon={<Phone className="size-4" />}
                label="Guarantor"
                value={me.guarantorName ? `${me.guarantorName}${me.guarantorRelation ? ` · ${me.guarantorRelation}` : ""}` : "Not added"}
              />
            </Group>

            <Group title="App">
              <ThemePicker />
            </Group>

            <Group title="Help">
              <Row
                first
                icon={<MessageCircle className="size-4" />}
                label="Chat on WhatsApp"
                value={WHATSAPP_DISPLAY}
                href={whatsappLink(`Hello Parcela, I'm ${me.name} (${me.code}). I need help.`)}
              />
              <Row icon={<Phone className="size-4" />} label="Call Parcela" value={WHATSAPP_DISPLAY} href={`tel:+${WHATSAPP_NUMBER}`} />
            </Group>

            <button
              type="button"
              onClick={onLogOut}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-[22px] bg-r-card text-[15px] font-semibold text-rose-300 ring-1 ring-white/[0.06]"
            >
              <LogOut className="size-4" /> Log out
            </button>
          </>
        )}
      </div>
    </div>
  );
}
