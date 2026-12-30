/* Catalog rendering: quick tabs, sidebar filters, product grid. */
import { state } from "./store.js";
import { dom, $ } from "./dom.js";
import { PRODUCT_CATEGORIES, PRODUCT_LABELS } from "./data.js";
import { highlightMatch, getBadgeHTML } from "./utils.js";

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

/* Quick tabs under the header. To add one, add a line here. */
export const VIEWS = [
  { id: "all", label: "All Products", test: () => true },
  { id: "new", label: "New Arrivals", test: (p) => p.badge === "New" },
  { id: "unique", label: "Unique", test: (p) => labelsOf(p).includes(UNIQUE) },
];

/* A specialty in the product data, but shown as a tab instead of a filter. */
const UNIQUE = "Unique";

/* Product badges offered under "More" in the sidebar. */
const BADGE_FILTERS = { Bestseller: "Best Sellers", Popular: "Popular" };

export const filters = {
  view: "all",
  categories: new Set(),
  labels: new Set(),
  badges: new Set(),
  visualAid: false,
};

export const labelsOf = (p) => (p.labels && p.labels.length ? p.labels : ["General"]);

// ── Filtering ──────────────────────────────────────────────
// `skip` leaves one filter group out, so its own counts show what
// ticking another box in that group would give.
function matches(p, skip) {
  if (skip !== "view" && !VIEWS.find((v) => v.id === filters.view).test(p)) return false;
  if (skip !== "categories" && filters.categories.size && !filters.categories.has(p.category)) return false;
  if (skip !== "labels" && filters.labels.size && !labelsOf(p).some((l) => filters.labels.has(l))) return false;
  if (skip !== "badges" && filters.badges.size && !filters.badges.has(p.badge)) return false;
  if (skip !== "visualAid" && filters.visualAid && !p.visualAid) return false;

  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return true;
  return [p.name, p.composition, p.description, p.id, p.category, ...labelsOf(p)].some((text) =>
    String(text || "").toLowerCase().includes(q)
  );
}

/* Matching products, A to Z. */
export function getFilteredProducts() {
  return state.products
    .filter((p) => matches(p))
    .sort((a, b) => a.name.trim().localeCompare(b.name.trim(), "en", { numeric: true, sensitivity: "base" }));
}

export function activeFilterCount() {
  return filters.categories.size + filters.labels.size + filters.badges.size + (filters.visualAid ? 1 : 0);
}

export function clearFilters() {
  filters.categories.clear();
  filters.labels.clear();
  filters.badges.clear();
  filters.visualAid = false;
}

// ── Sidebar ────────────────────────────────────────────────
export const checkHTML = (group, value, text, checked, count) => `
  <label class="filter-check${count === 0 && !checked ? " is-empty" : ""}">
    <input type="checkbox" data-group="${group}" value="${value}"${checked ? " checked" : ""} />
    <span class="filter-check-text">${text}</span>
    <span class="filter-check-count">${count}</span>
  </label>`;

/* Sorts filter options: the known ones in their usual order, then A to Z. */
export const knownFirst = (known) => {
  const rank = (v) => (known.includes(v) ? known.indexOf(v) : known.length);
  return (a, b) => rank(a) - rank(b) || a.localeCompare(b);
};

// Options come from the products themselves, so a new type or specialty
// shows up on its own. Known ones keep their usual order.
function renderChecks(container, group, known, valuesOf, textOf = (v) => v) {
  const counts = new Map();
  state.products.forEach((p) => {
    const hit = matches(p, group) ? 1 : 0;
    valuesOf(p).forEach((v) => counts.set(v, (counts.get(v) || 0) + hit));
  });
  const options = [...counts.keys()].sort(knownFirst(known));

  const focused = container.contains(document.activeElement) ? document.activeElement.value : null;
  container.innerHTML = options
    .map((v) => checkHTML(group, v, textOf(v), filters[group].has(v), counts.get(v)))
    .join("");
  if (focused !== null) [...container.querySelectorAll("input")].find((i) => i.value === focused)?.focus();
}

export function renderLabelPills() {
  renderChecks(dom.labelPills, "labels", PRODUCT_LABELS, (p) => labelsOf(p).filter((l) => l !== UNIQUE));
}

export function renderFilterPills() {
  renderChecks(dom.filterPills, "categories", PRODUCT_CATEGORIES, (p) => [p.category]);
}

