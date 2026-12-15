export type SudokuDifficulty = "easy" | "medium" | "hard";
export type GameStatus = "PLAYING" | "COMPLETED";

/** 81-element flat row-major grid: 0 = empty, 1..9 = placed digit */
export type Grid81 = ReadonlyArray<number>;

export interface GeneratedPuzzle {
  puzzle: number[];
  solution: number[];
  clueCount: number;
  difficulty: SudokuDifficulty;
}

export interface EditSnapshot {
  values: number[];
  notes: Uint16Array;
}

export interface CellRenderInfo {
  index: number;
  row: number;
  col: number;
  box: number;
  value: number;
  given: boolean;
  notesMask: number; // bits 1..9 (1 << (d - 1))
  hasConflict: boolean;
}

export interface SudokuSnapshot {
  status: GameStatus;
  difficulty: SudokuDifficulty;
  selectedIndex: number;
  notesMode: boolean;
  elapsedSec: number;
  filledCount: number;
  conflictCount: number;
  canUndo: boolean;
  canRedo: boolean;
  lastHintIndex: number | null;
  cells: ReadonlyArray<CellRenderInfo>;
}
