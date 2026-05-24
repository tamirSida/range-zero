// A4 aspect 1:1.414 — matches the backend's WARPED_H. Used for hit-coord
// math and as a fallback when the server's response doesn't include
// dimensions. Keep in sync with backend/app/pipeline.py.
export const WARPED_W = 800;
export const WARPED_H = 1131;

export type Point = { x: number; y: number };

/** Four image-space corners in order: top-left, top-right, bottom-right, bottom-left. */
export type Corners = [Point, Point, Point, Point];

export type HitClassification = "new" | "previous" | "uncertain";

export type HitCandidate = {
  id: string;
  x: number;
  y: number;
  confidence: number;
  classification: HitClassification;
  source: "auto_detected" | "manual";
};

export type Hit = {
  id: string;
  x: number;
  y: number;
  roundNumber: number;
  source: "auto_detected" | "manual";
};

export type Round = {
  roundNumber: number;
  confirmedHits: Hit[];
  averagePoint: Point;
  createdAt: string;
};

export type Session = {
  sessionId: string;
  createdAt: string;
  targetType: "fixed_grid_target";
  expectedShotsPerRound: number;
  /** Base64 JPEG of the warped unfired target — captured before any shots.
   * Round detection diffs the current photo against this. */
  baselineImageB64?: string;
  rounds: Round[];
};
