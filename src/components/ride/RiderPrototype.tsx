"use client";

import { useState } from "react";
import { LayoutGrid, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ApplicantHome, CodeStep, Checklist, FaceCheck, Login, NewPassword, Pending, PhoneStep, StepForm, ThankYou, Welcome } from "@/components/ride/Onboarding";
import { RiderApp, type Scene } from "@/components/ride/RiderApp";
import { LockScreenPreview } from "@/components/ride/Alerts";
import { SIGNUP_STEPS, type PaymentType, type StepId } from "@/components/ride/mock";

type Flow =
  | { at: "welcome" | "lock" | "lock-live" | "phone" | "code" | "thanks" | "applicant" | "checklist" | "face" | "pending" | "login" | "new-password" | "first-face" }
  | { at: "step"; step: StepId }
  | { at: "app"; scene: Scene };

/** Every screen, for jumping straight to it while reviewing the design. */
const JUMPS: { group: string; items: [string, Flow][] }[] = [
  {
    group: "Joining",
    items: [
      ["Welcome", { at: "welcome" }],
      ["Registration form", { at: "phone" }],
      ["SMS code", { at: "code" }],
      ["Thank you screen", { at: "thanks" }],
      ["Dashboard, application not finished", { at: "applicant" }],
      ["Application steps", { at: "checklist" }],
      ["Ghana Card", { at: "step", step: "ghana-card" }],
      ["Motorbike papers", { at: "step", step: "bike" }],
      ["Guarantor", { at: "step", step: "guarantor" }],
      ["Face check", { at: "face" }],
      ["Waiting for approval", { at: "pending" }],
    ],
  },
  {
    group: "Signed up by Parcela",
    items: [
      ["Log in with SMS password", { at: "login" }],
      ["Choose a password", { at: "new-password" }],
    ],
  },
  {
    group: "Delivering",
    items: [
      ["Home, offline", { at: "app", scene: "home" }],
      ["Home, online", { at: "app", scene: "online" }],
      ["Locked phone: new order", { at: "lock" }],
      ["Locked phone: live delivery", { at: "lock-live" }],
      ["New order", { at: "app", scene: "incoming" }],
      ["Go to pickup", { at: "app", scene: "pickup" }],
      ["Directions to the shop", { at: "app", scene: "navigate" }],
      ["On the way", { at: "app", scene: "dropoff" }],
      ["At the door", { at: "app", scene: "arrived" }],
      ["Delivered", { at: "app", scene: "delivered" }],
    ],
  },
  {
    group: "Money and account",
    items: [
      ["Wallet", { at: "app", scene: "wallet" }],
      ["Wallet, cash owed", { at: "app", scene: "wallet-owed" }],
      ["Orders", { at: "app", scene: "orders" }],
      ["Notifications", { at: "app", scene: "notifications" }],
      ["Profile and documents", { at: "app", scene: "profile" }],
    ],
  },
];

const PAYMENTS: [PaymentType, string][] = [
  ["cash", "Cash"],
  ["momo", "MoMo on delivery"],
  ["prepaid", "Paid already"],
];

const same = (a: Flow, b: Flow) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Design preview of the rider app with sample data. On a phone it fills the
 * screen; on a computer it sits in a phone frame with a list of screens.
 */
