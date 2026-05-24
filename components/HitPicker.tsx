"use client";

import { useEffect, useRef, useState } from "react";
import { v4 as uuid } from "uuid";

import {
  applyHomography,
  invertHomography,
  type Matrix3x3,
} from "@/lib/cv/homography";
import type { Hit, Point } from "@/lib/cv/types";

type Props = {
  image: HTMLImageElement;
  homography: Matrix3x3;
  previousHits: readonly Hit[];
  expectedNew: number;
  onConfirm: (newHits: NewHit[]) => void;
  confirming?: boolean;
  averagePoint?: Point | null;
  /** Hits the parent already considers "the current round" — drawn in blue
   * alongside the user's interactive taps. Used on the saved step where
   * we want to keep the just-confirmed hits visible even though this is
   * a fresh component instance. */
  currentRoundHits?: readonly { x: number; y: number }[];
};

export type NewHit = {
  id: string;
  /** Canonical normalized coords in [0,1]² (after H is applied to the photo click). */
  x: number;
  y: number;
};

const HIT_RADIUS_PX = 12;
const TAP_RADIUS_PX = 22;

const COLOR_PREVIOUS = "#ef4444"; // red-500   — prior-round hits stand out
const COLOR_NEW = "#3b82f6";      // blue-500  — current-round taps
const COLOR_AVG = "#16a34a";      // green-600 — average crosshair

/**
 * Render the round's captured photo. Previous-round hits are projected from
 * canonical [0,1]² coords through H⁻¹ → photo pixel coords and drawn in grey.
 * Each user tap on the photo is projected the other way (photo → canonical
 * via H) and stored as a new hit. Tap an existing new hit to delete it.
 */
export default function HitPicker({
  image,
  homography,
  previousHits,
  expectedNew,
  onConfirm,
  confirming,
  averagePoint,
  currentRoundHits,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [displayW, setDisplayW] = useState(0);
  const [displayH, setDisplayH] = useState(0);
  const [newHits, setNewHits] = useState<NewHit[]>([]);

  // Pre-compute the inverse once per homography change. Used to project
  // every previous hit onto the current photo.
  const Hinv = invertHomography(homography);

  useEffect(() => {
    function fitToViewport() {
      const maxW = Math.min(window.innerWidth - 32, 720);
      const scale = maxW / image.naturalWidth;
      setDisplayW(Math.round(image.naturalWidth * scale));
      setDisplayH(Math.round(image.naturalHeight * scale));
    }
    fitToViewport();
    window.addEventListener("resize", fitToViewport);
    return () => window.removeEventListener("resize", fitToViewport);
  }, [image]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || displayW === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    const scale = displayW / image.naturalWidth;

    // Previous hits — canonical → photo pixels → display.
    if (Hinv) {
      for (const prev of previousHits) {
        const px = applyHomography(Hinv, { x: prev.x, y: prev.y });
        drawMarker(ctx, px.x * scale, px.y * scale, COLOR_PREVIOUS, false);
      }
    }

    // New hits — interactive (from internal state) and/or externally-supplied
    // (the parent passed `currentRoundHits` after confirm). Both render blue.
    if (Hinv) {
      for (const nh of newHits) {
        const px = applyHomography(Hinv, { x: nh.x, y: nh.y });
        drawMarker(ctx, px.x * scale, px.y * scale, COLOR_NEW, true);
      }
      if (currentRoundHits) {
        for (const nh of currentRoundHits) {
          const px = applyHomography(Hinv, { x: nh.x, y: nh.y });
          drawMarker(ctx, px.x * scale, px.y * scale, COLOR_NEW, true);
        }
      }
    }

    // Average crosshair of the new hits only.
    if (averagePoint && Hinv) {
      const px = applyHomography(Hinv, averagePoint);
      const ax = px.x * scale;
      const ay = px.y * scale;
      ctx.strokeStyle = COLOR_AVG;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax - 14, ay); ctx.lineTo(ax + 14, ay);
      ctx.moveTo(ax, ay - 14); ctx.lineTo(ax, ay + 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [
    image,
    previousHits,
    newHits,
    currentRoundHits,
    displayW,
    displayH,
    Hinv,
    averagePoint,
  ]);

  function findNearestNewHit(px: number, py: number): NewHit | null {
    if (!Hinv) return null;
    let best: { hit: NewHit; d: number } | null = null;
    for (const nh of newHits) {
      const onPhoto = applyHomography(Hinv, { x: nh.x, y: nh.y });
      const dx = onPhoto.x - px;
      const dy = onPhoto.y - py;
      const d = Math.sqrt(dx * dx + dy * dy);
      // tap radius is in display px; convert to image px
      const tapImagePx = TAP_RADIUS_PX * (image.naturalWidth / displayW);
      if (d < tapImagePx && (!best || d < best.d)) best = { hit: nh, d };
    }
    return best?.hit ?? null;
  }

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (averagePoint) return; // locked after confirm
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    // Click in image pixel space.
    const sx = image.naturalWidth / rect.width;
    const sy = image.naturalHeight / rect.height;
    const px = (e.clientX - rect.left) * sx;
    const py = (e.clientY - rect.top) * sy;

    // If close to an existing new hit, delete it.
    const hit = findNearestNewHit(px, py);
    if (hit) {
      setNewHits((arr) => arr.filter((h) => h.id !== hit.id));
      return;
    }

    // Otherwise add a new hit — canonical coords from the photo click.
    const canonical = applyHomography(homography, { x: px, y: py });
    setNewHits((arr) => [
      ...arr,
      { id: uuid(), x: canonical.x, y: canonical.y },
    ]);
  }

  const mismatch = newHits.length !== expectedNew;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm">
        <span>
          New: <span className="font-medium">{newHits.length}</span> /
          expected <span className="font-medium">{expectedNew}</span>
        </span>
        {mismatch && !averagePoint && (
          <span className="text-amber-600">Tap each new hole</span>
        )}
      </div>

      <p className="text-xs text-zinc-500">
        <span
          className="mr-2 inline-block size-2 rounded-full align-middle"
          style={{ background: COLOR_PREVIOUS }}
        />
        Previous rounds&apos; hits (already counted)
        <span
          className="ml-4 mr-2 inline-block size-2 rounded-full align-middle"
          style={{ background: COLOR_NEW }}
        />
        New hit (tap to add; tap again to delete)
      </p>

      <canvas
        ref={canvasRef}
        width={displayW}
        height={displayH}
        onClick={handleClick}
        className="block max-w-full touch-manipulation border border-zinc-200"
        style={{
          width: displayW,
          height: displayH,
          cursor: averagePoint ? "default" : "crosshair",
        }}
      />

      {!averagePoint && (
        <button
          type="button"
          onClick={() => onConfirm(newHits)}
          disabled={confirming || newHits.length === 0}
          className="rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {confirming ? "Saving…" : "Confirm round"}
        </button>
      )}
    </div>
  );
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  filled: boolean,
): void {
  ctx.lineWidth = filled ? 3 : 2;
  ctx.strokeStyle = color;
  if (filled) {
    ctx.fillStyle = `${color}33`; // ~20% alpha
    ctx.beginPath();
    ctx.arc(x, y, HIT_RADIUS_PX, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, HIT_RADIUS_PX, 0, Math.PI * 2);
    ctx.stroke();
  }
}
