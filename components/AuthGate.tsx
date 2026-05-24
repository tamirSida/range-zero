"use client";

import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";

import { getAuth } from "@/lib/firebase";

/**
 * Gates the whole app behind Firebase Auth. Anyone signed in is treated as
 * an admin — no roles, no Firestore-side user records. firestore.rules
 * enforces "must be signed in" for any read/write of sessions.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => onAuthStateChanged(getAuth(), setUser), []);

  async function handleSignIn() {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(getAuth(), new GoogleAuthProvider());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSigningIn(false);
    }
  }

  if (user === undefined) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center p-6">
        <p className="text-sm text-zinc-500">Checking sign-in…</p>
      </main>
    );
  }

  if (user === null) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Zeroing</h1>
          <p className="text-sm text-zinc-500">
            Sign in to use the app.
          </p>
        </header>
        <button
          type="button"
          onClick={handleSignIn}
          disabled={signingIn}
          className="rounded bg-black px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {signingIn ? "Opening Google…" : "Sign in with Google"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </main>
    );
  }

  return (
    <>
      <SignedInBar user={user} />
      {children}
    </>
  );
}

function SignedInBar({ user }: { user: User }) {
  async function handleSignOut() {
    await signOut(getAuth());
  }
  const label = user.displayName ?? user.email ?? "signed in";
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
