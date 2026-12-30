/*
 * The search box and grid shared by the reminder card pages: pick medicines
 * by name, correct them on the card, then save the card as an image.
 */
import { state } from "./store.js";
import { $ } from "./dom.js";
import { showToast } from "./utils.js";
import { saveCanvas } from "./brand.js";

const MAX_RESULTS = 30;

export const esc = (text) =>
  String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/*
 * prefix    start of the page's element ids, e.g. "reminder" for #reminder-grid
 * sizes     how many medicines a card can hold; starts at the second one
 * toItem    turns a product into what the card keeps; gets the items so far
 * cellHTML  inside of a filled slot; text with data-field="x" edits item.x
 * draw      draws the items, returns a canvas
 * fileName  name of the downloaded file, .png or .jpg
 */
export function initCardMaker({ prefix, sizes, toItem, cellHTML, draw, fileName }) {
  let size = sizes[1];
  let items = [];
  let results = [];
  let highlighted = 0;

  const searchInput = $(`#${prefix}-search`);
  const resultsEl = $(`#${prefix}-results`);
  const gridEl = $(`#${prefix}-grid`);
  const sizeSelect = $(`#${prefix}-size`);
  const downloadBtn = $(`#${prefix}-download`);

  // Choosing a smaller card hides the extra medicines; a bigger one brings them back.
  const shown = () => items.slice(0, size);

  function renderCard() {
    const cells = shown().map(
      (item, i) => `
      <div class="reminder-cell" data-index="${i}">
        <button class="reminder-remove" aria-label="Remove ${esc(item.name)}" title="Remove"><svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg></button>
        ${cellHTML(item)}
      </div>`
    );
    while (cells.length < size) cells.push(`<button class="reminder-cell is-empty" data-add>Add medicine</button>`);
    gridEl.innerHTML = cells.join("");
    $(`#${prefix}-count`).textContent = `${shown().length} of ${size} added`;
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
              `<div class="reminder-result" role="option" id="${prefix}-result-${i}" data-index="${i}"><strong>${esc(p.name)}</strong><small>${esc(p.composition)}</small></div>`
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
    items.push({ id: p.id, name: p.name.trim(), ...toItem(p, items) });
    searchInput.value = "";
    closeResults();
    renderCard();
    searchInput.focus();
  }

  async function downloadCard() {
    const label = downloadBtn.querySelector("span");
    const text = label.textContent;
    downloadBtn.disabled = true;
    label.textContent = "Preparing…";
    try {
      await saveCanvas(await draw(shown()), fileName, "Reminder card downloaded");
    } catch (e) {
      console.error("Reminder card failed:", e);
      showToast("error", "Download failed", "Please check your connection and try again.");
    } finally {
      label.textContent = text;
      downloadBtn.disabled = items.length === 0;
    }
  }

  // ── Events ───────────────────────────────────────────────
  sizeSelect.innerHTML = sizes.map((n) => `<option${n === size ? " selected" : ""}>${n}</option>`).join("");
  sizeSelect.addEventListener("change", (e) => {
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
  // Text can be corrected on the card itself.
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
