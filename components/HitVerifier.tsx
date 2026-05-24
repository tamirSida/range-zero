"use client";

import { useEffect, useRef, useState } from "react";
import { v4 as uuid } from "uuid";

import {
  type HitCandidate,
  type HitClassification,
  type Point,
  WARPED_H,
  WARPED_W,
} from "@/lib/cv/types";

type Props = {
  warped: HTMLCanvasElement;
  candidates: HitCandidate[];
  expectedNew: number;
  averagePoint?: Point | null;
  onChange: (next: HitCandidate[]) => void;
  onConfirm: () => void;
  confirming?: boolean;
};

const COLORS: Record<HitClassification, string> = {
  new: "#ef4444", // red
  previous: "#9ca3af", // zinc-400
  uncertain: "#f59e0b", // amber
};
const HIT_PX_RADIUS = 11;
const TAP_RADIUS = 22; // larger tap target

export default function HitVerifier({
  warped,
  candidates,
  expectedNew,
  averagePoint,
  onChange,
  onConfirm,
  confirming,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [displayW, setDisplayW] = useState(0);
  const [displayH, setDisplayH] = useState(0);
  const [addMode, setAddMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    function fitToViewport() {
      const maxW = Math.min(window.innerWidth - 32, 720);
      const scale = maxW / WARPED_W;
      setDisplayW(Math.round(WARPED_W * scale));
      setDisplayH(Math.round(WARPED_H * scale));
    }
    fitToViewport();
    window.addEventListener("resize", fitToViewport);
    return () => window.removeEventListener("resize", fitToViewport);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || displayW === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(warped, 0, 0, canvas.width, canvas.height);

    for (const c of candidates) {
      const cx = c.x * canvas.width;
      const cy = c.y * canvas.height;
      const color = COLORS[c.classification];

      ctx.lineWidth = c.source === "manual" ? 3 : 2;
      ctx.strokeStyle = color;
      ctx.fillStyle = `${color}30`; // ~19% alpha
      ctx.beginPath();
      ctx.arc(cx, cy, HIT_PX_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (c.source === "manual") {
        ctx.strokeStyle = "#3b82f6";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, HIT_PX_RADIUS + 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (c.id === selectedId) {
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, HIT_PX_RADIUS + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (averagePoint) {
      const ax = averagePoint.x * canvas.width;
      const ay = averagePoint.y * canvas.height;
      ctx.strokeStyle = "#16a34a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax - 12, ay);
      ctx.lineTo(ax + 12, ay);
      ctx.moveTo(ax, ay - 12);
      ctx.lineTo(ax, ay + 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ax, ay, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [warped, candidates, displayW, displayH, selectedId, averagePoint]);

  function findHitAt(p: Point): HitCandidate | null {
    let best: { hit: HitCandidate; dist: number } | null = null;
    for (const c of candidates) {
      const cx = c.x * WARPED_W;
      const cy = c.y * WARPED_H;
      const dx = cx - p.x;
      const dy = cy - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const tapRadiusWarped = TAP_RADIUS * (WARPED_W / displayW);
      if (d < tapRadiusWarped && (!best || d < best.dist)) {
        best = { hit: c, dist: d };
      }
    }
    return best ? best.hit : null;
  }

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas || averagePoint) return; // locked after confirm
    const rect = canvas.getBoundingClientRect();
    const ix = ((e.clientX - rect.left) / rect.width) * WARPED_W;
    const iy = ((e.clientY - rect.top) / rect.height) * WARPED_H;

    if (addMode) {
      const next: HitCandidate = {
        id: uuid(),
        x: ix / WARPED_W,
        y: iy / WARPED_H,
        confidence: 1,
        classification: "new",
        source: "manual",
      };
      onChange([...candidates, next]);
      setAddMode(false);
      return;
    }

    const hit = findHitAt({ x: ix, y: iy });
    setSelectedId(hit ? hit.id : null);
  }

  function setClassification(id: string, classification: HitClassification) {
    onChange(
      candidates.map((c) => (c.id === id ? { ...c, classification } : c)),
    );
  }

  function deleteHit(id: string) {
    onChange(candidates.filter((c) => c.id !== id));
    setSelectedId(null);
  }

  const selected = candidates.find((c) => c.id === selectedId);
  const newCount = candidates.filter((c) => c.classification === "new").length;
  const mismatch = newCount !== expectedNew;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm">
        <span>
          New: <span className="font-medium">{newCount}</span> / expected{" "}
          <span className="font-medium">{expectedNew}</span>
        </span>
        {mismatch && !averagePoint && (
          <span className="text-amber-600">Mismatch — verify before confirm</span>
        )}
      </div>

      <canvas
        ref={canvasRef}
        width={displayW}
        height={displayH}
        onClick={handleClick}
        className="block max-w-full touch-manipulation border border-zinc-200"
        style={{
          width: displayW,
          height: displayH,
          cursor: addMode ? "crosshair" : "default",
        }}
      />

      {selected && !averagePoint && (
        <div className="flex flex-col gap-2 rounded border border-zinc-200 p-3">
          <div className="text-xs text-zinc-500">
            Selected: ({selected.x.toFixed(3)}, {selected.y.toFixed(3)})
            {selected.source === "manual" ? " · manual" : ""}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setClassification(selected.id, "new")}
              className="rounded bg-red-500 px-3 py-1 text-xs font-medium text-white"
            >
              Mark new
            </button>
            <button
              type="button"
              onClick={() => setClassification(selected.id, "previous")}
              className="rounded bg-zinc-500 px-3 py-1 text-xs font-medium text-white"
            >
              Mark previous
            </button>
            <button
              type="button"
              onClick={() => setClassification(selected.id, "uncertain")}
              className="rounded bg-amber-500 px-3 py-1 text-xs font-medium text-white"
            >
              Mark uncertain
            </button>
            <button
              type="button"
              onClick={() => deleteHit(selected.id)}
              className="rounded border border-zinc-300 px-3 py-1 text-xs"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {!averagePoint && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAddMode((v) => !v)}
            className={`flex-1 rounded border px-3 py-2 text-sm ${
              addMode
                ? "border-blue-600 bg-blue-50 text-blue-700"
                : "border-zinc-300"
            }`}
          >
            {addMode ? "Cancel add" : "+ Add hit"}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirming || newCount === 0}
            className="flex-[2] rounded bg-black px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            {confirming ? "Saving…" : "Confirm round"}
          </button>
        </div>
      )}
    </div>
  );
}
