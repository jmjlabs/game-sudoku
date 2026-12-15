import { generateUniquePuzzle } from "./generator";
import {
  boxIndex,
  findConflictingCells,
  getCandidateMask,
  isValidCompleteSudoku,
  popcount9,
  solveSudoku,
} from "./solver";
import type {
  CellRenderInfo,
  EditSnapshot,
  GameStatus,
  Grid81,
  SudokuDifficulty,
  SudokuSnapshot,
} from "./types";

export class SudokuEngine {
  private readonly rng: () => number;
  private difficulty: SudokuDifficulty = "medium";
  private status: GameStatus = "PLAYING";

  private givenMask = new Uint8Array(81);
  private values: number[] = new Array<number>(81).fill(0);
  private solution: number[] = new Array<number>(81).fill(0);
  private notes = new Uint16Array(81);

  private undoStack: EditSnapshot[] = [];
  private redoStack: EditSnapshot[] = [];

  private selectedIndex = 40; // Center cell (row 4, col 4)
  private notesMode = false;
  private elapsedSec = 0;
  private lastHintIndex: number | null = null;

  constructor(
    difficulty: SudokuDifficulty = "medium",
    rng: () => number = Math.random
  ) {
    this.difficulty = difficulty;
    this.rng = rng;
    this.startNewPuzzle(difficulty);
  }

  public startNewPuzzle(difficulty: SudokuDifficulty = this.difficulty): void {
    this.difficulty = difficulty;
    const generated = generateUniquePuzzle(difficulty, this.rng);
    this.loadPuzzleState(generated.puzzle, generated.solution);
  }

  public loadCustomPuzzle(puzzle: Grid81): boolean {
    if (puzzle.length !== 81) return false;
    const solved = solveSudoku(puzzle);
    if (!solved) return false;
    this.loadPuzzleState(puzzle, solved);
    return true;
  }

  private loadPuzzleState(puzzle: Grid81, solution: Grid81): void {
    this.values = Array.from(puzzle);
    this.solution = Array.from(solution);
    this.givenMask = new Uint8Array(81);
    for (let i = 0; i < 81; i++) {
      this.givenMask[i] = (puzzle[i] ?? 0) !== 0 ? 1 : 0;
    }
    this.notes = new Uint16Array(81);
    this.undoStack = [];
    this.redoStack = [];
    this.status = isValidCompleteSudoku(this.values) ? "COMPLETED" : "PLAYING";
    this.elapsedSec = 0;
    this.lastHintIndex = null;
  }

  public selectCell(index: number): void {
    if (index >= 0 && index < 81) {
      this.selectedIndex = index;
    }
  }

  public moveSelection(dRow: number, dCol: number): void {
    const r = (Math.floor(this.selectedIndex / 9) + dRow + 9) % 9;
    const c = ((this.selectedIndex % 9) + dCol + 9) % 9;
    this.selectedIndex = r * 9 + c;
  }

  public toggleNotesMode(): boolean {
    this.notesMode = !this.notesMode;
    return this.notesMode;
  }

  public setNotesMode(on: boolean): void {
    this.notesMode = on;
  }

  public tickTimer(dtSec: number): void {
    if (this.status === "PLAYING" && dtSec > 0) {
      this.elapsedSec += dtSec;
    }
  }

  /**
   * Inputs digit `1..9` (or `0` to erase) at `selectedIndex`.
   * - Immutable given clues cannot be overwritten.
   * - In Notes Mode, toggles candidate pencil-mark bit.
   * - In Value Mode, writes digit, clears cell notes, and prunes matching candidate
   *   notes from all 20 row/column/box peers automatically.
   */
  public inputDigit(digit: number, targetIndex = this.selectedIndex): boolean {
    if (this.status !== "PLAYING") return false;
    if (targetIndex < 0 || targetIndex >= 81) return false;
    if (this.givenMask[targetIndex] === 1) return false;
    if (digit < 0 || digit > 9) return false;

    this.lastHintIndex = null;

    if (digit === 0) {
      if (this.values[targetIndex] === 0 && this.notes[targetIndex] === 0) {
        return false;
      }
      this.pushUndoState();
      this.values[targetIndex] = 0;
      this.notes[targetIndex] = 0;
      return true;
    }

    if (this.notesMode) {
      if (this.values[targetIndex] !== 0) return false;
      this.pushUndoState();
      const bit = 1 << (digit - 1);
      this.notes[targetIndex]! ^= bit;
      return true;
    }

    if (this.values[targetIndex] === digit) {
      return false;
    }

    this.pushUndoState();
    this.values[targetIndex] = digit;
    this.notes[targetIndex] = 0;
    this.prunePeerNotes(targetIndex, digit);

    if (isValidCompleteSudoku(this.values)) {
      this.status = "COMPLETED";
    }
    return true;
  }

