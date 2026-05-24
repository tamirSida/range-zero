"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";

import { getSession } from "@/lib/sessions";
import type { Session } from "@/lib/cv/types";

export default function SessionPage(props: PageProps<"/sessions/[id]">) {
  const { id } = use(props.params);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSession(id)
      .then(setSession)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  if (error) {
    return (
      <main className="mx-auto w-full max-w-md p-6">
        <p className="text-sm text-red-600">{error}</p>
      </main>
    );
  }
  if (session === undefined) {
    return (
      <main className="mx-auto w-full max-w-md p-6">
        <p className="text-sm text-zinc-500">Loading…</p>
      </main>
    );
  }
  if (session === null) {
    return (
      <main className="mx-auto w-full max-w-md p-6">
        <p className="text-sm text-zinc-500">Session not found.</p>
        <Link className="text-sm underline" href="/">
          Back
        </Link>
      </main>
    );
  }

  const nextRound = session.rounds.length + 1;
  const hasBaseline = Boolean(session.baselineImageB64);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <header>
        <Link href="/" className="text-xs text-zinc-500 underline">
          ← All sessions
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Session
        </h1>
        <p className="font-mono text-xs text-zinc-500">{session.sessionId}</p>
        <p className="text-sm text-zinc-600">
          Expected shots/round: {session.expectedShotsPerRound}
        </p>
      </header>

      <section
        className={`flex items-center justify-between gap-3 rounded border px-3 py-2 text-sm ${
          hasBaseline
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-amber-200 bg-amber-50 text-amber-800"
        }`}
      >
        <div>
          <div className="font-medium">
            Baseline: {hasBaseline ? "captured ✓" : "missing"}
          </div>
          {!hasBaseline && (
            <div className="text-xs">
              Capture an unfired-target photo before round 1.
            </div>
          )}
        </div>
        <Link
          href={`/sessions/${session.sessionId}/baseline`}
          className="rounded border border-current px-3 py-1 text-xs font-medium"
        >
          {hasBaseline ? "Re-capture" : "Capture"}
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">Rounds</h2>
        {session.rounds.length === 0 && (
          <p className="text-sm text-zinc-500">No rounds yet.</p>
        )}
        <ul className="flex flex-col gap-2">
          {session.rounds.map((r) => (
            <li
              key={r.roundNumber}
              className="rounded border border-zinc-200 px-3 py-2 text-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">Round {r.roundNumber}</span>
                <span className="text-zinc-500">
                  {r.confirmedHits.length} hits
                </span>
              </div>
              <div className="text-xs text-zinc-500">
                Avg: ({r.averagePoint.x.toFixed(3)},{" "}
                {r.averagePoint.y.toFixed(3)})
              </div>
            </li>
          ))}
        </ul>
      </section>

      {hasBaseline ? (
        <Link
          href={`/sessions/${session.sessionId}/round?n=${nextRound}`}
          className="rounded bg-black px-4 py-2 text-center text-sm font-medium text-white"
        >
          Start round {nextRound}
        </Link>
      ) : (
        <div className="rounded bg-zinc-200 px-4 py-2 text-center text-sm text-zinc-500">
          Capture baseline first
        </div>
      )}
    </main>
  );
}
