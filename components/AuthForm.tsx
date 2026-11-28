"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { auth, firstName, useSession } from "@/lib/auth";
import { WalletButton } from "@/components/WalletButton";
import { GuestBook, type GuestDoodles, type GuestLine, type PenTarget, type WriterPose } from "@/components/GuestBook";
import { STAMPS_FOR_REWARD, passportNumber } from "@/lib/passport";
import { passportActions, usePassport } from "@/lib/store";

type Mode = "login" | "signup";
type Field = "name" | "email" | "password" | "birthday";
type Errors = Partial<Record<Field | "form", string>>;
type Phase = "idle" | "signin" | "signup";
type Live = "name" | "email" | "password" | null;

const noSubscription = () => () => {};
const reducedMotion = {
  subscribe: (listener: () => void) => {
    const list = window.matchMedia("(prefers-reduced-motion: reduce)");
    list.addEventListener("change", listener);
    return () => list.removeEventListener("change", listener);
  },
  get: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};
/** where to go after signing in: a same-site ?next= path, else the passport */
const nextTarget = () => {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return /^\/(?!\/)/.test(next) ? next : "/passport/";
};
/** bring the guest book into view for the sequence, if it has scrolled away */
const reveal = (reduced: boolean) => {
  const stage = document.querySelector(".gb-stage");
  if (!stage) return;
  const box = stage.getBoundingClientRect();
  if (box.top < 0) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
};
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
/** "28 November 2026" */
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
};
/** one handwritten character every this many ms, for scripted lines */
const HAND_MS = 60;

/**
 * Sign in / Create account: "Le Bon Guest Book". The open notebook (GuestBook) sits in the centre, S1
 * writing at its right; under it the form: the heading, the two tabs, the fields and the button. The form
 * works at once; nothing waits on an animation.
 *  - As the name or email is typed, each character is written on the right page in the handwriting
 *    font, the pen moving to the next glyph. Passwords are never written: while one is typed S1 pauses
 *    and doodles a small padlock in the margin (once).
 *  - Sign in (2.4s, a tap skips): S1 underlines the email, writes "Welcome back" and a tiny cup, turns the
 *    page, then /passport (or a same-site ?next=). A wrong password: the line is scribbled out and "try
 *    again" written under it, with the plain error message; the fields keep their values.
 *  - Create account (about 3s, a tap skips): S1 turns to a fresh page, writes the name, then "Member
 *    since {date}", signs with a flourish and draws the member's Le Bon Seal (lib/seal.ts) in ink; then
 *    the wallet step. The first stamp is recorded in the store (/passport shows 1 / 8).
 * Plain timers and CSS. Reduced motion: the text appears at once, no pen travel. All auth goes through
 * lib/auth.
 */
type Script = { lines: GuestLine[]; doodles: GuestDoodles; pen: PenTarget; pose: WriterPose };

