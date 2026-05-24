"use client";

import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";

import { getAuth } from "@/lib/firebase";

/**
 * Gates the whole app behind Firebase Auth. Anyone signed in is treated as
 * an admin — no roles, no Firestore-side user records. firestore.rules
 * enforces "must be signed in" for any read/write of sessions.
 *
 * Admin accounts are provisioned in the Firebase Console (Authentication →
 * Users → Add user). No sign-up form here intentionally — keeps the gate
 * simple and prevents random users from creating accounts.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(getAuth(), setUser), []);

  if (user === undefined) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center p-6">
        <p className="text-sm text-zinc-500">Checking sign-in…</p>
      </main>
    );
  }

  if (user === null) {
    return <SignInForm />;
  }

  return (
    <>
      <SignedInBar user={user} />
      {children}
    </>
  );
}

function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithEmailAndPassword(getAuth(), email.trim(), password);
    } catch (e) {
      setError(humanizeAuthError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Zeroing</h1>
        <p className="text-sm text-zinc-500">Sign in to continue.</p>
      </header>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded border border-zinc-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded border border-zinc-300 px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !email || !password}
          className="rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
      <p className="text-xs text-zinc-500">
        Accounts are provisioned by the admin in the Firebase console.
      </p>
    </main>
  );
}

function SignedInBar({ user }: { user: User }) {
  async function handleSignOut() {
    await signOut(getAuth());
  }
  const label = user.email ?? user.displayName ?? "signed in";
  return (
    <div className="flex items-center justify-end gap-3 border-b border-zinc-200 bg-white px-4 py-2 text-xs">
      <span className="truncate text-zinc-600" title={label}>
        {label}
      </span>
      <button
        type="button"
        onClick={handleSignOut}
        className="text-zinc-500 underline"
      >
        Sign out
      </button>
    </div>
  );
}

function humanizeAuthError(e: unknown): string {
  const code =
    typeof e === "object" && e !== null && "code" in e
      ? String((e as { code: unknown }).code)
      : "";
  switch (code) {
    case "auth/invalid-email":
      return "That email address isn't valid.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Email or password is incorrect.";
    case "auth/too-many-requests":
      return "Too many attempts. Try again in a minute.";
    case "auth/network-request-failed":
      return "Network error — check your connection.";
    default:
      return e instanceof Error ? e.message : String(e);
  }
}
