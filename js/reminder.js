/* Custom reminder card: pick medicines by name, then save the card as an image. */
import { state } from "./store.js";
import { $ } from "./dom.js";
import { showToast } from "./utils.js";

const SIZES = [2, 4, 6, 8, 10, 12, 14, 16];
const COLORS = ["#008075", "#1D4ED8", "#C2410C", "#7E22CE", "#BE123C", "#15803D"];
const MAX_RESULTS = 30;

let size = 4;
let items = []; // { id, name, composition, color }
let results = [];
let highlighted = 0;

const searchInput = $("#reminder-search");
const resultsEl = $("#reminder-results");
const gridEl = $("#reminder-grid");
const downloadBtn = $("#reminder-download");

const esc = (text) =>
  String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Choosing a smaller card hides the extra medicines; a bigger one brings them back.
const shown = () => items.slice(0, size);

// ── Card preview ───────────────────────────────────────────
function renderCard() {
  const cells = shown().map(
    (item, i) => `
      <div class="reminder-cell" data-index="${i}">
        <button class="reminder-remove" aria-label="Remove ${esc(item.name)}" title="Remove"><svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg></button>
        <div class="reminder-name" contenteditable="true" role="textbox" aria-label="Medicine name" data-field="name" style="color:${item.color}">${esc(item.name)}</div>
        <div class="reminder-composition" contenteditable="true" role="textbox" aria-label="Composition" data-field="composition">${esc(item.composition)}</div>
      </div>`
  );
  while (cells.length < size) cells.push(`<button class="reminder-cell is-empty" data-add>Add medicine</button>`);
  gridEl.innerHTML = cells.join("");
  $("#reminder-count").textContent = `${shown().length} of ${size} added`;
  downloadBtn.disabled = items.length === 0;
}

// ── Search ─────────────────────────────────────────────────
function closeResults() {
  resultsEl.hidden = true;
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
}

function highlight(index) {
  highlighted = index;
  [...resultsEl.querySelectorAll("[role=option]")].forEach((el, i) => {
    el.setAttribute("aria-selected", String(i === index));
    if (i === index) {
      el.scrollIntoView({ block: "nearest" });
      searchInput.setAttribute("aria-activedescendant", el.id);
    }
  });
}

function renderResults() {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) return closeResults();
  const added = new Set(shown().map((item) => item.id));
  const position = (p) => p.name.toLowerCase().indexOf(q);
  // Names that start with the typed text come first, then A to Z.
  results = state.products
    .filter((p) => position(p) !== -1 && !added.has(p.id))
    .sort((a, b) => (position(a) > 0) - (position(b) > 0) || a.name.trim().localeCompare(b.name.trim(), "en", { numeric: true }))
    .slice(0, MAX_RESULTS);

  resultsEl.innerHTML = results.length
    ? results
        .map(
          (p, i) =>
            `<div class="reminder-result" role="option" id="reminder-result-${i}" data-index="${i}"><strong>${esc(p.name)}</strong><small>${esc(p.composition)}</small></div>`
        )
        .join("")
    : `<div class="reminder-no-result">No medicine found with this name</div>`;
  resultsEl.hidden = false;
  searchInput.setAttribute("aria-expanded", "true");
  resultsEl.scrollTop = 0;
  highlight(0);
}

function addProduct(p) {
  if (!p) return;
  if (shown().length >= size) {
    showToast("warning", "The card is full", "Choose a bigger card or remove a medicine.");
    return;
  }
  const used = items.map((item) => item.color);
  const uses = (color) => used.filter((c) => c === color).length;
  const color = COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
  items.push({ id: p.id, name: p.name.trim(), composition: (p.composition || "").trim(), color });
  searchInput.value = "";
  closeResults();
  renderCard();
  searchInput.focus();
}

// ── Image ──────────────────────────────────────────────────
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  const push = () => {
    if (line) lines.push(line);
    line = "";
  };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (ctx.measureText(joined).width <= maxWidth) {
      line = joined;
      continue;
    }
    push();
    // A single word wider than the cell is split.
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > maxWidth) push();
      line += char;
    }
  }
  push();
  return lines;
}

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

async function downloadCard() {
  downloadBtn.disabled = true;
  try {
    const canvas = await drawCard(shown());
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Could not create the image");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "Reminder card.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    showToast("success", "Reminder card downloaded");
  } catch (e) {
    console.error("Reminder card download failed:", e);
    showToast("error", "Download failed", "Please try again.");
  } finally {
    downloadBtn.disabled = items.length === 0;
  }
}

// ── Events ─────────────────────────────────────────────────
export function initReminderCard() {
  $("#reminder-size").innerHTML = SIZES.map((n) => `<option${n === size ? " selected" : ""}>${n}</option>`).join("");
  $("#reminder-size").addEventListener("change", (e) => {
    size = Number(e.target.value);
    renderCard();
  });

  searchInput.addEventListener("input", renderResults);
  searchInput.addEventListener("focus", renderResults);
  searchInput.addEventListener("blur", closeResults);
  searchInput.addEventListener("keydown", (e) => {
    if (resultsEl.hidden) return;
    if (e.key === "Escape") closeResults();
    else if (e.key === "Enter") addProduct(results[highlighted]);
    else if (e.key === "ArrowDown" && results.length) highlight((highlighted + 1) % results.length);
    else if (e.key === "ArrowUp" && results.length) highlight((highlighted - 1 + results.length) % results.length);
    else return;
    e.preventDefault();
  });
  // Keep the search box focused, so the list is still open when the click lands.
  resultsEl.addEventListener("mousedown", (e) => e.preventDefault());
  resultsEl.addEventListener("click", (e) => {
    const result = e.target.closest(".reminder-result");
    if (result) addProduct(results[result.dataset.index]);
  });

  gridEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-add]")) searchInput.focus();
    if (!e.target.closest(".reminder-remove")) return;
    items.splice(Number(e.target.closest(".reminder-cell").dataset.index), 1);
    renderCard();
  });
  // Name and composition can be corrected on the card itself.
  gridEl.addEventListener("input", (e) => {
    const { field } = e.target.dataset;
    if (field) items[e.target.closest(".reminder-cell").dataset.index][field] = e.target.textContent.trim();
  });
  gridEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.dataset.field) return;
    e.preventDefault();
    e.target.blur();
  });
  gridEl.addEventListener("paste", (e) => {
    if (!e.target.closest("[data-field]")) return;
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " "));
  });

  downloadBtn.addEventListener("click", downloadCard);
  renderCard();
}
