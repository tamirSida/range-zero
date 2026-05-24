export type Point = { x: number; y: number };

/** Four image-space corners in tap order — used for the 4 diamond vertices
 *  (top, right, bottom, left). Same shape as the original 4-paper-corner
 *  type so the picker UI didn't need a rename. */
export type Corners = [Point, Point, Point, Point];

export type Hit = {
  id: string;
  /** Canonical normalized x in [0,1] within the diamond reference frame. */
  x: number;
  /** Canonical normalized y in [0,1] within the diamond reference frame. */
  y: number;
  roundNumber: number;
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
  rounds: Round[];
};
