import { countSolutions, solveSudoku } from "./solver";
import type { GeneratedPuzzle, SudokuDifficulty } from "./types";

export const TARGET_CLUES: Record<SudokuDifficulty, number> = {
  easy: 40,
  medium: 32,
  hard: 26,
};

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates a provably unique-solution 9x9 Sudoku puzzle:
 * 1. Constructs a complete valid 81-cell grid via randomized MRV backtracking.
 * 2. Attempts clue digs in randomized rotational-symmetry pairs (falling back to single cells
 *    near target density) and retains a removal ONLY if `countSolutions(grid, 2) === 1`.
 */
export function generateUniquePuzzle(
  difficulty: SudokuDifficulty,
  rng: () => number = Math.random
): GeneratedPuzzle {
  const empty = new Array<number>(81).fill(0);
  const solution = solveSudoku(empty, rng);
  if (!solution) {
    throw new Error("Unexpected failure generating complete Sudoku base grid");
  }

  const puzzle = [...solution];
  const targetClues = TARGET_CLUES[difficulty];
  let currentClues = 81;

  // Phase 1: Try 180-degree rotationally symmetric pairs (i and 80 - i) for aesthetic balance
  const pairHeads: number[] = [];
  for (let i = 0; i <= 40; i++) {
    pairHeads.push(i);
  }
  shuffleInPlace(pairHeads, rng);

  for (const idxA of pairHeads) {
    if (currentClues <= targetClues) break;
    const idxB = 80 - idxA;
    const removeNeeded = idxA === idxB ? 1 : 2;
    if (currentClues - removeNeeded < targetClues) continue;

    const savedA = puzzle[idxA]!;
    const savedB = puzzle[idxB]!;
    puzzle[idxA] = 0;
    puzzle[idxB] = 0;

    if (countSolutions(puzzle, 2) === 1) {
      currentClues -= removeNeeded;
    } else {
      puzzle[idxA] = savedA;
      puzzle[idxB] = savedB;
    }
  }

  // Phase 2: Fine-grained single-cell excavation if symmetric pairs halted above targetClues
  if (currentClues > targetClues) {
    const remainingIndices: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (puzzle[i] !== 0) remainingIndices.push(i);
    }
    shuffleInPlace(remainingIndices, rng);

    for (const idx of remainingIndices) {
      if (currentClues <= targetClues) break;
      const backup = puzzle[idx]!;
      puzzle[idx] = 0;

      if (countSolutions(puzzle, 2) === 1) {
        currentClues -= 1;
      } else {
        puzzle[idx] = backup;
      }
    }
  }

  return {
    puzzle,
    solution,
    clueCount: currentClues,
    difficulty,
  };
}
