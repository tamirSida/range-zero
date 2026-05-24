"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { createSession, listSessions } from "@/lib/sessions";
import type { Session } from "@/lib/cv/types";

export default function Home() {
  const router = useRouter();
  const [expected, setExpected] = useState(5);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listSessions()
      .then(setSessions)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  async function startSession() {
    setCreating(true);
    setError(null);
    try {
      const s = await createSession(expected);
      router.push(`/sessions/${s.sessionId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setCreating(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Zeroing</h1>
        <p className="text-sm text-zinc-500">Rifle zeroing target analysis — MVP</p>
      </header>

      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4">
        <h2 className="text-base font-medium">Start new session</h2>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>Expected shots per round</span>
          <input
            type="number"
            min={1}
            max={20}
            value={expected}
            onChange={(e) => setExpected(Math.max(1, Number(e.target.value) || 1))}
            className="w-20 rounded border border-zinc-300 px-2 py-1 text-right"
          />
        </label>
        <button
          type="button"
          onClick={startSession}
          disabled={creating}
          className="rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {creating ? "Creating…" : "Start session"}
        </button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">Recent sessions</h2>
        {error && (
          <p className="text-sm text-red-600">
            {error}
            <br />
            <span className="text-zinc-500">
              Likely missing Firebase config in .env.local.
            </span>
          </p>
        )}
        {sessions === null && !error && (
          <p className="text-sm text-zinc-500">Loading…</p>
        )}
        {sessions && sessions.length === 0 && (
          <p className="text-sm text-zinc-500">No sessions yet.</p>
        )}
        {sessions && sessions.length > 0 && (
          <ul className="flex flex-col gap-2">
            {sessions.map((s) => (
              <li key={s.sessionId}>
                <Link
                  href={`/sessions/${s.sessionId}`}
                  className="flex items-center justify-between rounded border border-zinc-200 px-3 py-2 text-sm hover:bg-zinc-50"
                >
                  <span className="font-mono text-xs">
                    {s.sessionId.slice(0, 8)}
                  </span>
                  <span className="text-zinc-500">
                    {s.rounds.length} {s.rounds.length === 1 ? "round" : "rounds"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
