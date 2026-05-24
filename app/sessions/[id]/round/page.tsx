"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";

import CornerPicker from "@/components/CornerPicker";
import HitPicker, { type NewHit } from "@/components/HitPicker";
import { averagePoint } from "@/lib/cv/average";
import {
  CANONICAL_DIAMOND_VERTICES,
  type Matrix3x3,
  solveHomography,
} from "@/lib/cv/homography";
import type { Corners, Hit, Round, Session } from "@/lib/cv/types";
import { appendRound, getSession, previousHits } from "@/lib/sessions";

type Step = "capture" | "align" | "mark" | "saved";

export default function RoundPage(props: PageProps<"/sessions/[id]/round">) {
  const router = useRouter();
  const { id: sessionId } = use(props.params);
  const search = use(props.searchParams);
  const roundNumber = Number(
    Array.isArray(search.n) ? search.n[0] : search.n ?? "1",
  );

  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [step, setStep] = useState<Step>("capture");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [homography, setHomography] = useState<Matrix3x3 | null>(null);
  const [savedRound, setSavedRound] = useState<Round | null>(null);
  const [confirmedHits, setConfirmedHits] = useState<Hit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Refetch when either the session id or the round number changes — the
  // user can navigate /round?n=1 → /round?n=2 in-place without remounting,
  // and we need the just-saved rounds to populate previousHits.
  useEffect(() => {
    setSession(undefined);
    getSession(sessionId)
      .then(setSession)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [sessionId, roundNumber]);

  // Reset all per-round state when the user advances to a new round in
  // place (clicking "Start round N+1" from the saved screen). Without
  // this, the page would still show round N's photo/homography/hits.
  useEffect(() => {
    setStep("capture");
    setImage(null);
    setHomography(null);
    setSavedRound(null);
    setConfirmedHits([]);
    setError(null);
    setSaving(false);
  }, [roundNumber]);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      setStep("align");
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setError("Could not decode image");
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  const handleVerticesConfirmed = useCallback((corners: Corners) => {
    const H = solveHomography(corners, CANONICAL_DIAMOND_VERTICES);
    if (!H) {
      setError(
        "Could not align — the four taps look collinear or too close. Re-tap the diamond vertices.",
      );
      return;
    }
    setHomography(H);
    setError(null);
    setStep("mark");
  }, []);

  async function handleConfirmHits(newHits: NewHit[]) {
    if (!session) return;
    setSaving(true);
    setError(null);
    try {
      const hits: Hit[] = newHits.map((h) => ({
        id: h.id,
        x: h.x,
        y: h.y,
        roundNumber,
      }));
      const avg = averagePoint(hits) ?? { x: 0, y: 0 };
      const round: Round = {
        roundNumber,
        confirmedHits: hits,
        averagePoint: avg,
        createdAt: new Date().toISOString(),
      };
      await appendRound(session.sessionId, round);
      setSavedRound(round);
      setConfirmedHits(hits);
      setStep("saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  if (session === undefined) {
    return (
      <main className="mx-auto w-full max-w-md p-6">
        <p className="text-sm text-zinc-500">Loading session…</p>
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

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <header>
        <Link
          href={`/sessions/${sessionId}`}
          className="text-xs text-zinc-500 underline"
        >
          ← Session
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Round {roundNumber}
        </h1>
        <p className="text-xs text-zinc-500">
          Step: <span className="font-mono">{step}</span> · Expected shots:{" "}
          {session.expectedShotsPerRound}
        </p>
      </header>

      {error && (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {step === "capture" && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4">
          <h2 className="text-base font-medium">Capture target photo</h2>
          <p className="text-xs text-zinc-500">
            Keep the full diamond in frame so all four of its sharp vertices
            are clearly visible. Camera will open on phones.
          </p>
          <label
            htmlFor={`upload-${roundNumber}`}
            className="rounded bg-black px-4 py-3 text-center text-sm font-medium text-white"
          >
            Take or upload photo
          </label>
          <input
            id={`upload-${roundNumber}`}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFile}
          />
        </section>
      )}

      {step === "align" && image && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-medium">Align — tap diamond vertices</h2>
          <CornerPicker image={image} onConfirm={handleVerticesConfirmed} />
        </section>
      )}

      {step === "mark" && image && homography && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-medium">Mark hits</h2>
          <p className="text-xs text-zinc-500">
            Gray dots are hits from previous rounds (projected onto this
            photo). Tap each <span className="font-medium">new</span> bullet
            hole. Tap a red dot again to remove it.
          </p>
          <HitPicker
            image={image}
            homography={homography}
            previousHits={previousHits(session)}
            expectedNew={session.expectedShotsPerRound}
            onConfirm={handleConfirmHits}
            confirming={saving}
          />
        </section>
      )}

      {step === "saved" && image && homography && savedRound && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-medium">
            Round {roundNumber} saved
          </h2>
          <p className="text-sm text-zinc-600">
            Confirmed hits: {savedRound.confirmedHits.length} · Average (canonical):{" "}
            ({savedRound.averagePoint.x.toFixed(3)},{" "}
            {savedRound.averagePoint.y.toFixed(3)})
          </p>
          <HitPicker
            image={image}
            homography={homography}
            previousHits={previousHits(session)}
            currentRoundHits={confirmedHits}
            expectedNew={session.expectedShotsPerRound}
            averagePoint={savedRound.averagePoint}
            onConfirm={() => {}}
          />
          <div className="flex gap-2">
            <Link
              href={`/sessions/${sessionId}`}
              className="flex-1 rounded border border-zinc-300 px-3 py-2 text-center text-sm"
            >
              Back to session
            </Link>
            <button
              type="button"
              onClick={() =>
                router.push(
                  `/sessions/${sessionId}/round?n=${roundNumber + 1}`,
                )
              }
              className="flex-[2] rounded bg-black px-3 py-2 text-center text-sm font-medium text-white"
            >
              Start round {roundNumber + 1}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
