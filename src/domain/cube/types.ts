export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];

export const COLORS = [
  "white",
  "yellow",
  "red",
  "orange",
  "blue",
  "green",
] as const;
export type Color = (typeof COLORS)[number];

export type Order = 3 | 4;

export type Phase = "centers" | "edges" | "parity" | "threeByThree";

export interface Turn {
  face: Face;
  /** 0 = outer layer, 1 = adjacent inner layer, [0, 1] = both layers. */
  layers: number[];
  /** 1 = clockwise 90° viewed from outside the face; 2 = 180°. */
  turns: 1 | -1 | 2;
}

export interface CubeState {
  order: Order;
  facelets: Color[];
}

export interface SolverMove {
  turn: Turn;
  phase: Phase;
  sequenceId: string;
}

export interface SolveStep extends SolverMove {
  id: string;
  index: number;
  notation: string;
  faceLabel: string;
  layerLabel: string;
  directionLabel: string;
  phaseLabel: string;
  description: string;
}

export interface Solution {
  method: string;
  baseFacelets: Color[];
  steps: SolveStep[];
}

export const FACE_LABELS: Record<Face, string> = {
  U: "上面",
  R: "右面",
  F: "前面",
  D: "下面",
  L: "左面",
  B: "后面",
};

export const COLOR_LABELS: Record<Color, string> = {
  white: "白色",
  yellow: "黄色",
  red: "红色",
  orange: "橙色",
  blue: "蓝色",
  green: "绿色",
};

export const COLOR_HEX: Record<Color, string> = {
  white: "#f4f2ea",
  yellow: "#ffd84d",
  red: "#e94747",
  orange: "#ff8a3d",
  blue: "#3b82f6",
  green: "#2fbf71",
};

export const COLOR_CODES: Record<Color, string> = {
  white: "W",
  yellow: "Y",
  red: "R",
  orange: "O",
  blue: "B",
  green: "G",
};

export const CODE_COLORS: Record<string, Color> = {
  W: "white",
  Y: "yellow",
  R: "red",
  O: "orange",
  B: "blue",
  G: "green",
};

/** Standard Western scheme, shown with yellow up and green front. */
export const DEFAULT_SCHEME: Record<Face, Color> = {
  U: "yellow",
  R: "red",
  F: "green",
  D: "white",
  L: "orange",
  B: "blue",
};

export const PHASE_LABELS: Record<Phase, string> = {
  centers: "中心块",
  edges: "棱块配对",
  parity: "奇偶修正",
  threeByThree: "三阶还原",
};

export const OPPOSITE_FACE: Record<Face, Face> = {
  U: "D",
  D: "U",
  R: "L",
  L: "R",
  F: "B",
  B: "F",
};

export const FACE_AXIS: Record<Face, 0 | 1 | 2> = {
  R: 0,
  L: 0,
  U: 1,
  D: 1,
  F: 2,
  B: 2,
};

export const FACE_SIGN: Record<Face, 1 | -1> = {
  U: 1,
  D: -1,
  R: 1,
  L: -1,
  F: 1,
  B: -1,
};
