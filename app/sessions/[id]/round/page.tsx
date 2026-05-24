"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";

import CornerPicker from "@/components/CornerPicker";
import HitVerifier from "@/components/HitVerifier";
import { detect } from "@/lib/cv/api";
import { averagePoint } from "@/lib/cv/average";
import type {
  Corners,
  Hit,
  HitCandidate,
  Round,
  Session,
} from "@/lib/cv/types";
import { appendRound, getSession, previousHits } from "@/lib/sessions";

type Step = "capture" | "align" | "detecting" | "verify" | "saved";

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
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [warped, setWarped] = useState<HTMLCanvasElement | null>(null);
  const [candidates, setCandidates] = useState<HitCandidate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedRound, setSavedRound] = useState<Round | null>(null);

  useEffect(() => {
    getSession(sessionId)
      .then(setSession)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [sessionId]);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      setImageFile(file);
      setStep("align");
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setError("Could not decode image");
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  const handleCornersConfirmed = useCallback(
    async (corners: Corners) => {
      if (!imageFile || !session) return;
      if (!session.baselineImageB64) {
        setError("Session has no baseline yet — capture one before shooting.");
        return;
      }
      setStep("detecting");
      setError(null);
      try {
        const result = await detect({
          imageFile,
          corners,
          baselineImageB64: session.baselineImageB64,
          previousHits: previousHits(session),
        });
        setWarped(result.warped);
        setCandidates(result.candidates);
        setStep("verify");
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStep("align");
      }
    },
    [imageFile, session],
  );

  async function confirmRound() {
    if (!session) return;
    setSaving(true);
    setError(null);
    try {
      const newCandidates = candidates.filter((c) => c.classification === "new");
      const hits: Hit[] = newCandidates.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        roundNumber,
        source: c.source,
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
  if (!session.baselineImageB64) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
        <Link
          href={`/sessions/${sessionId}`}
          className="text-xs text-zinc-500 underline"
        >
          ← Session
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Baseline required
        </h1>
        <p className="text-sm text-zinc-600">
          Detection works by diffing each round photo against an unfired-target
          baseline. Capture one before starting round {roundNumber}.
        </p>
        <Link
          href={`/sessions/${sessionId}/baseline`}
          className="rounded bg-black px-4 py-2 text-center text-sm font-medium text-white"
        >
          Capture baseline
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
            Keep the full target in frame, paper edges visible, minimize
            shadows. Camera will open on phones.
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
          <h2 className="text-base font-medium">Align corners</h2>
          <p className="text-xs text-zinc-500">
            Tap the four paper corners in order: top-left → top-right →
            bottom-right → bottom-left.
          </p>
          <CornerPicker image={image} onConfirm={handleCornersConfirmed} />
        </section>
      )}

      {step === "detecting" && (
        <section className="flex flex-col items-center gap-3 py-12">
          <p className="text-sm text-zinc-500">
            Uploading photo and detecting hits…
          </p>
          <p className="text-xs text-zinc-400">
            (1–4s on wifi, longer on cellular)
          </p>
        </section>
      )}

      {step === "verify" && warped && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-medium">Verify hits</h2>
          <p className="text-xs text-zinc-500">
            Tap a marker to change its classification or delete it. Use{" "}
            <span className="font-mono">+ Add hit</span> for missed shots
            (e.g. hits on the black diamond).
          </p>
          <HitVerifier
            warped={warped}
            candidates={candidates}
            expectedNew={session.expectedShotsPerRound}
            onChange={setCandidates}
            onConfirm={confirmRound}
            confirming={saving}
          />
        </section>
      )}

      {step === "saved" && warped && savedRound && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-medium">
            Round {roundNumber} saved
          </h2>
          <p className="text-sm text-zinc-600">
            Confirmed hits: {savedRound.confirmedHits.length} · Average:{" "}
            ({savedRound.averagePoint.x.toFixed(3)},{" "}
            {savedRound.averagePoint.y.toFixed(3)})
          </p>
          <HitVerifier
            warped={warped}
            candidates={candidates}
            expectedNew={session.expectedShotsPerRound}
            averagePoint={savedRound.averagePoint}
            onChange={() => {}}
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
