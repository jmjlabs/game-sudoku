import type { Grid81 } from "./types";

const FULL_MASK = 0x1ff; // 9 bits set: (1 << 9) - 1 = 511

export function boxIndex(row: number, col: number): number {
  return Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

export function popcount9(mask: number): number {
  let c = 0;
  let m = mask;
  while (m !== 0) {
    m &= m - 1;
    c += 1;
  }
  return c;
}

/**
 * Returns the set of cell indices (0..80) that violate row, column, or 3x3 box uniqueness.
 */
export function findConflictingCells(grid: Grid81): Set<number> {
  const conflicts = new Set<number>();

  // Check rows
  for (let r = 0; r < 9; r++) {
    const seen = new Map<number, number>();
    for (let c = 0; c < 9; c++) {
      const idx = r * 9 + c;
      const v = grid[idx] ?? 0;
      if (v === 0) continue;
      const prev = seen.get(v);
      if (prev !== undefined) {
        conflicts.add(prev);
        conflicts.add(idx);
      } else {
        seen.set(v, idx);
      }
    }
  }

  // Check columns
  for (let c = 0; c < 9; c++) {
    const seen = new Map<number, number>();
    for (let r = 0; r < 9; r++) {
      const idx = r * 9 + c;
      const v = grid[idx] ?? 0;
      if (v === 0) continue;
      const prev = seen.get(v);
      if (prev !== undefined) {
        conflicts.add(prev);
        conflicts.add(idx);
      } else {
        seen.set(v, idx);
      }
    }
  }

  // Check 3x3 subgrids
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const seen = new Map<number, number>();
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const r = br * 3 + dr;
          const c = bc * 3 + dc;
          const idx = r * 9 + c;
          const v = grid[idx] ?? 0;
          if (v === 0) continue;
          const prev = seen.get(v);
          if (prev !== undefined) {
            conflicts.add(prev);
            conflicts.add(idx);
          } else {
            seen.set(v, idx);
          }
        }
      }
    }
  }

  return conflicts;
}

export function isValidCompleteSudoku(grid: Grid81): boolean {
  if (grid.length !== 81) return false;
  for (let i = 0; i < 81; i++) {
    const v = grid[i] ?? 0;
    if (v < 1 || v > 9) return false;
  }
  return findConflictingCells(grid).size === 0;
}

interface MaskState {
  board: Int8Array;
  rowMask: Uint16Array;
  colMask: Uint16Array;
  boxMask: Uint16Array;
}

function initMaskState(grid: Grid81): MaskState | null {
  if (grid.length !== 81) return null;
  const board = new Int8Array(81);
  const rowMask = new Uint16Array(9);
  const colMask = new Uint16Array(9);
  const boxMask = new Uint16Array(9);

  for (let i = 0; i < 81; i++) {
    const val = grid[i] ?? 0;
    if (val === 0) continue;
    if (val < 1 || val > 9) return null;

    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = boxIndex(r, c);
    const bit = 1 << (val - 1);

    if ((rowMask[r]! & bit) !== 0 || (colMask[c]! & bit) !== 0 || (boxMask[b]! & bit) !== 0) {
      return null; // Immediate duplicate constraint violation
    }

    board[i] = val;
    rowMask[r]! |= bit;
    colMask[c]! |= bit;
    boxMask[b]! |= bit;
  }

  return { board, rowMask, colMask, boxMask };
}

/**
 * Computes the 9-bit candidate mask of legal digits for cell `idx` (bit 0 = digit 1 .. bit 8 = digit 9).
 */
export function getCandidateMask(grid: Grid81, idx: number): number {
  if ((grid[idx] ?? 0) !== 0) return 0;
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;

  let used = 0;
  for (let k = 0; k < 9; k++) {
    const rv = grid[r * 9 + k] ?? 0;
    if (rv > 0) used |= 1 << (rv - 1);
    const cv = grid[k * 9 + c] ?? 0;
    if (cv > 0) used |= 1 << (cv - 1);
    const bv = grid[(br + Math.floor(k / 3)) * 9 + (bc + (k % 3))] ?? 0;
    if (bv > 0) used |= 1 << (bv - 1);
  }
  return FULL_MASK & ~used;
}

/**
 * Exact Bitmask Backtracking Solver with Minimum Remaining Values (MRV) cell ordering.
 * Optional `rng` randomizes candidate digit order for unbiased full-board generation.
 */
export function solveSudoku(grid: Grid81, rng?: () => number): number[] | null {
  const state = initMaskState(grid);
  if (!state) return null;
  const { board, rowMask, colMask, boxMask } = state;

  function search(): boolean {
    let bestIdx = -1;
    let bestCandidates = 0;
    let minCount = 10;

    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = boxIndex(r, c);
      const avail = FULL_MASK & ~(rowMask[r]! | colMask[c]! | boxMask[b]!);
      if (avail === 0) return false; // Dead end

      const cnt = popcount9(avail);
      if (cnt < minCount) {
        minCount = cnt;
        bestIdx = i;
        bestCandidates = avail;
        if (cnt === 1) break; // Naked single — immediate optimal branch
      }
    }

    if (bestIdx === -1) {
      return true; // All 81 cells assigned
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = boxIndex(r, c);

    const digits: number[] = [];
    for (let d = 1; d <= 9; d++) {
      if ((bestCandidates & (1 << (d - 1))) !== 0) {
        digits.push(d);
      }
    }

    if (rng && digits.length > 1) {
      for (let i = digits.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = digits[i]!;
        digits[i] = digits[j]!;
        digits[j] = tmp;
      }
    }

    for (const d of digits) {
      const bit = 1 << (d - 1);
      board[bestIdx] = d;
      rowMask[r]! |= bit;
      colMask[c]! |= bit;
      boxMask[b]! |= bit;

      if (search()) return true;

      board[bestIdx] = 0;
      rowMask[r]! &= ~bit;
      colMask[c]! &= ~bit;
      boxMask[b]! &= ~bit;
    }

    return false;
  }

  if (!search()) return null;
  return Array.from(board);
}

/**
 * Counts valid Sudoku completions up to `limit` (default 2) using MRV backtracking.
 * A puzzle has a strictly unique solution if and only if `countSolutions(puzzle, 2) === 1`.
 */
export function countSolutions(grid: Grid81, limit = 2): number {
  const state = initMaskState(grid);
  if (!state) return 0;
  const { board, rowMask, colMask, boxMask } = state;
  let solutions = 0;

  function search(): void {
    if (solutions >= limit) return;

    let bestIdx = -1;
    let bestCandidates = 0;
    let minCount = 10;

    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = boxIndex(r, c);
      const avail = FULL_MASK & ~(rowMask[r]! | colMask[c]! | boxMask[b]!);
      if (avail === 0) return;

      const cnt = popcount9(avail);
      if (cnt < minCount) {
        minCount = cnt;
        bestIdx = i;
        bestCandidates = avail;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions += 1;
      return;
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = boxIndex(r, c);

    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1);
      if ((bestCandidates & bit) === 0) continue;

      board[bestIdx] = d;
      rowMask[r]! |= bit;
      colMask[c]! |= bit;
      boxMask[b]! |= bit;

      search();

      board[bestIdx] = 0;
      rowMask[r]! &= ~bit;
      colMask[c]! &= ~bit;
      boxMask[b]! &= ~bit;

      if (solutions >= limit) return;
    }
  }

  search();
  return solutions;
}