function renderViews() {
  $("#view-tabs").innerHTML = VIEWS.map((v) => {
    const active = v.id === filters.view;
    return `<button class="view-tab${active ? " active" : ""}" data-view="${v.id}" aria-pressed="${active}">${v.label}</button>`;
  }).join("");
}

function renderChips() {
  const chips = [];
  const add = (group, value, text) =>
    chips.push(`<button class="filter-chip" data-chip="${group}" data-value="${value}" aria-label="Remove filter ${text}">${text} ${icon("close")}</button>`);
  filters.categories.forEach((c) => add("categories", c, c));
  filters.labels.forEach((l) => add("labels", l, l));
  filters.badges.forEach((b) => add("badges", b, BADGE_FILTERS[b]));
  if (filters.visualAid) add("visualAid", "", "Has visual aid");
  $("#active-filters").innerHTML = chips.join("");
}

// ── Cards ──────────────────────────────────────────────────
function cardHTML(p) {
  const imageHTML = p.visualAid
    ? `
      <div class="card-image-track">
        <div class="card-image-slide"><img src="${p.image}" alt="${p.name}" loading="lazy" decoding="async" /></div>
        <div class="card-image-slide"><img src="${p.visualAid}" alt="${p.name} visual aid" loading="lazy" decoding="async" /></div>
      </div>`
    : `<img src="${p.image}" alt="${p.name}" loading="lazy" decoding="async" />`;

  return `
    <article class="product-card" data-product-id="${p.id}">
      <div class="card-media">
        <div class="card-image${p.visualAid ? " has-visual-aid" : ""}" data-slide="0">${imageHTML}</div>
        ${getBadgeHTML(p.badge)}
        <button class="card-download" data-download aria-label="Download image of ${p.name}" title="Download image">${icon("download")}</button>
        ${p.visualAid ? `<button class="visual-aid-btn" aria-pressed="false">${icon("image")}<span>Visual aid</span></button>` : ""}
      </div>
      <div class="card-body">
        <h3 class="card-title"><button class="card-open">${highlightMatch(p.name)}</button></h3>
        <p class="card-composition">${highlightMatch(p.composition)}</p>
        <div class="card-price-row">
          <div class="card-price"><span class="currency">MRP</span> ₹${p.price.toFixed(2)}</div>
          <span class="card-tag">${p.category}</span>
        </div>
        <div class="card-packaging" title="${p.packaging}">${icon("box")}<span>${p.packaging}</span></div>
      </div>
    </article>`;
}

export function renderProducts() {
  const list = getFilteredProducts();
  const count = `${list.length} product${list.length !== 1 ? "s" : ""}`;
  const active = activeFilterCount();

  dom.productsHeading.textContent = VIEWS.find((v) => v.id === filters.view).label;
  dom.productCountEl.textContent = count;
  $("#filters-apply").textContent = `Show ${count}`;
  $("#filters-clear").disabled = active === 0;
  $("#filters-open-count").textContent = active || "";
  const badges = Object.keys(BADGE_FILTERS);
  renderChecks($("#badge-filter"), "badges", badges, (p) => badges.filter((b) => b === p.badge), (b) => BADGE_FILTERS[b]);
  $("#visual-aid-filter").innerHTML = checkHTML(
    "visualAid", "", "Has visual aid", filters.visualAid,
    state.products.filter((p) => p.visualAid && matches(p, "visualAid")).length
  );
  renderViews();
  renderChips();

  if (list.length === 0) {
    dom.productGrid.innerHTML = `
      <div class="no-results">
        <div class="no-results-icon">${icon("search")}</div>
        <p>No products found</p>
        <div class="no-results-hint">Try a different search or remove some filters.</div>
        <button class="btn-solid" data-reset>Clear search and filters</button>
      </div>`;
    return;
  }
  dom.productGrid.innerHTML = list.map(cardHTML).join("");
}

/* Call after any filter changes: updates the counts and the list. */
export function refreshCatalog() {
  renderLabelPills();
  renderFilterPills();
  renderProducts();
}

/* Switch a card between its product photo (0) and visual aid (1). */
export function setCardSlide(cardImage, index) {
  const track = cardImage.querySelector(".card-image-track");
  if (!track) return;
  cardImage.dataset.slide = String(index);
  track.style.transform = `translateX(-${index * 50}%)`;
  const btn = cardImage.parentElement.querySelector(".visual-aid-btn");
  btn.setAttribute("aria-pressed", String(index === 1));
  btn.querySelector("span").textContent = index === 1 ? "Photo" : "Visual aid";
}
