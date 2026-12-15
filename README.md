# game-sudoku

HTML5 Canvas $9 	imes 9$ Sudoku puzzle generator, interactive deduction workbench, and 9-bit bitmask Minimum Remaining Values (MRV) backtracking solver written in strict TypeScript, guaranteeing provably unique solutions across every generated board.

Live Demo: `https://jmjlabs.github.io/game-sudoku/`

---

## System Intention & Functional Specification

The engineering goal of `game-sudoku` is to combine an exact constraint-satisfaction solver, a uniqueness-verified puzzle generator, and an ergonomic $9 	imes 9$ Canvas interface with zero external dependencies:

1. **$9 	imes 9$ Subgrid Canvas & Relational Highlighting:** Renders the 81-cell grid partitioned into nine $3 	imes 3$ boxes with subtle visual shading for the selected cell's 20 row/column/box peers, matching placed digits across the board, and real-time duplicate conflict alerts.
2. **Provably Unique-Solution Puzzle Generator:** Synthesizes fresh Easy (`~40 clues`), Medium (`~32 clues`), and Hard (`~26 clues`) boards by excavating symmetric clue pairs from a randomized full grid while asserting `countSolutions(grid, 2) === 1` on every candidate removal.
3. **Bitmask MRV Backtracking Solver:** Evaluates row, column, and $3 	imes 3$ box constraints in $O(1)$ bitwise operations (`Uint16Array` 9-bit masks) and branches strictly on the cell with Minimum Remaining Values (MRV / naked-single priority).
4. **Interactive Gameplay, Pencil Notes & Auto-Pruning:** Enforces immutability on initial clues, supports 9-candidate pencil marks per cell, automatically prunes invalidated peer pencil notes whenever a digit is committed, and provides a full lossless Undo/Redo stack.
5. **Smart MRV Hint, Full Board Solve & Completion Validation:** Identifies and repairs erroneous entries or fills the tightest-constrained empty cell on hint requests, supports instant solver completion, and transitions to `COMPLETED` once all 81 cells satisfy Latin-square and $3 	imes 3$ subgrid invariants.

---

## Architecture & Data Flow

```text
+--------------------------+     +-----------------------------------+
|  Keyboard / Canvas / Pad |     |   Unique Puzzle Generator         |
| (Navigate, 1-9, Notes,   |     | - Randomized full grid synthesis  |
|  Undo/Redo, Hint, Solve) |     | - 180-deg symmetric clue digging  |
+------------+-------------+     | - countSolutions(g, 2) === 1 gate |
             |                   +-----------------+-----------------+
             |                                     |
             +------------------+------------------+
                                |
                                v
+---------------------------------------------------------------------------+
|                          SudokuEngine (81-Cell)                           |
|  - givenMask (Uint8Array), values (number[81]), notes (Uint16Array[81])   |
|  - Automatic 20-peer candidate note bitmask pruning                       |
|  - Snapshot Undo / Redo stacks & real-time conflict detector              |
+--------------------+----------------------------------+-------------------+
                     |                                  |
                     v                                  v
      +------------------------------+   +------------------------------+
      |  Bitmask MRV Solver Core     |   |      SudokuRenderer (2D)     |
      | - 9-bit row/col/box masks    |   | - Peer & same-digit shading  |
      | - O(1) candidate bit ops     |   | - 3x3 mini pencil-note grid  |
      +------------------------------+   +------------------------------+
```

---

## Module Responsibilities

| Module | Path | Responsibility |
| :--- | :--- | :--- |
| **Types & Contracts** | `src/types.ts` | Difficulty tiers, 81-cell flat grid aliases, Undo/Redo edit snapshots, and per-cell render descriptors. |
| **Bitmask MRV Solver** | `src/solver.ts` | 9-bit `rowMask` / `colMask` / `boxMask` constraint propagation, MRV variable ordering, `solveSudoku`, `countSolutions`, and conflict indexing. |
| **Unique Generator** | `src/generator.ts` | Randomized base-solution builder and two-phase rotational-symmetry + single-cell clue excavator guarded by uniqueness verification. |
| **Gameplay Engine** | `src/engine.ts` | Given-clue protection, value & pencil-note mutations, automatic 20-peer note pruning, Undo/Redo stacks, Smart MRV hints, and victory checks. |
| **Canvas Renderer** | `src/renderer.ts` | HiDPI 2D Canvas renderer drawing $3 	imes 3$ masonry borders, relational peer/digit highlights, conflict badges, and $3 	imes 3$ sub-cell pencil marks. |
| **UI Controller** | `src/main.ts` | WASD/Arrow grid navigation, numeric & numpad entry, `Ctrl+Z` / `Ctrl+Y` history bindings, and on-screen digit pad for touch devices. |

