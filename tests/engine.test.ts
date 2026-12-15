import { describe, expect, test } from "bun:test";
import { SudokuEngine } from "../src/engine";
import { generateUniquePuzzle } from "../src/generator";
import { countSolutions, isValidCompleteSudoku } from "../src/solver";

describe("Sudoku Generator & Interactive Engine Specification Suite", () => {
  test("generates Easy, Medium, and Hard puzzles with provably unique solutions", () => {
    let seed = 2026;
    const rng = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (const tier of ["easy", "medium", "hard"] as const) {
      const gen = generateUniquePuzzle(tier, rng);
      expect(isValidCompleteSudoku(gen.solution)).toBe(true);
      expect(countSolutions(gen.puzzle, 2)).toBe(1);
      const clues = gen.puzzle.filter((v) => v !== 0).length;
      expect(clues).toBe(gen.clueCount);
    }
  });

  test("protects immutable given clues, prunes peer pencil notes automatically, and supports undo/redo", () => {
    let seed = 77;
    const rng = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const engine = new SudokuEngine("easy", rng);
    const snap0 = engine.getSnapshot();

    const givenCell = snap0.cells.find((c) => c.given)!;
    expect(engine.inputDigit(9, givenCell.index)).toBe(false);
    expect(engine.inputDigit(0, givenCell.index)).toBe(false);

    // Find two empty cells in the same row, column, or box; test note pruning + undo/redo
    const emptyCells = snap0.cells.filter((c) => !c.given);
    const targetA = emptyCells[0]!;
    const peerB = emptyCells.find(
      (c) =>
        c.index !== targetA.index &&
        (c.row === targetA.row || c.col === targetA.col || c.box === targetA.box)
    );

    if (peerB) {
      engine.setNotesMode(true);
      expect(engine.inputDigit(7, peerB.index)).toBe(true);
      expect((engine.getSnapshot().cells[peerB.index]!.notesMask & (1 << 6)) !== 0).toBe(
        true
      );

      // Placing value 7 into targetA must automatically clear note 7 from peerB
      engine.setNotesMode(false);
      expect(engine.inputDigit(7, targetA.index)).toBe(true);
      expect((engine.getSnapshot().cells[peerB.index]!.notesMask & (1 << 6)) === 0).toBe(
        true
      );

      // Undo restores both targetA to empty and peerB's note 7!
      expect(engine.undo()).toBe(true);
      expect(engine.getSnapshot().cells[targetA.index]!.value).toBe(0);
      expect((engine.getSnapshot().cells[peerB.index]!.notesMask & (1 << 6)) !== 0).toBe(
        true
      );

      // Redo re-applies placement and peer note pruning
      expect(engine.redo()).toBe(true);
      expect(engine.getSnapshot().cells[targetA.index]!.value).toBe(7);
    }
  });

  test("flags duplicate peer conflicts and transitions to COMPLETED when all 81 cells are validly solved", () => {
    const engine = new SudokuEngine("easy");
    const snap = engine.getSnapshot();
    const given = snap.cells.find((c) => c.given)!;
    const emptyPeer = snap.cells.find(
      (c) =>
        !c.given &&
        (c.row === given.row || c.col === given.col || c.box === given.box)
    )!;

    // Intentionally enter duplicate digit matching `given.value`
    engine.inputDigit(given.value, emptyPeer.index);
    const conflictSnap = engine.getSnapshot();
    expect(conflictSnap.conflictCount).toBeGreaterThanOrEqual(2);
    expect(conflictSnap.cells[emptyPeer.index]!.hasConflict).toBe(true);

    // Smart Hint repairs the erroneous cell immediately
    const repairedIdx = engine.applySmartHint();
    expect(repairedIdx).toBe(emptyPeer.index);
    expect(engine.getSnapshot().conflictCount).toBe(0);

    // Solve rest of board and verify COMPLETED state
    engine.solveEntireBoard();
    const finalSnap = engine.getSnapshot();
    expect(finalSnap.status).toBe("COMPLETED");
    expect(finalSnap.filledCount).toBe(81);
    expect(finalSnap.conflictCount).toBe(0);
  });
});
