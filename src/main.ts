import { SudokuEngine } from "./engine";
import { SudokuRenderer } from "./renderer";
import type { SudokuDifficulty } from "./types";

function bootstrap(): void {
  const canvas = document.getElementById("sudoku-canvas") as HTMLCanvasElement | null;
  const diffSelect = document.getElementById(
    "difficulty-select"
  ) as HTMLSelectElement | null;
  const notesBtn = document.getElementById("notes-btn") as HTMLButtonElement | null;
  const undoBtn = document.getElementById("undo-btn") as HTMLButtonElement | null;
  const redoBtn = document.getElementById("redo-btn") as HTMLButtonElement | null;
  const hintBtn = document.getElementById("hint-btn") as HTMLButtonElement | null;
  const solveBtn = document.getElementById("solve-btn") as HTMLButtonElement | null;
  const newBtn = document.getElementById("new-btn") as HTMLButtonElement | null;

  const statusVal = document.getElementById("status-val");
  const timerVal = document.getElementById("timer-val");
  const filledVal = document.getElementById("filled-val");
  const conflictsVal = document.getElementById("conflicts-val");
  const padButtons = document.querySelectorAll<HTMLButtonElement>(".pad-btn");

  if (!canvas) {
    throw new Error("Missing #sudoku-canvas element");
  }

  const engine = new SudokuEngine("medium");
  const renderer = new SudokuRenderer(canvas);

  const syncUi = (): void => {
    const snap = engine.getSnapshot();
    renderer.render(snap);

    if (statusVal) statusVal.textContent = snap.status;
    if (timerVal) {
      const m = String(Math.floor(snap.elapsedSec / 60)).padStart(2, "0");
      const s = String(snap.elapsedSec % 60).padStart(2, "0");
      timerVal.textContent = `${m}:${s}`;
    }
    if (filledVal) filledVal.textContent = `${snap.filledCount} / 81`;
    if (conflictsVal) conflictsVal.textContent = String(snap.conflictCount);
    if (notesBtn) {
      notesBtn.textContent = `Notes: ${snap.notesMode ? "On" : "Off"}`;
      notesBtn.classList.toggle("btn-active", snap.notesMode);
    }
    if (undoBtn) undoBtn.disabled = !snap.canUndo;
    if (redoBtn) redoBtn.disabled = !snap.canRedo;
  };

  canvas.addEventListener("click", (e) => {
    const idx = renderer.clientToIndex(e.clientX, e.clientY, canvas);
    if (idx !== null) {
      engine.selectCell(idx);
      syncUi();
    }
  });

  padButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const digit = Number.parseInt(btn.dataset.digit ?? "0", 10);
      if (Number.isFinite(digit)) {
        engine.inputDigit(digit);
        syncUi();
      }
    });
  });

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") {
      e.preventDefault();
      if (e.shiftKey) {
        engine.redo();
      } else {
        engine.undo();
      }
      syncUi();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") {
      e.preventDefault();
      engine.redo();
      syncUi();
      return;
    }

    switch (e.code) {
      case "ArrowUp":
      case "KeyW":
        e.preventDefault();
        engine.moveSelection(-1, 0);
        syncUi();
        return;
      case "ArrowDown":
      case "KeyS":
        e.preventDefault();
        engine.moveSelection(1, 0);
        syncUi();
        return;
      case "ArrowLeft":
      case "KeyA":
        e.preventDefault();
        engine.moveSelection(0, -1);
        syncUi();
        return;
      case "ArrowRight":
      case "KeyD":
        e.preventDefault();
        engine.moveSelection(0, 1);
        syncUi();
        return;
      case "Backspace":
      case "Delete":
      case "Digit0":
      case "Numpad0":
        e.preventDefault();
        engine.inputDigit(0);
        syncUi();
        return;
      case "KeyN":
        if (!e.repeat) {
          engine.toggleNotesMode();
          syncUi();
        }
        return;
    }

    if (e.key >= "1" && e.key <= "9") {
      e.preventDefault();
      engine.inputDigit(Number.parseInt(e.key, 10));
      syncUi();
    }
  });

  notesBtn?.addEventListener("click", () => {
    engine.toggleNotesMode();
    syncUi();
  });

  undoBtn?.addEventListener("click", () => {
    engine.undo();
    syncUi();
  });

  redoBtn?.addEventListener("click", () => {
    engine.redo();
    syncUi();
  });

  hintBtn?.addEventListener("click", () => {
    engine.applySmartHint();
    syncUi();
  });

  solveBtn?.addEventListener("click", () => {
    engine.solveEntireBoard();
    syncUi();
  });

  newBtn?.addEventListener("click", () => {
    const diff = (diffSelect?.value as SudokuDifficulty | undefined) ?? "medium";
    engine.startNewPuzzle(diff);
    syncUi();
  });

  diffSelect?.addEventListener("change", () => {
    engine.startNewPuzzle(diffSelect.value as SudokuDifficulty);
    syncUi();
  });

  let prev = performance.now();
  const loop = (now: number): void => {
    const dt = (now - prev) / 1000;
    prev = now;
    const before = engine.getSnapshot().elapsedSec;
    engine.tickTimer(dt);
    if (engine.getSnapshot().elapsedSec !== before) {
      syncUi();
    }
    requestAnimationFrame(loop);
  };

  syncUi();
  requestAnimationFrame(loop);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  bootstrap();
}
