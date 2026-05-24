"use client";

import { useEffect, useRef, useState } from "react";

import type { Corners, Point } from "@/lib/cv/types";

type Props = {
  image: HTMLImageElement;
  onConfirm: (corners: Corners) => void;
};

const VERTEX_LABELS = [
  "Top vertex of diamond",
  "Right vertex of diamond",
  "Bottom vertex of diamond",
  "Left vertex of diamond",
] as const;

// Precision crosshair sizing — small enough that the user can place the
// reticle on a sub-pixel-precise vertex of the printed diamond.
const RING_RADIUS = 7;
const CROSS_HALF = 5;
const CENTER_DOT = 1.5;

/**
 * Tap-to-select the four vertices of the printed black diamond in this
 * order: TOP → RIGHT → BOTTOM → LEFT. Coordinates are stored in the source
 * image's native pixel space so solveHomography gets the right input.
 *
 * Sharp printed corners in the centre of frame give 2–5 px tap accuracy —
 * dramatically better than paper edges (which are blurred by phone cameras
 * and warped by lens distortion).
 */
export default function CornerPicker({ image, onConfirm }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [displayW, setDisplayW] = useState(0);
  const [displayH, setDisplayH] = useState(0);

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

    if (points.length >= 2) {
      ctx.strokeStyle = "rgba(59, 130, 246, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const x = points[i].x * scale;
        const y = points[i].y * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (points.length === 4) ctx.closePath();
      ctx.stroke();
    }

    points.forEach((p, idx) => {
      const x = p.x * scale;
      const y = p.y * scale;

      // White halo so the marker stays visible on the black diamond.
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, RING_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - CROSS_HALF, y); ctx.lineTo(x + CROSS_HALF, y);
      ctx.moveTo(x, y - CROSS_HALF); ctx.lineTo(x, y + CROSS_HALF);
      ctx.stroke();

      // Blue ring + crosshair.
      ctx.strokeStyle = "rgba(59, 130, 246, 1)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x, y, RING_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - CROSS_HALF, y); ctx.lineTo(x + CROSS_HALF, y);
      ctx.moveTo(x, y - CROSS_HALF); ctx.lineTo(x, y + CROSS_HALF);
      ctx.stroke();

      // Solid centre pixel for exact placement.
      ctx.fillStyle = "rgba(59, 130, 246, 1)";
      ctx.beginPath();
      ctx.arc(x, y, CENTER_DOT, 0, Math.PI * 2);
      ctx.fill();

      // Tiny order label outside the reticle so it doesn't occlude the vertex.
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const labelX = x + RING_RADIUS + 4;
      const labelY = y;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      ctx.lineWidth = 3;
      ctx.strokeText(String(idx + 1), labelX, labelY);
      ctx.fillStyle = "rgba(59, 130, 246, 1)";
      ctx.fillText(String(idx + 1), labelX, labelY);
    });
  }, [image, points, displayW, displayH]);

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (points.length >= 4) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = image.naturalWidth / rect.width;
    const sy = image.naturalHeight / rect.height;
    const x = (e.clientX - rect.left) * sx;
    const y = (e.clientY - rect.top) * sy;
    setPoints((prev) => [...prev, { x, y }]);
  }

  function undo() {
    setPoints((prev) => prev.slice(0, -1));
  }

  function reset() {
    setPoints([]);
  }

  function confirm() {
    if (points.length !== 4) return;
    onConfirm(points as Corners);
  }

  const nextLabel = points.length < 4 ? VERTEX_LABELS[points.length] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
        Tap the <span className="font-medium">tips</span> of the printed black
        diamond, in order: top → right → bottom → left. Not the paper corners
        — the diamond&apos;s four sharp points.
      </div>

      <DiamondHint />

      <div className="text-sm text-zinc-600">
        {nextLabel ? (
          <>
            Tap <span className="font-medium">{nextLabel}</span> ({points.length + 1} of 4).
          </>
        ) : (
          <>All four vertices set — confirm to compute alignment.</>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={undo}
          disabled={points.length === 0}
          className="flex-1 rounded border border-zinc-300 px-3 py-2 text-sm disabled:opacity-40"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={points.length === 0}
          className="flex-1 rounded border border-zinc-300 px-3 py-2 text-sm disabled:opacity-40"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={points.length !== 4}
          className="flex-[2] rounded bg-black px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Confirm vertices
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={displayW}
        height={displayH}
        onClick={handleClick}
        className="block max-w-full touch-manipulation border border-zinc-200"
        style={{ width: displayW, height: displayH, cursor: "crosshair" }}
      />
    </div>
  );
}

/** Small inline SVG of the target diamond with the 4 tap targets circled. */
function DiamondHint() {
  return (
    <div className="flex items-center gap-3 rounded border border-zinc-200 bg-white px-3 py-2">
      <svg
        viewBox="0 0 100 100"
        className="h-16 w-16 shrink-0"
        aria-hidden="true"
      >
        <polygon points="50,15 85,50 50,85 15,50" fill="#000" />
        <polygon points="50,35 65,50 50,65 35,50" fill="#fff" />
        <circle cx="50" cy="50" r="6" fill="#000" />
        {[
          { x: 50, y: 15, n: 1 },
          { x: 85, y: 50, n: 2 },
          { x: 50, y: 85, n: 3 },
          { x: 15, y: 50, n: 4 },
        ].map((p) => (
          <g key={p.n}>
            <circle cx={p.x} cy={p.y} r={8} fill="rgba(59,130,246,0.95)" />
            <text
              x={p.x}
              y={p.y + 3}
              fontSize="9"
              fontWeight="bold"
              fill="#fff"
              textAnchor="middle"
            >
              {p.n}
            </text>
          </g>
        ))}
      </svg>
      <div className="text-xs text-zinc-600">
        Tap the 4 numbered points on the printed diamond — the sharp tips.
      </div>
    </div>
  );
}
