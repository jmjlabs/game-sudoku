import { describe, expect, test } from "bun:test";
import {
  countSolutions,
  findConflictingCells,
  isValidCompleteSudoku,
  solveSudoku,
} from "../src/solver";

const HARD_PUZZLE: ReadonlyArray<number> = [
  8, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 3, 6, 0, 0, 0, 0, 0,
  0, 7, 0, 0, 9, 0, 2, 0, 0,
  0, 5, 0, 0, 0, 7, 0, 0, 0,
  0, 0, 0, 0, 4, 5, 7, 0, 0,
  0, 0, 0, 1, 0, 0, 0, 3, 0,
  0, 0, 1, 0, 0, 0, 0, 6, 8,
  0, 0, 8, 5, 0, 0, 0, 1, 0,
  0, 9, 0, 0, 0, 0, 4, 0, 0,
];

describe("Bitmask MRV Backtracking Sudoku Solver", () => {
  test("solves Arto Inkala's 21-clue benchmark puzzle accurately with unique solution count", () => {
    expect(countSolutions(HARD_PUZZLE, 2)).toBe(1);
    const solved = solveSudoku(HARD_PUZZLE);
    expect(solved).not.toBeNull();
    expect(isValidCompleteSudoku(solved!)).toBe(true);

    // Every non-zero initial clue must remain preserved in solution
    for (let i = 0; i < 81; i++) {
      if (HARD_PUZZLE[i] !== 0) {
        expect(solved![i]).toBe(HARD_PUZZLE[i]);
      }
    }
  });

  test("distinguishes unsolvable (0) and ambiguous multi-solution (>=2) boards", () => {
    // Empty board has > 1 solutions
    const empty = new Array<number>(81).fill(0);
    expect(countSolutions(empty, 2)).toBe(2);

    // Board with duplicate '5' in top row has 0 solutions and reports both conflict indices
    const invalid = [...empty];
    invalid[0] = 5;
    invalid[8] = 5;
    expect(countSolutions(invalid, 2)).toBe(0);
    expect(solveSudoku(invalid)).toBeNull();

    const conflicts = findConflictingCells(invalid);
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(8)).toBe(true);
  });
});