export function RiderPrototype() {
  const [flow, setFlow] = useState<Flow>({ at: "welcome" });
  const [done, setDone] = useState<StepId[]>(["details"]);
  const [payment, setPayment] = useState<PaymentType>("cash");
  const [version, setVersion] = useState(0);
  const [menu, setMenu] = useState(false);

  const go = (f: Flow) => {
    setFlow(f);
    setVersion((v) => v + 1);
    setMenu(false);
  };

  const screen = (() => {
    switch (flow.at) {
      case "lock-live":
        return <LockScreenPreview live onOpen={() => go({ at: "app", scene: "navigate" })} />;
      case "lock":
        return <LockScreenPreview onOpen={() => go({ at: "app", scene: "incoming" })} />;
      case "welcome":
        return <Welcome onSignUp={() => go({ at: "phone" })} onLogin={() => go({ at: "login" })} />;
      case "phone":
        return <PhoneStep onBack={() => go({ at: "welcome" })} onLogin={() => go({ at: "login" })} onNext={() => go({ at: "code" })} />;
      case "code":
        return <CodeStep onBack={() => go({ at: "phone" })} onNext={() => go({ at: "thanks" })} />;
      case "thanks":
        return <ThankYou onClose={() => go({ at: "applicant" })} onNext={() => go({ at: "applicant" })} />;
      case "applicant":
        return (
          <ApplicantHome
            done={done}
            onContinue={() => go({ at: "checklist" })}
            onOpen={(step) => go(step === "face" ? { at: "face" } : { at: "step", step })}
            onLogOut={() => go({ at: "welcome" })}
          />
        );
      case "checklist":
        return (
          <Checklist
            done={done}
            onBack={() => go({ at: "applicant" })}
            onOpen={(step) => go(step === "face" ? { at: "face" } : { at: "step", step })}
            onSubmit={() => go({ at: "pending" })}
          />
        );
      case "step":
        return (
          <StepForm
            key={flow.step}
            step={flow.step}
            onBack={() => go({ at: "checklist" })}
            onDone={() => {
              setDone((d) => [...new Set([...d, flow.step])]);
              go({ at: "checklist" });
            }}
          />
        );
      case "face":
        return (
          <FaceCheck
            mode="signup"
            onBack={() => go({ at: "checklist" })}
            onDone={() => {
              setDone(SIGNUP_STEPS.map((s) => s.id));
              go({ at: "checklist" });
            }}
          />
        );
      case "pending":
        return <Pending onApproved={() => go({ at: "app", scene: "home" })} />;
      case "login":
        return <Login onBack={() => go({ at: "welcome" })} onSignUp={() => go({ at: "phone" })} onNext={() => go({ at: "new-password" })} />;
      case "new-password":
        return <NewPassword onDone={() => go({ at: "first-face" })} />;
      case "first-face":
        return <FaceCheck mode="signup" onBack={() => go({ at: "new-password" })} onDone={() => go({ at: "pending" })} />;
      case "app":
        return <RiderApp key={`${version}-${payment}`} start={flow.scene} payment={payment} onLogOut={() => go({ at: "welcome" })} />;
    }
  })();

  const list = (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">How the customer pays</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PAYMENTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPayment(id);
                setVersion((v) => v + 1);
              }}
              className={cn("rounded-full px-3 py-1.5 text-sm font-semibold ring-1", payment === id ? "bg-ink text-white ring-ink" : "bg-white ring-ink/15")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {JUMPS.map(({ group, items }) => (
        <div key={group}>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">{group}</p>
          <ul className="mt-1.5 space-y-0.5">
            {items.map(([label, f]) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => go(f)}
                  className={cn("w-full rounded-xl px-3 py-2 text-left text-[15px]", same(f, flow) ? "bg-ink font-semibold text-white" : "hover:bg-ink/5")}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-dvh items-stretch justify-center gap-10 sm:items-center sm:p-6">
      <aside className="hidden max-h-[calc(100dvh-3rem)] w-64 shrink-0 overflow-y-auto text-ink lg:block">
        <p className="font-display text-xl font-bold">Rider app</p>
        <p className="mb-5 mt-1 text-sm text-ink/60">Design preview with sample data. Nothing is saved.</p>
        {list}
      </aside>

      {/* The phone: full screen on a phone, a framed 390×844 screen on a computer. */}
      <div className="relative h-dvh w-full overflow-hidden bg-r-app sm:h-[min(844px,calc(100dvh-3rem))] sm:w-[390px] sm:rounded-[44px] sm:shadow-[0_30px_80px_rgb(19_63_62/0.25)] sm:ring-[10px] sm:ring-ink">
        <div key={version} className="h-full animate-[ride-in_.28s_ease-out]">
          {screen}
        </div>

        <button
          type="button"
          onClick={() => setMenu(true)}
          className="ride-keep-dark absolute bottom-24 right-3 z-40 flex size-11 items-center justify-center rounded-full bg-ink/80 text-white shadow-lg backdrop-blur lg:hidden"
          aria-label="All screens"
        >
          <LayoutGrid className="size-5" />
        </button>
        {menu && (
          <div className="absolute inset-0 z-50 overflow-y-auto bg-[#f3f6f4] p-4 text-ink lg:hidden">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-xl font-bold">All screens</p>
              <button type="button" onClick={() => setMenu(false)} aria-label="Close" className="flex size-11 items-center justify-center rounded-full bg-white">
                <X className="size-5" />
              </button>
            </div>
            {list}
          </div>
        )}
      </div>
    </div>
  );
}