---

## Design Decisions & Trade-offs

1. **9-Bit Integer Constraint Masks + MRV Branching vs. Naive Row-Order Backtracking**
   - *Decision:* Represent available digits for cell $(r, c, b)$ as `0x1FF & ~(rowMask[r] | colMask[c] | boxMask[b])` and always branch on the cell with minimum `popcount9(avail)`.
   - *Trade-off:* Adds an $O(81)$ linear scan per search node to select the tightest cell (halting immediately whenever `popcount === 1`), collapsing the effective branching factor so even 21-clue benchmark boards (Arto Inkala's puzzle) solve in `< 4 ms` instead of stalling the browser thread.
2. **Two-Phase Rotational-Symmetry Clue Excavation with Uniqueness Gate**
   - *Decision:* First attempt removing 180°-symmetric clue pairs `(i, 80 - i)`, reverting any dig where `countSolutions(puzzle, 2) !== 1`, then run a single-cell pass to hit exact target clue density (`26` for Hard).
   - *Trade-off:* Runs ~45 uniqueness checks during `New Puzzle` creation (`~12–25 ms` total via the bitmask MRV counter), guaranteeing players never encounter frustrating 50/50 multi-solution endgame guesses while keeping boards visually symmetric.
3. **`Uint16Array` Bitmasks for Pencil Notes + Automatic Peer Pruning**
   - *Decision:* Pack all 9 candidate pencil marks of a cell into bits `0..8` of a single `uint16` and mask off `~(1 << (digit - 1))` across all 20 peers when a digit is entered—capturing the full `Uint16Array` inside `EditSnapshot` before mutation.
   - *Trade-off:* Consumes just `162 bytes` per Undo frame, making automatic peer note cleanup completely reversible via `Ctrl+Z`.

---

## Time & Space Complexity

| Operation | Time Complexity | Space Complexity | Notes |
| :--- | :---: | :---: | :--- |
| Candidate Lookup (`avail`) | $O(1)$ | $O(1)$ | Bitwise OR/NOT over three `Uint16Array(9)` entries. |
| Conflict Scan | $O(N)$ | $O(N)$ | $N = 81$ fixed cells across 9 rows, 9 columns, and 9 boxes. |
| MRV Backtracking Solve | $O(9^E)$ worst / $\ll 10^4$ nodes typical | $O(E)$ | $E \le 64$ empty cells; MRV naked-single propagation prunes exponentially. |
| Unique Puzzle Generation | $O(K \cdot T_{	ext{count}})$ | $O(N)$ | $K \le 60$ bounded uniqueness probes (`limit = 2`). |
| Undo / Redo Snapshot | $O(N)$ | $O(H \cdot N)$ | Copies 81 numbers + 81 `uint16` note masks per edit ($H$ history steps). |

---

## Edge Cases Handled

- **Ambiguous Multi-Solution Boards Rejected at Generation:** `countSolutions(grid, 2)` short-circuits immediately upon discovering a second valid completion (`solutions >= 2`), restoring the excavated clue before proceeding.
- **Immutable Initial Clues:** Pressing `1–9`, `Backspace`, or `0` on a pre-filled clue cell is rejected at the engine layer without polluting the Undo history stack.
- **Hint Request While User Has Erroneous Entries:** If a player entered an incorrect non-conflicting digit earlier, local empty-cell candidate masks could appear dead-ended; `applySmartHint` prioritizes repairing the first cell that diverges from `solution` before filling new empty cells.
- **Reversible Automatic Peer Note Pruning:** Undoing a digit placement restores every peer pencil mark that was automatically cleared by that placement.

---

## Usage & Verification Commands

```bash
# Install dependencies
bun install

# Typecheck strict TypeScript (zero emit)
make lint

# Run unit & integration test suite (Solver, Uniqueness, Generator, Gameplay)
make test

# Build production static bundle into ./dist
make build

# Preview production bundle locally
make serve
```

---

## Key Engineering Learnings

- **MRV Variable Ordering Outweighs Complex Naked/Hidden Pair Heuristics at $N=81$:** Simply picking the cell with fewest remaining bits and short-circuiting on `cnt === 1` achieves instant browser-native solving and uniqueness counting without thousands of lines of human-style inference rules.
- **Early Exit at `limit = 2` Makes Uniqueness Proving Fast:** Proving uniqueness never requires enumerating all solutions of an under-constrained board; terminating the recursion the instant a *second* leaf is reached bounds runtime tightly even when testing wide-open early digs.

---

## License

MIT License © 2026 Jinto Josan / jmjlabs
