"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  Power,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  UserRound,
} from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { usePlatformSession, useSetPlatformSession } from "@/components/platform/PlatformShell";
import {
  changePlatformPasswordApi,
  createPlatformTeamMemberApi,
  listPlatformTeamApi,
  resetPlatformTeamPasswordApi,
  setPlatformTeamActiveApi,
  updatePlatformAccountApi,
  type PlatformTeamMember,
  type TeamLoginResult,
} from "@/lib/platform-api";
import { validateNewPlatformPassword } from "@/lib/platform-auth";
import { formatPlatformWhenRelative } from "@/lib/platform-demo";
import { showConfirmDialog, showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

const field =
  "font-body h-11 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)] focus:bg-white";
const label = "font-display mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500";
const primaryBtn =
  "font-display inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1f7a6c] px-4 text-sm font-bold text-white hover:bg-[#133f3e] disabled:opacity-60";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

function waLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("233") ? digits : digits.startsWith("0") ? `233${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

function loginMessage(member: PlatformTeamMember, tempPassword: string) {
  const origin = typeof window === "undefined" ? "https://www.useparcela.com" : window.location.origin;
  return `Hello ${member.displayName.split(" ")[0]}, your Parcela platform login is ready.\n\nSign in: ${origin}/platform/login${member.phone ? `?phone=${member.phone.replace(/\s/g, "")}` : ""}\nWith: ${
    member.phone ?? member.loginEmail
  }\nTemporary password: ${tempPassword}\n\nYou'll choose your own password straight away.`;
}

/* ------------------------------ Your account ------------------------------ */

function AccountCard() {
  const session = usePlatformSession();
  const setSession = useSetPlatformSession();
  const me = session.admin;
  const loginEmail = me.email.includes("@") ? me.email : "";
  const [profile, setProfile] = useState({ displayName: me.displayName, phone: me.phone ?? "", email: loginEmail });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState<"profile" | "password" | null>(null);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy("profile");
    try {
      setSession(
        await updatePlatformAccountApi({
          displayName: profile.displayName.trim(),
          phone: profile.phone.trim(),
          email: profile.email.trim(),
        }),
      );
      await showSuccessAlert({ title: "Saved", text: "You can sign in with your phone number or email." });
    } catch (err) {
      await showValidationAlert({ title: "Not saved", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(null);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    const problem = !pw.current ? "Enter your current password." : validateNewPlatformPassword(pw.next, pw.confirm);
    if (problem) {
      await showValidationAlert({ title: "Check your password", text: problem });
      return;
    }
    setBusy("password");
    try {
      setSession(await changePlatformPasswordApi(pw.current, pw.next));
      setPw({ current: "", next: "", confirm: "" });
      await showSuccessAlert({ title: "Password changed", text: "Use your new password next time you sign in." });
    } catch (err) {
      await showValidationAlert({ title: "Password not changed", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={(e) => void saveProfile(e)} className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="font-display flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#dcf3d9] text-sm font-bold text-[#1f7a6c]">
            {initials(me.displayName)}
          </span>
          <div className="min-w-0">
            <p className="font-display truncate text-base font-bold text-stone-900">Your account</p>
            <p className="font-body text-xs text-stone-500">
              {me.role === "owner" ? "Owner: you manage team logins" : "Team member"}
            </p>
          </div>
        </div>
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className={label}>Name</span>
            <input
              value={profile.displayName}
              onChange={(e) => setProfile((p) => ({ ...p, displayName: e.target.value }))}
              className={field}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={label}>Sign-in phone</span>
              <input
                value={profile.phone}
                onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                inputMode="tel"
                placeholder="024 123 4567"
                className={field}
              />
            </label>
            <label className="block">
              <span className={label}>Sign-in email</span>
              <input
                value={profile.email}
                onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                inputMode="email"
                placeholder="Optional"
                className={field}
              />
            </label>
          </div>
        </div>
        <button type="submit" disabled={busy !== null} className={cn(primaryBtn, "mt-4 w-full sm:w-auto")}>
          {busy === "profile" && <Loader2 className="size-4 animate-spin" />}
          Save details
        </button>
      </form>

      <form onSubmit={(e) => void savePassword(e)} className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-stone-100 text-stone-700">
            <KeyRound className="size-5" />
          </span>
          <div>
            <p className="font-display text-base font-bold text-stone-900">Change password</p>
            <p className="font-body text-xs text-stone-500">8+ characters, with letters and numbers.</p>
          </div>
        </div>
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className={label}>Current password</span>
            <input
              type="password"
              value={pw.current}
              onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))}
              autoComplete="current-password"
              className={field}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={label}>New password</span>
              <input
                type="password"
                value={pw.next}
                onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))}
                autoComplete="new-password"
                className={field}
              />
            </label>
            <label className="block">
              <span className={label}>New password again</span>
              <input
                type="password"
                value={pw.confirm}
                onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
                autoComplete="new-password"
                className={field}
              />
            </label>
          </div>
        </div>
        <button type="submit" disabled={busy !== null} className={cn(primaryBtn, "mt-4 w-full sm:w-auto")}>
          {busy === "password" && <Loader2 className="size-4 animate-spin" />}
          Change password
        </button>
      </form>
    </section>
  );
}

