"use client";

import { useEffect, useRef, useState } from "react";

import type { Corners, Point } from "@/lib/cv/types";

type Props = {
  image: HTMLImageElement;
  onConfirm: (corners: Corners) => void;
};

const CORNER_LABELS = ["Top-left", "Top-right", "Bottom-right", "Bottom-left"] as const;
const DOT_RADIUS = 10;

/**
 * Tap-to-select four corners of the printed target in this order:
 * TL → TR → BR → BL. Coordinates are stored in the source image's
 * native pixel space (not the display-scaled space), so warpToCanonical
 * gets the right input for getPerspectiveTransform.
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

    // connecting polygon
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
      ctx.fillStyle = "rgba(59, 130, 246, 0.95)";
      ctx.beginPath();
      ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(idx + 1), x, y);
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

  const nextLabel = points.length < 4 ? CORNER_LABELS[points.length] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm text-zinc-600">
        {nextLabel ? (
          <>
            Tap the <span className="font-medium">{nextLabel}</span> corner of
            the target ({points.length + 1} of 4).
          </>
        ) : (
          <>All four corners set — confirm to warp.</>
        )}
      </div>
      <canvas
        ref={canvasRef}
        width={displayW}
        height={displayH}
        onClick={handleClick}
        className="block max-w-full touch-manipulation border border-zinc-200"
        style={{ width: displayW, height: displayH }}
      />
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
          Confirm corners
        </button>
      </div>
    </div>
  );
}
