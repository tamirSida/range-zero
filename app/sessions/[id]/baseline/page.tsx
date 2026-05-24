"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";

import CornerPicker from "@/components/CornerPicker";
import { captureBaseline } from "@/lib/cv/api";
import type { Corners, Session } from "@/lib/cv/types";
import { getSession, saveBaseline } from "@/lib/sessions";

type Step = "capture" | "align" | "saving" | "done";

export default function BaselinePage(
  props: PageProps<"/sessions/[id]/baseline">,
) {
  const router = useRouter();
  const { id: sessionId } = use(props.params);

  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [step, setStep] = useState<Step>("capture");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      if (!imageFile) return;
      setStep("saving");
      setError(null);
      try {
        const result = await captureBaseline({ imageFile, corners });
        await saveBaseline(sessionId, result.warpedImageB64);
        setStep("done");
        router.push(`/sessions/${sessionId}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStep("align");
      }
    },
    [imageFile, sessionId, router],
  );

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
          Capture baseline
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Take a photo of the <span className="font-medium">unfired</span>{" "}
          target. Round detection compares each later photo against this
          baseline — make it clean and well-lit.
        </p>
      </header>

      {error && (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {step === "capture" && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4">
          <h2 className="text-base font-medium">Photograph the clean target</h2>
          <p className="text-xs text-zinc-500">
            Full paper in frame, edges visible, no shadows. The same framing
            and lighting will give best results across rounds.
          </p>
          <label
            htmlFor="baseline-upload"
            className="rounded bg-black px-4 py-3 text-center text-sm font-medium text-white"
          >
            Take or upload photo
          </label>
          <input
            id="baseline-upload"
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

      {step === "saving" && (
        <section className="flex flex-col items-center gap-3 py-12">
          <p className="text-sm text-zinc-500">
            Warping and saving baseline…
          </p>
        </section>
      )}

      {step === "done" && (
        <section className="flex flex-col items-center gap-3 py-12">
          <p className="text-sm text-zinc-600">Baseline saved.</p>
        </section>
      )}
    </main>
  );
}
