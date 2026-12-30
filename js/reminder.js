/* Custom reminder card: medicine names and compositions as text. */
import { wrapText } from "./brand.js";
import { esc, initCardMaker } from "./card-maker.js?v=1.1";

const COLORS = ["#008075", "#1D4ED8", "#C2410C", "#7E22CE", "#BE123C", "#15803D"];

// The least used colour so far, so neighbours differ.
function nextColor(items) {
  const uses = (color) => items.filter((item) => item.color === color).length;
  return COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
}

const cellHTML = (item) => `
        <div class="reminder-name" contenteditable="true" role="textbox" aria-label="Medicine name" data-field="name" style="color:${item.color}">${esc(item.name)}</div>
        <div class="reminder-composition" contenteditable="true" role="textbox" aria-label="Composition" data-field="composition">${esc(item.composition)}</div>`;

async function drawCard(list) {
  const WIDTH = 1600, MARGIN = 40, GAP = 24, PAD = 32, MIN_HEIGHT = 230;
  const NAME = { font: "800 54px Inter, sans-serif", line: 64 };
  const COMPOSITION = { font: "500 28px Inter, sans-serif", line: 40 };
  const cellWidth = (WIDTH - MARGIN * 2 - GAP) / 2;
  await Promise.all([NAME, COMPOSITION].map((style) => document.fonts.load(style.font).catch(() => {})));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const cells = list.map((item) => {
    ctx.font = NAME.font;
    const name = wrapText(ctx, item.name, cellWidth - PAD * 2);
    ctx.font = COMPOSITION.font;
    const composition = wrapText(ctx, item.composition, cellWidth - PAD * 2);
    const textHeight = name.length * NAME.line + (composition.length ? 10 : 0) + composition.length * COMPOSITION.line;
    return { item, name, composition, textHeight };
  });
  const rows = [];
  for (let i = 0; i < cells.length; i += 2) {
    const row = cells.slice(i, i + 2);
    rows.push({ row, height: Math.max(MIN_HEIGHT, ...row.map((c) => c.textHeight + PAD * 2)) });
  }

  canvas.width = WIDTH;
  canvas.height = MARGIN * 2 + GAP * (rows.length - 1) + rows.reduce((sum, r) => sum + r.height, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let top = MARGIN;
  rows.forEach(({ row, height }) => {
    row.forEach((cell, i) => {
      // A medicine alone on its row sits in the middle.
      const left = row.length === 1 ? (WIDTH - cellWidth) / 2 : MARGIN + i * (cellWidth + GAP);
      ctx.strokeStyle = "#D7DEE7";
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, cellWidth, height);

      let y = top + (height - cell.textHeight) / 2;
      const drawLines = (lines, style, color) => {
        ctx.font = style.font;
        ctx.fillStyle = color;
        lines.forEach((line) => {
          ctx.fillText(line, left + cellWidth / 2, y + style.line / 2);
          y += style.line;
        });
      };
      drawLines(cell.name, NAME, cell.item.color);
      y += 10;
      drawLines(cell.composition, COMPOSITION, "#1F2937");
    });
    top += height + GAP;
  });
  return canvas;
}

export function initReminderCard() {
  initCardMaker({
    prefix: "reminder",
    toItem: (p, items) => ({ composition: (p.composition || "").trim(), color: nextColor(items) }),
    cellHTML,
    draw: drawCard,
    fileName: "Reminder card.png",
  });
}