export function AuthForm({ mode: initialMode }: { mode: Mode }) {
  const uid = useId();
  const router = useRouter();
  const session = useSession();
  const passport = usePassport();
  const reduced = useSyncExternalStore(reducedMotion.subscribe, reducedMotion.get, () => false);
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [values, setValues] = useState({ name: "", email: "", password: "", birthday: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [welcome, setWelcome] = useState(false);
  // the guest book: which field is being written, the padlock (once), a sequence's own page
  const [live, setLive] = useState<Live>(null);
  const [padlock, setPadlock] = useState(false);
  const [script, setScript] = useState<Script | null>(null);
  const [turn, setTurn] = useState(0);
  const timers = useRef<number[]>([]);
  const finish = useRef<() => void>(() => {});
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));

  const typedName = values.name.trim();


  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setScript(null);
    window.history.replaceState(null, "", next === "signup" ? "/signup/" : "/login/");
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (mode === "signup" && values.name.trim().length < 2) next.name = "Please tell us your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address.";
    if (values.password.length < 8) next.password = "Use at least 8 characters.";
    return next;
  };

  const fail = (found: Errors) => {
    setErrors(found);
    setShake((n) => n + 1);
    // the line is scribbled out, and "try again" written under it
    const key = mode === "signup" ? "name" : "email";
    const text = mode === "signup" ? values.name : values.email;
    const base: GuestLine[] =
      mode === "signup"
        ? [
            { key: "name", text: values.name, row: 0 },
            { key: "email", text: values.email, row: 1 },
          ]
        : [{ key: "email", text: values.email, row: 0 }];
    const marked = base.map((line) => (line.key === key && text ? { ...line, mark: "scribble" as const } : line));
    const row = base.length;
    const write = (n: number, pen: PenTarget) => setScript({ lines: [...marked, { key: "again", text: "try again".slice(0, n), row }], doodles: { padlock }, pen, pose: "write" });
    if (reduced) return write(9, null);
    write(0, { doodle: "scribble" });
    for (let n = 1; n <= 9; n++) later(260 + n * HAND_MS, () => write(n, { line: "again" }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || phase !== "idle") return;
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    const found = validate();
    if (Object.keys(found).length > 0) return fail(found);
    setBusy(true);
    const result = mode === "signup" ? await auth.signUp(values.name, values.email, values.password) : await auth.signIn(values.email, values.password);
    if (result.ok && mode === "signup" && values.birthday) await auth.updateProfile({ birthday: values.birthday });
    if (!result.ok) {
      setBusy(false);
      return fail({ form: result.error });
    }
    setErrors({});
    reveal(reduced);
    const stop = () => timers.current.forEach((id) => window.clearTimeout(id));
    stop();
    setLive(null);

    if (mode === "login") {
      const go = () => router.push(nextTarget());
      setPhase("signin");
      setBusy(false);
      const email: GuestLine = { key: "email", text: values.email, row: 0, mark: "underline" };
      const hello = (n: number): GuestLine => ({ key: "hello", text: "Welcome back".slice(0, n), row: 2 });
      const final: Script = { lines: [email, hello(12)], doodles: { cup: true }, pen: null, pose: "write" };
      finish.current = () => {
        stop();
        setScript(final);
        go();
      };
      if (reduced) {
        setScript(final);
        later(900, go);
        return;
      }
      // 0.00 the email is underlined · 0.35 "Welcome back", letter by letter · 1.15 a tiny cup
      // 1.65 the page turns · 2.40 on
      setScript({ lines: [email], doodles: {}, pen: { doodle: "underline" }, pose: "write" });
      for (let n = 1; n <= 12; n++) later(350 + n * HAND_MS, () => setScript({ lines: [email, hello(n)], doodles: {}, pen: { line: "hello" }, pose: "write" }));
      later(1150, () => setScript({ ...final, pen: { doodle: "cup" } }));
      later(1650, () => {
        setScript({ lines: [], doodles: {}, pen: null, pose: "turn" });
        setTurn((n) => n + 1);
      });
      later(2400, go);
      return;
    }

    // a new member: the first stamp is on us (/passport reads 1 / 8 from the store)
    passportActions.stamp("Welcome");
    setPhase("signup");
    setBusy(false);
    const name = values.name.trim();
    const since = `Member since ${longDate(todayIso())}`;
    const nameLine = (n: number): GuestLine => ({ key: "member", text: name.slice(0, n), row: 0 });
    const sinceLine = (n: number): GuestLine => ({ key: "since", text: since.slice(0, n), row: 1, size: "small" });
    const signed: Script = { lines: [nameLine(name.length), sinceLine(since.length)], doodles: { flourish: true, seal: name }, pen: null, pose: "write" };
    const end = () => {
      setScript(signed);
      setWelcome(true);
    };
    finish.current = () => {
      stop();
      end();
    };
    setTurn((n) => n + 1);
    if (reduced) {
      setScript(signed);
      later(700, end);
      return;
    }
    // 0.00 a fresh page · 0.75 the name · "Member since …" · a flourish · the seal, in ink · the wallet step
    setScript({ lines: [], doodles: {}, pen: null, pose: "turn" });
    let t = 750;
    for (let n = 1; n <= name.length; n++) later(t + n * HAND_MS, () => setScript({ lines: [nameLine(n)], doodles: {}, pen: { line: "member" }, pose: "write" }));
    t += name.length * HAND_MS + 150;
    const step = Math.max(18, Math.round(700 / since.length));
    for (let n = 1; n <= since.length; n++) later(t + n * step, () => setScript({ lines: [nameLine(name.length), sinceLine(n)], doodles: {}, pen: { line: "since" }, pose: "write" }));
    t += since.length * step + 150;
    later(t, () => setScript({ lines: signed.lines, doodles: { flourish: true }, pen: { doodle: "flourish" }, pose: "write" }));
    later(t + 450, () => setScript({ ...signed, pen: { doodle: "seal" } }));
    later(t + 1500, end);
  };

  /* during a sequence, a tap or click anywhere skips to its end */
  useEffect(() => {
    if (phase === "idle") return;
    const skip = () => finish.current();
    const arm = window.setTimeout(() => window.addEventListener("pointerdown", skip, { once: true }), 0);
    return () => {
      window.clearTimeout(arm);
      window.removeEventListener("pointerdown", skip);
    };
  }, [phase]);

  // already signed in (and not in the middle of a sign-in): their passport, shut, their seal on it
  if (session && !busy && phase === "idle") {
    return (
      <div className="login-grid">
        <GuestBook
          still
          pen={null}
          lines={[
            { key: "member", text: session.name, row: 0 },
            ...(session.since ? [{ key: "since", text: `Member since ${longDate(session.since)}`, row: 1, size: "small" as const }] : []),
          ]}
          doodles={{ seal: session.name, flourish: true }}
        />
        <div className="login-form" data-testid="account-panel">
          <h1 className="pg-h1">Hello, {firstName(session.name)}.</h1>
          <p className="pg-line mt-3">You&rsquo;re signed in as {session.email}.</p>
          <div className="login-wallet">
            <WalletButton member={{ name: session.name, stamps: passport.stamps, target: STAMPS_FOR_REWARD, number: passportNumber(session.name, todayIso()) }} />
          </div>
          <div className="login-actions">
            <Link href="/passport/" className="pill pill-ink">
              Open your Passport
            </Link>
            <Link href="/account/" className="pill pill-ghost">
              Your account
            </Link>
            <button type="button" className="pill pill-ghost" onClick={() => void auth.signOut()} data-testid="log-out">
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const field = (key: Field, label: string, type: string, autoComplete: string) => (
    <div>
      <label className="uline">
        <input
          name={key}
          type={type}
          value={values[key]}
          placeholder=" "
          autoComplete={autoComplete}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={errors[key] ? `${uid}-${key}-error` : undefined}
          onChange={(e) => {
            setValues({ ...values, [key]: e.target.value });
            if (key !== "birthday") setLive(key);
            if (key === "password" && e.target.value) setPadlock(true);
            // typing again clears a scribbled-out try
            if (phase === "idle" && script) {
              timers.current.forEach((id) => window.clearTimeout(id));
              setScript(null);
            }
          }}
          onFocus={key !== "birthday" ? () => setLive(key) : undefined}
          data-testid={`login-${key}`}
        />
        <span>{label}</span>
      </label>
      {errors[key] && (
        <p id={`${uid}-${key}-error`} className="login-error" data-testid={`error-${key}`}>
          {errors[key]}
        </p>
      )}
    </div>
  );

  /* the guest book follows the form: the name and the email are written as they are typed (never the
     password); a sequence writes its own page */
  const signup = mode === "signup";
  const done = phase !== "idle";
  const typedLines: GuestLine[] = signup
    ? [
        { key: "name", text: values.name, row: 0 },
        { key: "email", text: values.email, row: 1 },
      ]
    : [{ key: "email", text: values.email, row: 0 }];
  const book: Script = script ?? {
    lines: typedLines,
    doodles: { padlock },
    pen: live === "password" ? { doodle: "padlock" } : live ? { line: live } : null,
    pose: live === "password" ? "pause" : "write",
  };
  const member = done ? (session?.name ?? typedName) : "";
  const status =
    phase === "signin"
      ? `Signed in. Welcome back, ${firstName(member)}.`
      : phase === "signup"
        ? `You're in the book. Welcome, ${firstName(member)}.`
        : shake
          ? "Please check your details."
          : "";

  const welcomed = welcome && signup && session;
  return (
    <div className="login-grid">
      <GuestBook lines={book.lines} doodles={book.doodles} pen={book.pen} pose={book.pose} turn={turn} still={reduced} shake={shake} />
      <p className="sr-only" role="status" data-testid="login-status">
        {status}
      </p>
      <div className="login-form">
        {welcomed ? (
          /* a new member: the passport is made, the wallet badge is here, then on to the passport */
          <div className="login-welcome" data-testid="signup-welcome" role="status">
            <h1 className="pg-h1">Welcome, {firstName(session.name)}.</h1>
            <p className="pg-line mt-3">Your first stamp is on us. Keep your passport on your phone, or open it now.</p>
            <div className="login-wallet">
              <WalletButton member={{ name: session.name, stamps: passport.stamps, target: STAMPS_FOR_REWARD, number: passportNumber(session.name, todayIso()) }} />
            </div>
            <div className="login-actions">
              <Link href="/passport/" className="pill pill-ink" data-testid="signup-continue">
                Open your Passport
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className="pg-h1">{signup ? "Create your passport." : "Welcome back."}</h1>
            <div className="login-tabs" role="tablist" aria-label="Sign in or create an account">
              <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => switchMode("login")} data-testid="tab-login">
                Sign in
              </button>
              <button type="button" role="tab" aria-selected={signup} onClick={() => switchMode("signup")} data-testid="tab-signup">
                Create account
              </button>
            </div>
            <form className="login-fields" onSubmit={submit} noValidate data-testid={`${mode}-form`} data-ready={hydrated || undefined}>
              {signup && field("name", "Your name", "text", "name")}
              {field("email", "Email", "email", "email")}
              {field("password", "Password", "password", signup ? "new-password" : "current-password")}
              {signup && field("birthday", "Birthday (optional)", "date", "bday")}
              {errors.form && (
                <p className="login-error" role="alert" data-testid="error-form">
                  {errors.form}
                </p>
              )}
              <button type="submit" className="pill pill-ink login-submit" disabled={busy || done} data-pressed={busy || done || undefined} data-testid={`${mode}-submit`}>
                {signup ? "Create account" : "Sign in"}
              </button>
              <p className="demo-note">Demo account: saved in this browser only. Don&rsquo;t reuse a real password.</p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
