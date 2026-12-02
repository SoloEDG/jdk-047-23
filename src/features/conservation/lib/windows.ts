// Local pattern windows S. Each window is a finite set of relative cells; the
// local function assigns one integer weight to every pattern on S.
export type WindowId = 'cell' | 'moore2x2' | 'cross';

export interface WindowSpec {
  id: WindowId;
  name: string;
  description: string;
  cells: ReadonlyArray<readonly [number, number]>;
  // Chebyshev radius of the window around its anchor.
  radius: number;
}

const moore2x2: readonly [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]];
const cross: readonly [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

export const WINDOWS: Record<WindowId, WindowSpec> = {
  cell: {
    id: 'cell',
    name: '单格',
    description: '每个位置只看自身，权组即每个活格的计数权重（人口类）。',
    cells: [[0, 0]],
    radius: 0,
  },
  moore2x2: {
    id: 'moore2x2',
    name: '2×2 邻域',
    description: '锚点与右、下、右下四格组成的窗口，共 16 种局部图案。',
    cells: moore2x2,
    radius: 1,
  },
  cross: {
    id: 'cross',
    name: '十字邻域',
    description: '自身与四正交邻居，共 32 种局部图案，可表达配对式物质。',
    cells: cross,
    radius: 1,
  },
};

export const WINDOW_ORDER: WindowId[] = ['cell', 'moore2x2', 'cross'];

export function patternCount(spec: WindowSpec): number {
  return 1 << spec.cells.length;
}

// Bit index of a relative cell inside the pattern encoding.
export function cellBit(spec: WindowSpec, dx: number, dy: number): number {
  const index = spec.cells.findIndex(([cx, cy]) => cx === dx && cy === dy);
  if (index < 0) throw new Error(`cell (${dx},${dy}) is not part of window ${spec.id}`);
  return index;
}
