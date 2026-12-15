import type { SudokuSnapshot } from "./types";

const PALETTE = {
  paper: "#FAF9F6",
  peerShade: "#EFECE4",
  sameDigitShade: "#D6ECE3",
  selectedShade: "#56C29C",
  conflictShade: "#FADBD8",
  conflictText: "#B03A2E",
  charcoal: "#111312",
  emeraldDeep: "#1B634B",
  noteMuted: "#59605D",
  thinGrid: "#D0CEC5",
};

export class SudokuRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sizePx = 540;
  private readonly cellPx = 60;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to initialize 2D context");
    }
    this.ctx = ctx;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = this.sizePx * dpr;
    canvas.height = this.sizePx * dpr;
    this.ctx.scale(dpr, dpr);
  }

  public clientToIndex(
    clientX: number,
    clientY: number,
    canvas: HTMLCanvasElement
  ): number | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const normX = (clientX - rect.left) / rect.width;
    const normY = (clientY - rect.top) / rect.height;
    if (normX < 0 || normX >= 1 || normY < 0 || normY >= 1) return null;
    const col = Math.floor(normX * 9);
    const row = Math.floor(normY * 9);
    return row * 9 + col;
  }

  public render(snap: SudokuSnapshot): void {
    const { ctx, cellPx, sizePx } = this;
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, sizePx, sizePx);

    const selCell = snap.cells[snap.selectedIndex]!;
    const activeDigit = selCell.value;

    // 1. Cell background highlights
    for (const cell of snap.cells) {
      const x = cell.col * cellPx;
      const y = cell.row * cellPx;

      const isSelected = cell.index === snap.selectedIndex;
      const isPeer =
        cell.row === selCell.row ||
        cell.col === selCell.col ||
        cell.box === selCell.box;
      const isSameDigit = activeDigit !== 0 && cell.value === activeDigit;

      if (isSelected) {
        ctx.fillStyle = PALETTE.selectedShade;
        ctx.fillRect(x, y, cellPx, cellPx);
      } else if (cell.hasConflict) {
        ctx.fillStyle = PALETTE.conflictShade;
        ctx.fillRect(x, y, cellPx, cellPx);
      } else if (isSameDigit) {
        ctx.fillStyle = PALETTE.sameDigitShade;
        ctx.fillRect(x, y, cellPx, cellPx);
      } else if (isPeer) {
        ctx.fillStyle = PALETTE.peerShade;
        ctx.fillRect(x, y, cellPx, cellPx);
      }

      if (snap.lastHintIndex === cell.index) {
        ctx.strokeStyle = PALETTE.emeraldDeep;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
      }
    }

    // 2. Grid lines (1px cell dividers, 3px 3x3 subgrid dividers)
    for (let i = 1; i < 9; i++) {
      const pos = i * cellPx;
      const isBoxLine = i % 3 === 0;
      ctx.strokeStyle = isBoxLine ? PALETTE.charcoal : PALETTE.thinGrid;
      ctx.lineWidth = isBoxLine ? 2.6 : 1;

      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, sizePx);
      ctx.moveTo(0, pos);
      ctx.lineTo(sizePx, pos);
      ctx.stroke();
    }

    // 3. Digits & 3x3 Pencil Notes
    for (const cell of snap.cells) {
      const x = cell.col * cellPx;
      const y = cell.row * cellPx;

      if (cell.value !== 0) {
        ctx.font = cell.given
          ? '700 26px ui-monospace, "SFMono-Regular", Menlo, monospace'
          : '600 26px ui-monospace, "SFMono-Regular", Menlo, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (cell.hasConflict) {
          ctx.fillStyle = PALETTE.conflictText;
        } else if (cell.given) {
          ctx.fillStyle = PALETTE.charcoal;
        } else {
          ctx.fillStyle = PALETTE.emeraldDeep;
        }

        ctx.fillText(String(cell.value), x + cellPx / 2, y + cellPx / 2 + 1);
      } else if (cell.notesMask !== 0) {
        ctx.fillStyle = PALETTE.noteMuted;
        ctx.font = '600 11px ui-monospace, "SFMono-Regular", Menlo, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const sub = cellPx / 3;
        for (let d = 1; d <= 9; d++) {
          if ((cell.notesMask & (1 << (d - 1))) === 0) continue;
          const nr = Math.floor((d - 1) / 3);
          const nc = (d - 1) % 3;
          ctx.fillText(
            String(d),
            x + (nc + 0.5) * sub,
            y + (nr + 0.5) * sub + 0.5
          );
        }
      }
    }

    if (snap.status === "COMPLETED") {
      this.drawCompletionBanner(snap);
    }
  }

  private drawCompletionBanner(snap: SudokuSnapshot): void {
    const { ctx, sizePx } = this;
    const cx = sizePx / 2;
    const cy = sizePx / 2;

    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillRect(cx - 190, cy - 42, 380, 84);
    ctx.strokeStyle = PALETTE.selectedShade;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 190, cy - 42, 380, 84);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = PALETTE.paper;
    ctx.font = '700 18px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillText("PUZZLE SOLVED", cx, cy - 10);

    const mins = String(Math.floor(snap.elapsedSec / 60)).padStart(2, "0");
    const secs = String(snap.elapsedSec % 60).padStart(2, "0");
    ctx.fillStyle = PALETTE.selectedShade;
    ctx.font = '500 13px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillText(
      `${snap.difficulty.toUpperCase()} | Time ${mins}:${secs}`,
      cx,
      cy + 16
    );
  }
}
