"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowUp, CornerUpLeft, CornerUpRight, ExternalLink, LocateOff, MapPin, Phone, RotateCw, Store, Volume2, VolumeX, X } from "lucide-react";
import { metresBetween, setVoiceOn, speak, useRoute, voiceOn, type LatLng, type Step } from "@/components/ride/route";

const LiveMap = dynamic(() => import("@/components/ride/live/LiveMapInner").then((m) => m.LiveMapInner), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-r-card2" />,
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

const NO_STEPS: Step[] = [];
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const spokenDistance = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(1)} kilometres` : `${Math.max(10, Math.round(m / 50) * 50 || 10)} metres`;
const far = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);

/**
 * Turn-by-turn directions inside the rider app: the next turn on top, spoken
 * aloud, the map following the rider, and time to go below. Google Maps is only
 * a fallback link.
 */
export function LiveNavigate({
  rider,
  blocked,
  pickup,
  drop,
  leg,
  place,
  address,
  phone,
  outsideHref,
  onExit,
}: {
  rider: LatLng | null;
  blocked: boolean;
  pickup: LatLng | null;
  drop: LatLng | null;
  leg: "pickup" | "drop";
  place: string;
  address: string;
  phone: string;
  outsideHref: string;
  onExit: () => void;
}) {
  const target = leg === "pickup" ? pickup : drop;
  const from = rider ?? (leg === "drop" ? pickup : null);
  const fallback: LatLng = target ?? pickup ?? drop ?? [4.9, -1.76];
  const route = useRoute(from ?? fallback, target ?? fallback);
  const steps = from && target ? route.steps : NO_STEPS;
  const [i, setI] = useState(1);
  const [muted, setMuted] = useState(() => !voiceOn());
  const destination = steps[steps.length - 1]?.at ?? target;

  // A new route (the rider went another way) starts again from its first turn.
  useEffect(() => setI(1), [route]);

  // Move on to the next turn once the rider has passed this one.
  useEffect(() => {
    if (!rider || !steps[i]) return;
    if (metresBetween(rider, steps[i].at) < 30) setI((n) => Math.min(n + 1, steps.length - 1));
  }, [rider, i, steps]);

  // Speak each new direction, and say when the rider is almost there.
  const spoken = useRef({ step: -1, now: -1, near: false });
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
    if (!rider || !destination) return;
    const st = steps[i];
    if (st && st.type !== "arrive" && spoken.current.now !== i && metresBetween(rider, st.at) < 60) {
      spoken.current.now = i;
      voice(`${say(st, place)} now`);
    }
    if (!spoken.current.near && metresBetween(rider, destination) < 150) {
      spoken.current.near = true;
      voice(`You're almost at ${place}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rider]);

  const next = steps[i];
  const then = steps[i + 1];
  const toNext = steps[i - 1]?.metres ?? 0;
  const left = steps.slice(i).reduce((n, st) => n + st.metres, 0) + toNext;
  const mins = Math.max(1, Math.round(((route.seconds || 600) * (left / (route.metres || 1))) / 60));
  const eta = new Date(Date.now() + mins * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const problem = !target
    ? "Finding the address on the map…"
    : !from
      ? blocked
        ? "Turn on location for Parcela to get directions."
        : "Finding where you are…"
      : null;

  return (
    <div className="ride-keep-dark fixed inset-0 z-50 bg-r-app text-r-fg">
      <div className="absolute inset-0">
        <LiveMap rider={rider} pickup={pickup} drop={drop} leg={leg} recenter={0} follow />
      </div>

      {/* Next turn */}
      <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[700]">
        {problem ? (
          <div className="flex items-center gap-3 rounded-[22px] bg-r-card p-4 shadow-[0_10px_30px_rgb(0_0_0/0.45)] ring-1 ring-white/[0.08]">
            {blocked ? <LocateOff className="size-6 shrink-0 text-rose-300" /> : <MapPin className="size-6 shrink-0 text-leaf" />}
            <p className="text-[16px] font-medium">{problem}</p>
          </div>
        ) : (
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
        )}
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
        {!problem && then && then.type !== "arrive" && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-r-card/95 px-3 py-1.5 text-sm ring-1 ring-white/[0.08]">
            Then <TurnIcon st={then} className="size-4" />
            <span className="max-w-[14rem] truncate text-r-fg/70">{then.street || "continue"}</span>
          </p>
        )}
      </div>

      {/* Time to go */}
      <div className="absolute inset-x-0 bottom-0 z-[700] rounded-t-[28px] bg-r-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-[0_-10px_30px_rgb(0_0_0/0.45)]">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onExit} aria-label="Close directions" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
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
          <a href={`tel:${phone.replace(/\s/g, "")}`} aria-label="Call" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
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
        <a
          href={outsideHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-r-fg/45"
        >
          <ExternalLink className="size-3.5" /> Open in Google Maps instead
        </a>
      </div>
    </div>
  );
}