/* ------------------------------ Team logins ------------------------------ */

function AddLoginModal({ onClose, onCreated }: { onClose: () => void; onCreated: (r: TeamLoginResult) => void }) {
  const [form, setForm] = useState({ displayName: "", phone: "", email: "", sendSms: true });
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.displayName.trim().length < 2) {
      await showValidationAlert({ title: "Add their name", text: "So everyone knows who did what." });
      return;
    }
    if (!form.phone.trim() && !form.email.trim()) {
      await showValidationAlert({ title: "How will they sign in?", text: "Add their phone number, an email, or both." });
      return;
    }
    setSaving(true);
    try {
      onCreated(
        await createPlatformTeamMemberApi({
          displayName: form.displayName.trim(),
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          sendSms: Boolean(form.phone.trim()) && form.sendSms,
        }),
      );
    } catch (err) {
      await showValidationAlert({ title: "Login not added", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow="Team"
      title="Add a login"
      subtitle="They get a temporary password and choose their own when they first sign in."
      leading={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <UserPlus className="size-5" />
        </span>
      }
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="font-display h-11 rounded-xl border border-stone-200 bg-white px-4 text-sm font-bold text-stone-700"
          >
            Cancel
          </button>
          <button type="submit" form="add-login-form" disabled={saving} className={primaryBtn}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Create login
          </button>
        </div>
      }
    >
      <form id="add-login-form" onSubmit={(e) => void submit(e)} className="space-y-3">
        <label className="block">
          <span className={label}>Name</span>
          <input
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
            placeholder="e.g. Abena Owusu"
            className={field}
          />
        </label>
        <label className="block">
          <span className={label}>Phone number (to sign in)</span>
          <input
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            inputMode="tel"
            placeholder="024 123 4567"
            className={field}
          />
        </label>
        <label className="block">
          <span className={label}>Email (optional)</span>
          <input
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            inputMode="email"
            placeholder="They can sign in with this too"
            className={field}
          />
        </label>
        {form.phone.trim() && (
          <label className="font-body flex items-start gap-2.5 rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.sendSms}
              onChange={(e) => setForm((f) => ({ ...f, sendSms: e.target.checked }))}
              className="mt-0.5 size-4 accent-[#1f7a6c]"
            />
            Text the login details to their phone (when SMS is switched on). You can also send them on WhatsApp next.
          </label>
        )}
      </form>
    </PlatformModalShell>
  );
}

