/* Custom reminder card: medicine names and compositions on a branded portfolio sheet. */
import { COMPANIES, clean, loadAssets, drawLogo, writeLine, wrapText } from "./brand.js";
import { $ } from "./dom.js";
import { PRODUCT_LABELS } from "./data.js";
import { esc, initCardMaker } from "./card-maker.js?v=1.2";

const COLUMNS = 3;
const SIZES = [3, 6, 9, 12, 15, 18, 21, 24];
const COLORS = [
  "#F26A0F", "#8E2A7E", "#2E9E2E", "#E8141C", "#23299A", "#0D86C9",
  "#0B7A3B", "#E4068B", "#DFA000", "#5B2D8E", "#0A3B6B",
];

// The least used colour so far, so neighbours differ.
function nextColor(items) {
  const uses = (color) => items.filter((item) => item.color === color).length;
  return COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
}

const cellHTML = (item) => `
        <div class="reminder-name" contenteditable="true" role="textbox" aria-label="Medicine name" data-field="name" style="color:${item.color}">${esc(item.name)}</div>
        <div class="reminder-composition" contenteditable="true" role="textbox" aria-label="Composition" data-field="composition">${esc(item.composition)}</div>
        <div class="reminder-form" contenteditable="true" role="textbox" aria-label="Product type" data-field="form">${esc(item.form)}</div>`;

// ── Drawing ────────────────────────────────────────────────
const FRAME = "#00A99D", PAPER = "#EDF8F6", TINT = "#C9E8EA", RED = "#E30613", TEXT = "#1F2937";
const SANS = "Inter, Arial, sans-serif", SERIF = '"Times New Roman", Times, serif';
const WIDTH = 1600, SIDE = 52, TOP = 76, HEADER = 250, FOOTER = 100;
const MARGIN = 14, GAP_X = 12, GAP_Y = 28, PAD_X = 26, PAD_Y = 22, MIN_HEIGHT = 186;
const CELL = (WIDTH - SIDE * 2 - MARGIN * 2 - GAP_X * (COLUMNS - 1)) / COLUMNS;
const INNER = CELL - PAD_X * 2;

const nameFont = (size) => `900 ${size}px ${SANS}`;
const textFont = (size) => `400 ${size}px ${SANS}`;
const formFont = (size) => `700 ${size}px ${SANS}`;

/* Works out the text sizes and lines of one box. */
function layoutCell(ctx, item) {
  const width = (font, text) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };

  // The name goes on one line if it can, in smaller letters when it is long.
  const nameText = item.name.toUpperCase();
  let nameSize = 48;
  while (nameSize > 32 && width(nameFont(nameSize), nameText) > INNER) nameSize -= 2;
  ctx.font = nameFont(nameSize);
  const name = wrapText(ctx, nameText, INNER);

  let size, lines;
  for (size of [25, 22, 19]) {
    ctx.font = textFont(size);
    lines = wrapText(ctx, item.composition, INNER);
    if (lines.length <= 3) break;
  }

  // The product type ends the last line, or gets its own when there is no room.
  const form = item.form || "";
  const formWidth = form ? Math.min(width(formFont(size), form), INNER) : 0;
  const space = 12;
  const lastWidth = lines.length ? width(textFont(size), lines.at(-1)) : 0;
  if (form && (!lines.length || lastWidth + space + formWidth > INNER)) lines.push("");
  const endWidth = lines.length ? width(textFont(size), lines.at(-1)) : 0;

  const block = Math.max(
    0,
    ...name.map((line) => width(nameFont(nameSize), line)),
    ...lines.map((line) => width(textFont(size), line)),
    form ? endWidth + space + formWidth : 0
  );
  const nameLine = nameSize * 1.15, textLine = size * 1.3;
  return {
    item, name, nameSize, nameLine, lines, size, textLine, form, formWidth,
    block: Math.min(block, INNER),
    height: name.length * nameLine + (lines.length ? 6 : 0) + lines.length * textLine,
  };
}

function drawCell(ctx, cell, left, top, height, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(left, top, CELL, height, 30);
  ctx.fill();

  // Text is left aligned, in a block that sits in the middle of the box.
  const x = left + (CELL - cell.block) / 2;
  let y = top + (height - cell.height) / 2;
  ctx.textAlign = "left";
  ctx.font = nameFont(cell.nameSize);
  ctx.fillStyle = cell.item.color;
  cell.name.forEach((line) => {
    ctx.fillText(line, x, y + cell.nameLine / 2);
    y += cell.nameLine;
  });
  y += 6;
  ctx.fillStyle = TEXT;
  ctx.font = textFont(cell.size);
  cell.lines.forEach((line, i) => ctx.fillText(line, x, y + cell.textLine * (i + 0.5)));
  if (cell.form) {
    ctx.font = formFont(cell.size);
    ctx.fillText(cell.form, x + cell.block - cell.formWidth, y + cell.textLine * (cell.lines.length - 0.5), INNER);
  }
}

