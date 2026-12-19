"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, KeyRound, Loader2, Search, ShieldAlert, XCircle } from "lucide-react";
import { LandingFooter } from "@/components/home/LandingFooter";
import { LandingNavbar } from "@/components/home/LandingNavbar";
import { ApiError } from "@/lib/api-client";
import { BOOKING_PATH, WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import { fetchRiderCheck, normalizeRiderCode, RIDER_VERIFY_PATH, type PublicRiderCheck } from "@/lib/rider-card";
import { cn } from "@/lib/utils";

function CodeForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const code = normalizeRiderCode(value);
    if (!code) {
      setError("Rider IDs look like PR-0007. It is printed on the rider's Parcela card.");
      return;
    }
    router.push(`${RIDER_VERIFY_PATH}/${code}`);
  }

  return (
    <form onSubmit={submit} className="w-full max-w-md">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Rider ID</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/50" />
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value.toUpperCase());
              setError(null);
            }}
            placeholder="PR-0007"
            autoCapitalize="characters"
            className="font-display h-13 w-full rounded-full border border-white/15 bg-white/10 py-3.5 pl-11 pr-4 text-base uppercase tracking-[0.12em] text-white outline-none placeholder:text-white/35 focus:border-leaf focus:ring-2 focus:ring-leaf/25"
          />
        </label>
        <button
          type="submit"
          className="font-display inline-flex h-13 items-center justify-center gap-2 rounded-full bg-leaf px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f]"
        >
          Check rider <ArrowRight className="size-4" />
        </button>
      </div>
      {error && <p className="font-body mt-2.5 text-sm text-[#ffb4a8]">{error}</p>}
    </form>
  );
}

/** Opened from the QR code on a rider's ID card: is this a real, active Parcela rider? */
export function RiderCheckPage({ code }: { code?: string }) {
  const normalized = code ? normalizeRiderCode(code) : null;
  const [state, setState] = useState<"idle" | "loading" | "found" | "missing" | "error">(code ? "loading" : "idle");
  const [data, setData] = useState<PublicRiderCheck | null>(null);

  useEffect(() => {
    if (!code) return;
    if (!normalized) {
      setState("missing");
      return;
    }
    let live = true;
    setState("loading");
    fetchRiderCheck(normalized)
      .then((d) => {
        if (!live) return;
        setData(d);
        setState("found");
      })
      .catch((err) => live && setState(err instanceof ApiError && err.status === 404 ? "missing" : "error"));
    return () => {
      live = false;
    };
  }, [code, normalized]);

  const talkHref = whatsappLink(`Hello Parcela, I want to check rider ${normalized ?? code ?? ""}.`);
  const ok = state === "found" && data?.active;

  return (
    <div className="landing-site min-h-dvh bg-[#f3f8f2] text-foreground">
      <LandingNavbar bookingHref={BOOKING_PATH} sectionBase="/" />

      <header className="bg-ink pb-28 pt-32 text-white sm:pt-36">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-leaf">Check a rider</p>
          <h1 className="font-display mt-4 text-[clamp(2rem,4.4vw,3rem)] font-medium leading-[1.1] tracking-[-0.02em]">
            {state === "found" && data
              ? data.active
                ? "This is a Parcela rider"
                : "This rider is not active"
              : state === "missing"
                ? "We don't know this rider"
                : "Is this rider from Parcela?"}
          </h1>
          {!code && (
            <>
              <p className="font-body mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
                Every Parcela rider carries an ID card with a QR code and a rider ID. Scan the code, or type the ID
                below, before you hand over a parcel.
              </p>
              <div className="mt-7">
                <CodeForm />
              </div>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto -mt-16 max-w-3xl px-4 pb-20 sm:px-8">
        <div className="rounded-[1.5rem] bg-white p-6 shadow-[0_24px_60px_rgb(19_63_62/0.12)] sm:p-9">
          {state === "loading" ? (
            <p className="font-body flex items-center gap-2 py-8 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Checking {normalized}…
            </p>
          ) : state === "found" && data ? (
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {data.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.photo} alt={data.name ?? "Rider"} className="size-36 shrink-0 rounded-2xl object-cover ring-1 ring-slate-900/10" />
              ) : (
                <span className="font-display flex size-36 shrink-0 items-center justify-center rounded-2xl bg-mint text-4xl font-medium text-forest">
                  {(data.name ?? "?")
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <span
                  className={cn(
                    "font-display inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                    ok ? "bg-mint text-forest" : "bg-[#fde8e4] text-danger",
                  )}
                >
                  {ok ? <BadgeCheck className="size-4" /> : <ShieldAlert className="size-4" />}
                  {ok ? "Active Parcela rider" : "Not active. Do not hand over parcels"}
                </span>
                {data.name && <p className="font-display mt-3 text-2xl font-medium text-ink">{data.name}</p>}
                <dl className="font-body mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted">Rider ID</dt>
                    <dd className="font-semibold text-ink">{data.code}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Area</dt>
                    <dd className="font-semibold text-ink">{data.area ?? "—"}</dd>
                  </div>
                  {data.bikePlate && (
                    <div>
                      <dt className="text-xs text-muted">Motorbike</dt>
                      <dd className="font-semibold text-ink">{data.bikePlate}</dd>
                    </div>
                  )}
                </dl>
                <p className="font-body mt-4 text-sm leading-relaxed text-muted">
                  Check that the face matches the person in front of you.
                </p>
              </div>
            </div>
          ) : state === "missing" || state === "error" ? (
            <div className="py-4 text-center">
              <XCircle className="mx-auto size-10 text-danger/70" />
              <p className="font-display mt-3 text-lg font-medium text-ink">
                {state === "missing" ? `No Parcela rider has the ID ${normalized ?? code}` : "We couldn't check right now"}
              </p>
              <p className="font-body mx-auto mt-1.5 max-w-sm text-sm text-muted">
                {state === "missing"
                  ? "Do not hand over any parcel. Call or WhatsApp Parcela and we will sort it out."
                  : "Check your connection and try again, or contact Parcela."}
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {[
                { icon: BadgeCheck, text: "Scan the QR on the rider's card. A real, active rider shows here with their photo." },
                { icon: KeyRound, text: "Hand over the parcel only when the rider tells you the 4-digit pickup code from your SMS." },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mint text-forest">
                    <Icon className="size-5" />
                  </span>
                  <p className="font-body text-sm leading-relaxed text-muted">{text}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {code && (
          <div className="mt-6 rounded-[1.5rem] bg-[#e8f3ec] p-6">
            <p className="font-display flex items-center gap-2 text-base font-medium text-ink">
              <KeyRound className="size-4 text-forest" /> Before you hand over a parcel
            </p>
            <p className="font-body mt-1 text-sm leading-relaxed text-muted">
              Ask the rider for the <b className="font-semibold text-ink">4-digit pickup code</b> in the SMS Parcela sent
              you for this order. No code, no parcel. Questions? WhatsApp Parcela on{" "}
              <a href={talkHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-forest underline">
                {WHATSAPP_DISPLAY}
              </a>
              .
            </p>
          </div>
        )}
      </main>

      <LandingFooter bookingHref={BOOKING_PATH} talkHref={talkHref} whatsappDisplay={WHATSAPP_DISPLAY} />
    </div>
  );
}