  private prunePeerNotes(index: number, digit: number): void {
    const r = Math.floor(index / 9);
    const c = index % 9;
    const b = boxIndex(r, c);
    const clearMask = ~(1 << (digit - 1));

    for (let i = 0; i < 81; i++) {
      const ir = Math.floor(i / 9);
      const ic = i % 9;
      if (ir === r || ic === c || boxIndex(ir, ic) === b) {
        this.notes[i]! &= clearMask;
      }
    }
  }

  /**
   * Smart Hint: picks the most constrained empty (or erroneous) cell using MRV
   * and fills its verified unique solution digit.
   */
  public applySmartHint(): number | null {
    if (this.status !== "PLAYING") return null;

    // First fix any erroneous user-entered cell if present
    let targetIdx = -1;
    for (let i = 0; i < 81; i++) {
      if (this.givenMask[i] === 0 && this.values[i] !== 0 && this.values[i] !== this.solution[i]) {
        targetIdx = i;
        break;
      }
    }

    // Otherwise select empty cell with Minimum Remaining Values (fewest legal candidates)
    if (targetIdx === -1) {
      let bestCount = 10;
      for (let i = 0; i < 81; i++) {
        if (this.values[i] !== 0) continue;
        const mask = getCandidateMask(this.values, i);
        const cnt = popcount9(mask);
        if (cnt > 0 && cnt < bestCount) {
          bestCount = cnt;
          targetIdx = i;
          if (cnt === 1) break;
        }
      }
    }

    // Fallback to first empty cell if user conflicts blocked local candidate mask
    if (targetIdx === -1) {
      targetIdx = this.values.findIndex((v) => v === 0);
    }
    if (targetIdx === -1) return null;

    this.pushUndoState();
    const correctDigit = this.solution[targetIdx]!;
    this.values[targetIdx] = correctDigit;
    this.notes[targetIdx] = 0;
    this.prunePeerNotes(targetIdx, correctDigit);
    this.selectedIndex = targetIdx;
    this.lastHintIndex = targetIdx;

    if (isValidCompleteSudoku(this.values)) {
      this.status = "COMPLETED";
    }
    return targetIdx;
  }

  public solveEntireBoard(): void {
    if (this.status === "COMPLETED") return;
    this.pushUndoState();
    this.values = [...this.solution];
    this.notes.fill(0);
    this.lastHintIndex = null;
    this.status = "COMPLETED";
  }

  public undo(): boolean {
    const snap = this.undoStack.pop();
    if (!snap) return false;

    this.redoStack.push({
      values: [...this.values],
      notes: new Uint16Array(this.notes),
    });

    this.values = [...snap.values];
    this.notes = new Uint16Array(snap.notes);
    this.status = isValidCompleteSudoku(this.values) ? "COMPLETED" : "PLAYING";
    this.lastHintIndex = null;
    return true;
  }

  public redo(): boolean {
    const snap = this.redoStack.pop();
    if (!snap) return false;

    this.undoStack.push({
      values: [...this.values],
      notes: new Uint16Array(this.notes),
    });

    this.values = [...snap.values];
    this.notes = new Uint16Array(snap.notes);
    this.status = isValidCompleteSudoku(this.values) ? "COMPLETED" : "PLAYING";
    this.lastHintIndex = null;
    return true;
  }

  private pushUndoState(): void {
    this.undoStack.push({
      values: [...this.values],
      notes: new Uint16Array(this.notes),
    });
    this.redoStack = [];
  }

  public getSnapshot(): SudokuSnapshot {
    const conflicts = findConflictingCells(this.values);
    let filled = 0;
    const cells: CellRenderInfo[] = new Array(81);

    for (let i = 0; i < 81; i++) {
      const val = this.values[i] ?? 0;
      if (val !== 0) filled += 1;
      const r = Math.floor(i / 9);
      const c = i % 9;
      cells[i] = {
        index: i,
        row: r,
        col: c,
        box: boxIndex(r, c),
        value: val,
        given: this.givenMask[i] === 1,
        notesMask: this.notes[i] ?? 0,
        hasConflict: conflicts.has(i),
      };
    }

    return {
      status: this.status,
      difficulty: this.difficulty,
      selectedIndex: this.selectedIndex,
      notesMode: this.notesMode,
      elapsedSec: Math.floor(this.elapsedSec),
      filledCount: filled,
      conflictCount: conflicts.size,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      lastHintIndex: this.lastHintIndex,
      cells,
    };
  }
}