/** Shown once after creating a login or resetting a password. */
function LoginReadyModal({ result, onClose }: { result: TeamLoginResult; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const { member, tempPassword, smsSent } = result;
  const message = loginMessage(member, tempPassword);
  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow="Login ready"
      title={member.displayName}
      subtitle="Send these details to them. The temporary password is shown only now."
      leading={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <ShieldCheck className="size-5" />
        </span>
      }
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          {member.phone && (
            <a
              href={waLink(member.phone, message)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-display inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 text-sm font-bold text-white"
            >
              <MessageCircle className="size-4" /> Send on WhatsApp
            </a>
          )}
          <button type="button" onClick={onClose} className={primaryBtn}>
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200">
          <p className={label}>Sign in with</p>
          <p className="font-display text-base font-bold text-stone-900">{member.phone ?? member.loginEmail}</p>
          {member.phone && member.loginEmail && (
            <p className="font-body text-xs text-stone-500">or {member.loginEmail}</p>
          )}
          <p className={cn(label, "mt-3")}>Temporary password</p>
          <div className="flex items-center gap-2">
            <code className="font-display flex-1 rounded-xl bg-white px-3 py-2.5 text-lg font-bold tracking-wider text-stone-900 ring-1 ring-stone-200">
              {tempPassword}
            </code>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(message).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                })
              }
              className="font-display inline-flex h-11 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-stone-700"
            >
              {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy all"}
            </button>
          </div>
        </div>
        <p className="font-body text-xs leading-relaxed text-stone-500">
          {smsSent
            ? "We also texted these details to their phone."
            : "Nothing was texted. Send the details on WhatsApp, or read them out."}{" "}
          When they sign in, they must choose their own password before they can see anything.
        </p>
      </div>
    </PlatformModalShell>
  );
}

function MemberStatus({ member }: { member: PlatformTeamMember }) {
  const [text, tone] = !member.active
    ? ["Turned off", "bg-rose-50 text-rose-700 ring-rose-200"]
    : member.mustChangePassword
      ? [member.lastLoginAt ? "Must set a new password" : "Waiting for first sign-in", "bg-amber-50 text-amber-800 ring-amber-200"]
      : ["Active", "bg-emerald-50 text-emerald-800 ring-emerald-200"];
  return (
    <span className={cn("font-display whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ring-1", tone)}>
      {text}
    </span>
  );
}

