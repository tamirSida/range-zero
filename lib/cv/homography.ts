/**
 * Pure-TS 4-point planar homography. No external dependencies — replaces
 * the OpenCV warp + ORB alignment we previously did server-side.
 *
 * The canonical coordinate system is the unit square [0,1]² with the
 * printed diamond inscribed as a rotated square. The user taps the 4
 * diamond vertices on each round photo, we solve for the homography
 * mapping image pixels → canonical coords, and every hit (current or
 * prior) is carried across rounds via this transform.
 */

import type { Point } from "./types";

export type Matrix3x3 = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

/**
 * Canonical destination points for the 4 diamond vertices in order:
 *   [0] = TOP, [1] = RIGHT, [2] = BOTTOM, [3] = LEFT.
 * Tapped in that order. Inside the diamond, the bullseye sits at ~(0.5, 0.5).
 */
export const CANONICAL_DIAMOND_VERTICES: readonly [Point, Point, Point, Point] = [
  { x: 0.5, y: 0.0 },
  { x: 1.0, y: 0.5 },
  { x: 0.5, y: 1.0 },
  { x: 0.0, y: 0.5 },
];

/**
 * Solve the 3×3 homography H such that H · sᵢ ≃ dᵢ (in homogeneous coords)
 * for the 4 source/destination correspondences. Returns null for degenerate
 * configurations (e.g. ≈colinear source points).
 *
 * Math: each correspondence gives 2 equations in the 8 unknowns h11..h32
 * (with h33 fixed at 1). Stack into an 8×8 system, solve via Gaussian
 * elimination with partial pivoting.
 */
export function solveHomography(
  src: readonly Point[],
  dst: readonly Point[],
): Matrix3x3 | null {
  if (src.length !== 4 || dst.length !== 4) {
    throw new Error("solveHomography requires exactly 4 source and 4 destination points");
  }

  // Build the 8×8 system A · h = b.
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x: sx, y: sy } = src[i];
    const { x: dx, y: dy } = dst[i];
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dx);
    b.push(dy);
  }

  const h = solveLinearSystem(A, b);
  if (!h) return null;
  return [
    h[0], h[1], h[2],
    h[3], h[4], h[5],
    h[6], h[7], 1,
  ] as const;
}

/** Apply H to a 2D point. Returns the projected point (divide-by-w). */
export function applyHomography(H: Matrix3x3, p: Point): Point {
  const x = H[0] * p.x + H[1] * p.y + H[2];
  const y = H[3] * p.x + H[4] * p.y + H[5];
  const w = H[6] * p.x + H[7] * p.y + H[8];
  if (w === 0) return { x: 0, y: 0 };
  return { x: x / w, y: y / w };
}

/** Adjugate-based 3×3 matrix inverse. Returns null if the matrix is singular. */
export function invertHomography(H: Matrix3x3): Matrix3x3 | null {
  const a = H[0], bv = H[1], c = H[2];
  const d = H[3], e = H[4], f = H[5];
  const g = H[6], hh = H[7], i = H[8];

  const det = a * (e * i - f * hh) - bv * (d * i - f * g) + c * (d * hh - e * g);
  if (!isFinite(det) || Math.abs(det) < 1e-12) return null;
  const invDet = 1 / det;

  return [
    (e * i - f * hh) * invDet,
    (c * hh - bv * i) * invDet,
    (bv * f - c * e) * invDet,
    (f * g - d * i) * invDet,
    (a * i - c * g) * invDet,
    (c * d - a * f) * invDet,
    (d * hh - e * g) * invDet,
    (bv * g - a * hh) * invDet,
    (a * e - bv * d) * invDet,
  ] as const;
}

/**
 * Solve an N×N linear system Ax = b via Gaussian elimination with partial
 * pivoting. Mutates copies. Returns null if the matrix is singular.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  // Build augmented matrix [A | b].
  const M: number[][] = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Partial pivot — find the row with the largest absolute value in this column.
    let pivot = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivot = r;
      }
    }
    if (maxAbs < 1e-12) return null; // singular
    if (pivot !== col) {
      [M[col], M[pivot]] = [M[pivot], M[col]];
    }
    // Eliminate below.
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / M[col][col];
      if (factor === 0) continue;
      for (let c2 = col; c2 <= n; c2++) {
        M[r][c2] -= factor * M[col][c2];
      }
    }
  }

  // Back-substitute.
  const x = new Array<number>(n);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c2 = r + 1; c2 < n; c2++) {
      sum -= M[r][c2] * x[c2];
    }
    x[r] = sum / M[r][r];
  }
  return x;
}
