"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Camera, Clock, Loader2, MessageCircle, PauseCircle, Phone, ShieldAlert, XCircle } from "lucide-react";
import { ApplicantHome, CodeStep, Login, NewPassword, PhoneStep, ThankYou, Welcome } from "@/components/ride/Onboarding";
import { RIDER_SUPPORT, WHATSAPP_NUMBER, whatsappLink } from "@/components/ride/support";
import { BigButton } from "@/components/ride/ui";
import { SIGNUP_STEPS, type StepId } from "@/components/ride/mock";
import { ApiError } from "@/lib/api-client";
import { riderApi, riderToken, type RiderMe, type Session } from "@/lib/rider-api";
import { LiveJobs } from "./LiveJobs";
import { BikePhotosPanel, LiveFace, LiveStepForm } from "./LiveSteps";
import { LiveTerms } from "./LiveTerms";
import { confirmRide } from "@/components/ride/confirm";
import { missingBikePhotos } from "@/lib/bike-photos";
import { RIDER_TERMS_VERSION } from "@/lib/rider-terms";

type View =
  | { at: "loading" }
  | { at: "welcome" }
  | { at: "join" }
  | { at: "code"; phone: string; devCode?: string; purpose: "join" | "login" }
  | { at: "login" }
  | { at: "password" }
  | { at: "thanks" }
  | { at: "home" }
  | { at: "step"; step: string }
  | { at: "face" }
  | { at: "bike" };

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** Where a signed-in rider belongs, from their account. */
function homeFor(me: RiderMe): View {
  if (!me.hasPassword || me.mustChangePassword) return { at: "password" };
  return { at: "home" };
}

/** A full-screen message for riders who can't take orders yet. */
function StatusScreen({
  icon: Icon,
  tone,
  title,
  text,
  note,
  me,
  onLogOut,
  onRefresh,
  onBike,
}: {
  icon: typeof Clock;
  tone: string;
  title: string;
  text: string;
  note?: string | null;
  me: RiderMe;
  onLogOut: () => void;
  onRefresh: () => void;
  /** Shown while the motorbike photos are missing. */
  onBike?: () => void;
}) {
  const help = whatsappLink(`Hello Parcela, I'm ${me.name} (${me.phone}). I'm asking about my rider account.`);
  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-r-fg">
      <div className="flex justify-end">
        <button type="button" onClick={onLogOut} className="rounded-full px-3 py-2 text-sm font-medium text-r-fg/55">
          Log out
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
        <span className={`flex size-20 items-center justify-center rounded-full ${tone}`}>
          <Icon className="size-10" />
        </span>
        <h1 className="font-display mt-5 text-[1.6rem] font-semibold leading-tight">{title}</h1>
        <p className="mt-2 max-w-[20rem] text-[15px] leading-relaxed text-r-fg/60">{text}</p>
        {note && <p className="mt-4 max-w-[20rem] rounded-2xl bg-r-card p-3 text-[14px] text-r-fg/75 ring-1 ring-white/[0.06]">{note}</p>}
        <p className="mt-6 text-[13px] text-r-fg/45">{RIDER_SUPPORT.map((n) => n.display).join(" · ")}</p>
      </div>
      <div className="space-y-2">
        {onBike && missingBikePhotos(me.documents).length > 0 && (
          <BigButton onClick={onBike}>
            <Camera className="size-5" /> Add photos of your motorbike
          </BigButton>
        )}
        <div className="grid grid-cols-2 gap-2">
          <a href={help} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-leaf/15 text-[15px] font-semibold text-leaf">
            <MessageCircle className="size-5" /> WhatsApp
          </a>
          <a href={`tel:+${WHATSAPP_NUMBER}`} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white/[0.06] text-[15px] font-semibold">
            <Phone className="size-5" /> Call us
          </a>
        </div>
        <BigButton variant="ghost" onClick={onRefresh}>
          Check again
        </BigButton>
      </div>
    </div>
  );
}