function drawHeader(ctx, specialty) {
  const middle = WIDTH / 2, y = TOP + HEADER / 2 - 8;
  drawLogo(ctx, COMPANIES[0].name, SIDE + 142, y, 150);

  ctx.textAlign = "center";
  // "PEDIATRIC PRODUCT" on one line, with only the specialty in red.
  const first = specialty ? `${specialty.toUpperCase()} ` : "";
  let size = 48, redWidth, width;
  do {
    size -= 2;
    ctx.font = `bold ${size}px ${SERIF}`;
    redWidth = ctx.measureText(first).width;
    ctx.font = `${size}px ${SERIF}`;
    width = redWidth + ctx.measureText("PRODUCT").width;
  } while (width > 760 && size > 20);
  ctx.fillStyle = TEXT;
  ctx.fillText("PORTFOLIO", middle, y + 27);
  ctx.textAlign = "left";
  ctx.fillText("PRODUCT", middle - width / 2 + redWidth, y - 27);
  ctx.font = `bold ${size}px ${SERIF}`;
  ctx.fillStyle = RED;
  ctx.fillText(first, middle - width / 2, y - 27);

  ctx.textAlign = "center";
  ["Request", "For", "Today..."].forEach((line, i) =>
    writeLine(ctx, line, WIDTH - SIDE - 120, y + (i - 1) * 48, { size: 42, font: SERIF, style: "bold", color: RED })
  );

  ctx.fillStyle = FRAME;
  ctx.fillRect(SIDE, TOP + HEADER - 12, WIDTH - SIDE * 2, 3);
  ctx.fillRect(SIDE, TOP + HEADER - 5, WIDTH - SIDE * 2, 2);
}

function drawFooter(ctx, specialty, height) {
  const y = height - FOOTER / 2;
  ctx.textAlign = "center";
  const text = `A Comprehensive Range of ${specialty ? `${specialty} ` : ""}Formulations`;
  writeLine(ctx, text, WIDTH / 2, y, { size: 36, font: SANS, style: "500", color: "#fff", maxWidth: 1000 });
  ["THANK YOU...", "DOCTOR"].forEach((line, i) =>
    writeLine(ctx, line, WIDTH - SIDE - 110, y + (i ? 18 : -18), { size: 29, font: SANS, style: "600", color: "#FFE600" })
  );
}

async function drawCard(list) {
  await Promise.all([
    loadAssets(),
    ...[nameFont(48), textFont(25), formFont(25), `500 36px ${SANS}`, `600 29px ${SANS}`].map((font) =>
      document.fonts.load(font).catch(() => {})
    ),
  ]);
  const specialty = clean($("#reminder-specialty"));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const cells = list.map((item) => layoutCell(ctx, item));
  const rows = [];
  for (let i = 0; i < cells.length; i += COLUMNS) {
    const row = cells.slice(i, i + COLUMNS);
    rows.push({ row, height: Math.max(MIN_HEIGHT, ...row.map((c) => c.height + PAD_Y * 2)) });
  }

  canvas.width = WIDTH;
  canvas.height = Math.ceil(TOP + HEADER + rows.reduce((sum, r) => sum + r.height + GAP_Y, GAP_Y) + FOOTER);
  ctx.fillStyle = FRAME;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = PAPER;
  ctx.fillRect(SIDE, TOP, WIDTH - SIDE * 2, canvas.height - TOP - FOOTER);
  ctx.textBaseline = "middle";
  drawHeader(ctx, specialty);
  drawFooter(ctx, specialty, canvas.height);

  let top = TOP + HEADER + GAP_Y;
  rows.forEach(({ row, height }) => {
    // A row that isn't full sits in the middle.
    const rowWidth = row.length * CELL + (row.length - 1) * GAP_X;
    row.forEach((cell, i) => {
      const isCorner = cell === cells[0] || cell === cells.at(-1);
      drawCell(ctx, cell, (WIDTH - rowWidth) / 2 + i * (CELL + GAP_X), top, height, isCorner ? TINT : "#fff");
    });
    top += height + GAP_Y;
  });
  return canvas;
}

export function initReminderCard() {
  $("#reminder-specialties").innerHTML = PRODUCT_LABELS.filter((l) => l !== "All")
    .map((l) => `<option value="${l}"></option>`)
    .join("");
  initCardMaker({
    prefix: "reminder",
    sizes: SIZES,
    toItem: (p, items) => ({ composition: (p.composition || "").trim(), form: p.category || "", color: nextColor(items) }),
    cellHTML,
    draw: drawCard,
    fileName: "Reminder card.png",
  });
}