function TeamSection() {
  const me = usePlatformSession().admin;
  const isOwner = me.role === "owner";
  const [team, setTeam] = useState<PlatformTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [ready, setReady] = useState<TeamLoginResult | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTeam(await listPlatformTeamApi());
    } catch {
      /* the list just stays as it was */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (m: PlatformTeamMember) => setTeam((list) => list.map((x) => (x.id === m.id ? m : x)));

  async function reset(member: PlatformTeamMember) {
    const ok = await showConfirmDialog({
      title: `New temporary password for ${member.displayName}?`,
      text: "Their current password stops working. They choose a new one when they sign in.",
      confirmText: "Reset password",
    });
    if (!ok) return;
    setBusyId(member.id);
    try {
      const result = await resetPlatformTeamPasswordApi(member.id, Boolean(member.phone));
      replace(result.member);
      setReady(result);
    } catch (err) {
      await showValidationAlert({ title: "Not reset", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(member: PlatformTeamMember) {
    if (member.active) {
      const ok = await showConfirmDialog({
        title: `Turn off ${member.displayName}'s login?`,
        text: "They are signed out and can't sign in until you turn it back on.",
        confirmText: "Turn off",
        icon: "warning",
      });
      if (!ok) return;
    }
    setBusyId(member.id);
    try {
      replace(await setPlatformTeamActiveApi(member.id, !member.active));
    } catch (err) {
      await showValidationAlert({ title: "Not changed", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-4 py-3.5 sm:px-5">
        <div>
          <p className="font-display text-base font-bold text-stone-900">Team logins</p>
          <p className="font-body text-xs text-stone-500">Everyone who can sign in to this platform.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="flex size-10 items-center justify-center rounded-xl border border-stone-200 text-stone-600"
            aria-label="Refresh"
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          </button>
          {isOwner && (
            <button type="button" onClick={() => setAdding(true)} className={cn(primaryBtn, "h-10")}>
              <UserPlus className="size-4" /> Add login
            </button>
          )}
        </div>
      </div>

      <ul className="divide-y divide-stone-100">
        {team.map((m) => {
          const self = m.id === me.id;
          const manageable = isOwner && !self && m.role !== "owner";
          return (
            <li key={m.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={cn(
                    "font-display flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold",
                    m.active ? "bg-[#dcf3d9] text-[#1f7a6c]" : "bg-stone-100 text-stone-400",
                  )}
                >
                  {initials(m.displayName)}
                </span>
                <div className="min-w-0">
                  <p className="font-display flex flex-wrap items-center gap-1.5 text-sm font-bold text-stone-900">
                    <span className="truncate">{m.displayName}</span>
                    {self && <span className="font-body text-xs font-normal text-stone-400">(you)</span>}
                    {m.role === "owner" && (
                      <span className="font-display rounded-md bg-stone-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                        Owner
                      </span>
                    )}
                    <MemberStatus member={m} />
                  </p>
                  <p className="font-body truncate text-xs text-stone-500">
                    {[m.phone, m.loginEmail].filter(Boolean).join(" · ")}
                  </p>
                  <p className="font-body text-[11px] text-stone-400">
                    {m.lastLoginAt ? `Last signed in ${formatPlatformWhenRelative(m.lastLoginAt)}` : "Never signed in"}
                  </p>
                </div>
              </div>
              {manageable && (
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <button
                    type="button"
                    disabled={busyId === m.id || !m.active}
                    onClick={() => void reset(m)}
                    className="font-display inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-stone-700 disabled:opacity-50"
                  >
                    <KeyRound className="size-3.5" /> Reset password
                  </button>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => void toggle(m)}
                    className={cn(
                      "font-display inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-50",
                      m.active ? "border-rose-200 bg-white text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800",
                    )}
                  >
                    <Power className="size-3.5" /> {m.active ? "Turn off" : "Turn on"}
                  </button>
                </div>
              )}
            </li>
          );
        })}
        {!loading && team.length === 0 && (
          <li className="font-body px-5 py-8 text-center text-sm text-stone-500">No logins yet.</li>
        )}
      </ul>

      {!isOwner && (
        <p className="font-body border-t border-stone-100 px-5 py-3 text-xs text-stone-500">
          Only the owner can add logins or reset passwords.
        </p>
      )}

      {adding && (
        <AddLoginModal
          onClose={() => setAdding(false)}
          onCreated={(result) => {
            setAdding(false);
            setTeam((list) => [...list, result.member]);
            setReady(result);
          }}
        />
      )}
      {ready && <LoginReadyModal result={ready} onClose={() => setReady(null)} />}
    </section>
  );
}

/** Your own login (name, phone, password) and the team's logins. */
export function PlatformTeamView() {
  return (
    <main className="operator-portal-main space-y-4 sm:space-y-6">
      <div>
        <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">
          Record
        </p>
        <h1 className="font-display mt-1 hidden text-2xl font-bold tracking-tight text-stone-900 md:block">
          Team &amp; account
        </h1>
        <p className="font-body mt-1.5 hidden max-w-2xl text-sm text-stone-600 md:block">
          Sign in with your phone number or email. New team logins get a temporary password and must choose their own
          on first sign-in.
        </p>
      </div>
      <AccountCard />
      <TeamSection />
      <p className="font-body flex items-center gap-1.5 text-xs text-stone-400">
        <UserRound className="size-3.5" /> Passwords are stored hashed. Nobody, not even the owner, can see them.
      </p>
    </main>
  );
}