/** The real rider app: sign-up, application, then orders once approved. */
export function RiderLive() {
  const [view, setView] = useState<View>({ at: "loading" });
  const [me, setMe] = useState<RiderMe | null>(null);

  const refresh = useCallback(async () => {
    if (!riderToken.get()) return setView({ at: "welcome" });
    try {
      const fresh = await riderApi.me();
      setMe(fresh);
      setView((v) => (v.at === "loading" || v.at === "welcome" ? homeFor(fresh) : v));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        riderToken.clear();
        setMe(null);
        setView({ at: "welcome" });
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signedIn = (s: Session) => {
    riderToken.set(s.token);
    setMe(s.rider);
    setView(homeFor(s.rider));
  };

  const logOut = async () => {
    const ok = await confirmRide({
      title: "Log out?",
      text: "You won't get new orders on this phone until you log in again.",
      confirm: "Log out",
    });
    if (!ok) return;
    await riderApi.logout().catch(() => {});
    riderToken.clear();
    setMe(null);
    setView({ at: "welcome" });
  };

  const saved = (next: RiderMe) => {
    setMe(next);
    setView({ at: "home" });
  };

  switch (view.at) {
    case "loading":
      return (
        <div className="flex h-full items-center justify-center bg-r-app">
          <Loader2 className="size-8 animate-spin text-leaf" />
        </div>
      );
    case "welcome":
      return <Welcome onSignUp={() => setView({ at: "join" })} onLogin={() => setView({ at: "login" })} />;
    case "join":
      return (
        <PhoneStep
          onNext={() => {}}
          onBack={() => setView({ at: "welcome" })}
          onLogin={() => setView({ at: "login" })}
          onSubmit={async (v) => {
            try {
              const sent = await riderApi.register(v);
              setView({ at: "code", phone: v.phone, devCode: sent.devCode, purpose: "join" });
            } catch (e) {
              return message(e);
            }
          }}
        />
      );
    case "code":
      return (
        <CodeStep
          phone={view.phone}
          sampleCode={view.devCode}
          onNext={() => {}}
          onBack={() => setView({ at: view.purpose === "join" ? "join" : "login" })}
          onResend={async () => {
            await riderApi.requestCode(view.phone).catch(() => {});
          }}
          onVerify={async (code) => {
            try {
              const s = await riderApi.verify(view.phone, code);
              signedIn(s);
              // Logged in with a code because they forgot the password: choose a new one now.
              if (view.purpose === "login") setView({ at: "password" });
            } catch (e) {
              return message(e);
            }
          }}
        />
      );
    case "login":
      return (
        <Login
          onNext={() => {}}
          onBack={() => setView({ at: "welcome" })}
          onSignUp={() => setView({ at: "join" })}
          onLogin={async (phone, password) => {
            try {
              signedIn(await riderApi.login(phone, password));
            } catch (e) {
              return message(e);
            }
          }}
          onAskReset={async (phone) => {
            try {
              await riderApi.askReset(phone);
            } catch (e) {
              return message(e);
            }
          }}
          onUseCode={async (phone) => {
            try {
              const sent = await riderApi.requestCode(phone);
              setView({ at: "code", phone, devCode: sent.devCode, purpose: "login" });
            } catch (e) {
              return message(e);
            }
          }}
        />
      );
  }

  if (!me) return null;

  if (view.at === "password")
    return (
      <NewPassword
        intro={me.hasPassword ? "Choose your own password to keep your account safe." : "Choose a password so you can log in next time."}
        onDone={() => {}}
        onSave={async (password) => {
          try {
            const next = await riderApi.setPassword(password);
            setMe(next);
            setView(next.status === "applicant" && next.steps.length <= 1 ? { at: "thanks" } : { at: "home" });
          } catch (e) {
            return message(e);
          }
        }}
      />
    );

  if (view.at === "thanks") return <ThankYou onClose={() => setView({ at: "home" })} onNext={() => setView({ at: "home" })} />;

  if (view.at === "face") return <LiveFace onBack={() => setView({ at: "home" })} onSaved={saved} />;

  if (view.at === "step")
    return <LiveStepForm key={view.step} step={view.step} me={me} onBack={() => setView({ at: "home" })} onSaved={saved} />;

  // Riders added by the team, or riders after the terms change, accept the terms first.
  if (me.status !== "applicant" && !me.termsAccepted)
    return (
      <LiveTerms
        title="Parcela rider terms"
        intro="Please read and accept the rider terms before you continue."
        action="Accept and continue"
        onAccept={async () => {
          setMe(await riderApi.acceptTerms(RIDER_TERMS_VERSION).catch((e) => Promise.reject(new Error(message(e)))));
        }}
      />
    );

  if (view.at === "bike")
    return (
      <div className="h-full overflow-y-auto bg-r-app px-4 pb-10 pt-[max(0.9rem,env(safe-area-inset-top))] text-r-fg">
        <header className="relative flex h-11 items-center justify-center">
          <button
            type="button"
            onClick={() => setView({ at: "home" })}
            aria-label="Back"
            className="absolute left-0 flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <h1 className="text-[17px] font-semibold">Motorbike photos</h1>
        </header>
        <BikePhotosPanel me={me} onMe={setMe} />
      </div>
    );

  // Home depends on where the rider is in the process.
  const status = me.status;
  if (status === "applicant") {
    const done = me.steps as StepId[];
    const next = SIGNUP_STEPS.find((s) => !done.includes(s.id));
    const open = (id: StepId) => setView(id === "face" ? { at: "face" } : { at: "step", step: id });
    if (!next)
      return (
        <LiveTerms
          title="Ready to send"
          intro="Every step is done. Read the rider terms, tick the box and send. Parcela checks your documents, keeps them private and encrypted, and replies in 1 to 3 working days."
          action="Send my application"
          onAccept={async () => {
            if (!me.termsAccepted) await riderApi.acceptTerms(RIDER_TERMS_VERSION).catch((e) => Promise.reject(new Error(message(e))));
            setMe(await riderApi.submit().catch((e) => Promise.reject(new Error(message(e)))));
          }}
        />
      );
    return (
      <ApplicantHome
        rider={me}
        createdAt={me.createdAt}
        done={done}
        onContinue={() => open(next.id)}
        onOpen={open}
        onLogOut={logOut}
      />
    );
  }
  if (status === "pending")
    return (
      <StatusScreen
        icon={Clock}
        tone="bg-leaf/15 text-leaf"
        title="We're checking your application"
        text="This usually takes 1 to 3 working days. We'll call your guarantor, then call you about a short training. You'll get an SMS when you're approved."
        me={me}
        onLogOut={logOut}
        onRefresh={refresh}
        onBike={() => setView({ at: "bike" })}
      />
    );
  if (status === "rejected")
    return (
      <StatusScreen
        icon={XCircle}
        tone="bg-rose-500/15 text-rose-300"
        title="Application not approved"
        text="Sorry, we couldn't approve your application this time. Call us if you have questions."
        note={me.reviewNote}
        me={me}
        onLogOut={logOut}
        onRefresh={refresh}
      />
    );
  if (status === "paused" || status === "suspended")
    return (
      <StatusScreen
        icon={status === "paused" ? PauseCircle : ShieldAlert}
        tone="bg-amber-400/15 text-amber-300"
        title={status === "paused" ? "Your account is paused" : "Your account is suspended"}
        text="You can't take orders for now. Call Parcela to sort it out."
        note={me.reviewNote}
        me={me}
        onLogOut={logOut}
        onRefresh={refresh}
        onBike={() => setView({ at: "bike" })}
      />
    );
  return <LiveJobs me={me} onLogOut={logOut} onMe={setMe} />;
}
