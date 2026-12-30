/* Image catalogue window: choose which products to download, by type and specialty. */
import { state } from "./store.js";
import { $ } from "./dom.js";
import { PRODUCT_CATEGORIES, PRODUCT_LABELS } from "./data.js";
import { labelsOf, checkHTML, knownFirst } from "./catalog.js?v=3.11";
import { downloadImageCatalogue } from "./exports.js?v=3.6";

const GROUPS = {
  categories: { box: "#image-catalogue-types", known: PRODUCT_CATEGORIES, valuesOf: (p) => [p.category] },
  labels: { box: "#image-catalogue-specialties", known: PRODUCT_LABELS, valuesOf: labelsOf },
};
const chosen = { categories: new Set(), labels: new Set() };

const modal = $("#image-catalogue-modal");
const downloadBtn = $("#image-catalogue-download");
let openedFrom = null;

// Nothing ticked in a group means everything in it. `skip` leaves one group
// out, so its counts show what ticking another box in it would give.
const matches = (p, skip) =>
  Object.entries(GROUPS).every(
    ([group, { valuesOf }]) =>
      group === skip || !chosen[group].size || valuesOf(p).some((v) => chosen[group].has(v))
  );

function render() {
  Object.entries(GROUPS).forEach(([group, { box, known, valuesOf }]) => {
    const counts = new Map();
    state.products.forEach((p) => {
      const hit = matches(p, group) ? 1 : 0;
      valuesOf(p).forEach((v) => counts.set(v, (counts.get(v) || 0) + hit));
    });
    const container = $(box);
    const focused = container.contains(document.activeElement) ? document.activeElement.value : null;
    container.innerHTML = [...counts.keys()]
      .sort(knownFirst(known))
      .map((v) => checkHTML(group, v, v, chosen[group].has(v), counts.get(v)))
      .join("");
    if (focused !== null) [...container.querySelectorAll("input")].find((i) => i.value === focused)?.focus();
  });

  const count = state.products.filter((p) => matches(p)).length;
  downloadBtn.disabled = count === 0;
  downloadBtn.querySelector("span").textContent =
    count === 0 ? "No products match" : `Download ${count} image${count !== 1 ? "s" : ""}`;
  $("#image-catalogue-clear").disabled = !chosen.categories.size && !chosen.labels.size;
}

function clearChoices() {
  chosen.categories.clear();
  chosen.labels.clear();
  render();
}

export function openImageCatalogue() {
  openedFrom = document.activeElement;
  clearChoices();
  modal.classList.add("open");
  $("#image-catalogue-close").focus();
}

export function closeImageCatalogue() {
  modal.classList.remove("open");
  openedFrom?.focus();
}

export function initImageCatalogue() {
  modal.addEventListener("change", (e) => {
    const { group } = e.target.dataset;
    if (!group) return;
    if (e.target.checked) chosen[group].add(e.target.value);
    else chosen[group].delete(e.target.value);
    render();
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeImageCatalogue();
  });
  $("#image-catalogue-close").addEventListener("click", closeImageCatalogue);
  $("#image-catalogue-clear").addEventListener("click", clearChoices);
  downloadBtn.addEventListener("click", () => {
    // Each product is printed once, under a specialty that was asked for.
    const specialtyOf = (p) => labelsOf(p).find((l) => chosen.labels.has(l)) || labelsOf(p)[0];
    downloadImageCatalogue(state.products.filter((p) => matches(p)), specialtyOf);
    closeImageCatalogue();
  });
}
