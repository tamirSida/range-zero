"use client";

import { v4 as uuid } from "uuid";

import {
  type Corners,
  type HitCandidate,
  type HitClassification,
  type Point,
  WARPED_H,
  WARPED_W,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_CV_API_URL;

type ApiCandidate = {
  x: number;
  y: number;
  confidence: number;
  classification: HitClassification;
};

type ApiDetectResponse = {
  candidates: ApiCandidate[];
  warped_image_b64: string;
  warped_width: number;
  warped_height: number;
};

type ApiBaselineResponse = {
  warped_image_b64: string;
  warped_width: number;
  warped_height: number;
};

export type DetectResult = {
  candidates: HitCandidate[];
  warped: HTMLCanvasElement;
};

export type BaselineResult = {
  warped: HTMLCanvasElement;
  warpedImageB64: string;
};

function requireBase(): string {
  if (!API_BASE) {
    throw new Error(
      "NEXT_PUBLIC_CV_API_URL not set — point it at the backend (e.g. http://localhost:8000 in dev).",
    );
  }
  return API_BASE.replace(/\/$/, "");
}

/**
 * Warp the unfired-target photo to canonical size and return the JPEG
 * (base64) for storage in the session doc. No detection.
 */
export async function captureBaseline(params: {
  imageFile: File;
  corners: Corners;
}): Promise<BaselineResult> {
  const fd = new FormData();
  fd.append("image", params.imageFile);
  fd.append(
    "corners",
    JSON.stringify(params.corners.map((c) => [c.x, c.y])),
  );

  const res = await fetch(`${requireBase()}/baseline`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`baseline: HTTP ${res.status} ${text || res.statusText}`);
  }
  const body = (await res.json()) as ApiBaselineResponse;
  const warped = await base64JpegToCanvas(
    body.warped_image_b64,
    body.warped_width || WARPED_W,
    body.warped_height || WARPED_H,
  );
  return { warped, warpedImageB64: body.warped_image_b64 };
}

/**
 * POST current photo + corners + previous hits + the session's baseline
 * to the backend. Returns the warped image as a canvas (ready for
 * HitVerifier) and classified candidates with client-side IDs attached.
 */
export async function detect(params: {
  imageFile: File;
  corners: Corners;
  baselineImageB64: string;
  previousHits: readonly Point[];
}): Promise<DetectResult> {
  const fd = new FormData();
  fd.append("image", params.imageFile);
  fd.append(
    "corners",
    JSON.stringify(params.corners.map((c) => [c.x, c.y])),
  );
  fd.append("baseline_image_b64", params.baselineImageB64);
  fd.append(
    "previous_hits",
    JSON.stringify(params.previousHits.map((p) => ({ x: p.x, y: p.y }))),
  );

  const res = await fetch(`${requireBase()}/detect`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`detect: HTTP ${res.status} ${text || res.statusText}`);
  }
  const body = (await res.json()) as ApiDetectResponse;

  const warped = await base64JpegToCanvas(
    body.warped_image_b64,
    body.warped_width || WARPED_W,
    body.warped_height || WARPED_H,
  );
  const candidates: HitCandidate[] = body.candidates.map((c) => ({
    id: uuid(),
    x: c.x,
    y: c.y,
    confidence: c.confidence,
    classification: c.classification,
    source: "auto_detected",
  }));
  return { warped, candidates };
}

async function base64JpegToCanvas(
  b64: string,
  width: number,
  height: number,
): Promise<HTMLCanvasElement> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("could not decode warped JPEG"));
    img.src = `data:image/jpeg;base64,${b64}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  ctx.drawImage(img, 0, 0);
  return canvas;
}
