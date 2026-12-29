/* Catalog rendering: quick tabs, sidebar filters, product grid. */
import { state } from "./store.js";
import { dom, $, $$ } from "./dom.js";
import { PRODUCT_CATEGORIES, PRODUCT_LABELS } from "./data.js";
import { highlightMatch, getBadgeHTML } from "./utils.js";
import { isInCart, cartQty } from "./cart.js";
import { isFavourite } from "./favourites.js";

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

/* Quick tabs under the header. To add one, add a line here. */
export const VIEWS = [
  { id: "all", label: "All Products", test: () => true },
  { id: "new", label: "New Arrivals", test: (p) => p.badge === "New" },
  { id: "bestseller", label: "Best Sellers", test: (p) => p.badge === "Bestseller" },
  { id: "popular", label: "Popular", test: (p) => p.badge === "Popular" },
  { id: "favourites", label: "Favourites", test: (p) => isFavourite(p.id) },
];

const SORTS = {
  featured: (a, b) => (b.badge === "New") - (a.badge === "New"),
  name: (a, b) => a.name.localeCompare(b.name),
  "price-asc": (a, b) => a.price - b.price,
  "price-desc": (a, b) => b.price - a.price,
};

export const filters = {
  view: "all",
  sort: "featured",
  categories: new Set(),
  labels: new Set(),
  visualAid: false,
  minPrice: null, // null = no limit
  maxPrice: null,
};

const labelsOf = (p) => (p.labels && p.labels.length ? p.labels : ["General"]);

// ── Filtering ──────────────────────────────────────────────
// `skip` leaves one filter group out, so its own counts show what
// ticking another box in that group would give.
function matches(p, skip) {
  if (skip !== "view" && !VIEWS.find((v) => v.id === filters.view).test(p)) return false;
  if (skip !== "categories" && filters.categories.size && !filters.categories.has(p.category)) return false;
  if (skip !== "labels" && filters.labels.size && !labelsOf(p).some((l) => filters.labels.has(l))) return false;
  if (skip !== "visualAid" && filters.visualAid && !p.visualAid) return false;
  if (filters.minPrice !== null && p.price < filters.minPrice) return false;
  if (filters.maxPrice !== null && p.price > filters.maxPrice) return false;

  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return true;
  return [p.name, p.composition, p.description, p.id, p.category, ...labelsOf(p)].some((text) =>
    String(text || "").toLowerCase().includes(q)
  );
}

export function getFilteredProducts() {
  return state.products.filter((p) => matches(p)).sort(SORTS[filters.sort]);
}

export function activeFilterCount() {
  return (
    filters.categories.size +
    filters.labels.size +
    (filters.visualAid ? 1 : 0) +
    (filters.minPrice !== null || filters.maxPrice !== null ? 1 : 0)
  );
}

export function clearFilters() {
  filters.categories.clear();
  filters.labels.clear();
  filters.visualAid = false;
  filters.minPrice = filters.maxPrice = null;
}

// ── Sidebar ────────────────────────────────────────────────
const checkHTML = (group, value, text, checked, count) => `
  <label class="filter-check${count === 0 && !checked ? " is-empty" : ""}">
    <input type="checkbox" data-group="${group}" value="${value}"${checked ? " checked" : ""} />
    <span class="filter-check-text">${text}</span>
    <span class="filter-check-count">${count}</span>
  </label>`;

// Options come from the products themselves, so a new type or specialty
// shows up on its own. Known ones keep their usual order.
function renderChecks(container, group, known, valuesOf) {
  const counts = new Map();
  state.products.forEach((p) => {
    const hit = matches(p, group) ? 1 : 0;
    valuesOf(p).forEach((v) => counts.set(v, (counts.get(v) || 0) + hit));
  });
  const rank = (v) => (known.includes(v) ? known.indexOf(v) : known.length);
  const options = [...counts.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

  const focused = container.contains(document.activeElement) ? document.activeElement.value : null;
  container.innerHTML = options
    .map((v) => checkHTML(group, v, v, filters[group].has(v), counts.get(v)))
    .join("");
  if (focused !== null) [...container.querySelectorAll("input")].find((i) => i.value === focused)?.focus();
}

export function renderLabelPills() {
  renderChecks(dom.labelPills, "labels", PRODUCT_LABELS, labelsOf);
}

export function renderFilterPills() {
  renderChecks(dom.filterPills, "categories", PRODUCT_CATEGORIES, (p) => [p.category]);
}

// Most prices sit at the low end, so the slider is squared to give
// that end more room.
const STEPS = 100;
export function priceBounds() {
  const prices = state.products.map((p) => Number(p.price) || 0);
  return prices.length ? [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices))] : [0, 0];
}
export function sliderToPrice(step) {
  const [lo, hi] = priceBounds();
  return Math.round(lo + (hi - lo) * (step / STEPS) ** 2);
}
const priceToSlider = (price) => {
  const [lo, hi] = priceBounds();
  return hi === lo ? 0 : Math.round(STEPS * Math.sqrt(Math.min(1, Math.max(0, (price - lo) / (hi - lo)))));
};

function renderPrice() {
  const [lo, hi] = priceBounds();
  const min = filters.minPrice ?? lo;
  const max = filters.maxPrice ?? hi;
  const from = priceToSlider(min);
  const to = priceToSlider(max);
  // Leave whatever the customer is dragging or typing in alone.
  const put = (sel, v) => {
    const el = $(sel);
    if (el !== document.activeElement) el.value = v;
  };
  put("#price-min-range", from);
  put("#price-max-range", to);
  put("#price-min", min);
  put("#price-max", max);
  $("#price-slider").style.cssText = `--from:${from}%;--to:${to}%`;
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
  if (filters.visualAid) add("visualAid", "", "Has visual aid");
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    const [lo, hi] = priceBounds();
    add("price", "", `₹${filters.minPrice ?? lo} – ₹${filters.maxPrice ?? hi}`);
  }
  $("#active-filters").innerHTML = chips.join("");
}

// ── Cards ──────────────────────────────────────────────────
export function cartControlHTML(id) {
  if (!isInCart(id)) {
    return `<button class="add-to-cart-btn" data-id="${id}">${icon("cart")}<span>Add to Cart</span></button>`;
  }
  return `
    <div class="card-stepper" data-id="${id}">
      <button data-step="-1" aria-label="One box less">−</button>
      <input type="number" min="0" inputmode="numeric" value="${cartQty(id)}" aria-label="Boxes in cart" />
      <button data-step="1" aria-label="One box more">+</button>
    </div>`;
}

export function favButtonHTML(id) {
  const on = isFavourite(id);
  return `<button class="fav-btn${on ? " active" : ""}" data-fav="${id}" aria-pressed="${on}" aria-label="Favourite">${icon("heart")}</button>`;
}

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
        ${favButtonHTML(p.id)}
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
        <div class="card-footer">${cartControlHTML(p.id)}</div>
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
  $("#visual-aid-filter").innerHTML = checkHTML(
    "visualAid", "", "Has visual aid", filters.visualAid,
    state.products.filter((p) => p.visualAid && matches(p, "visualAid")).length
  );
  renderViews();
  renderPrice();
  renderChips();

  if (list.length === 0) {
    const noFavs = filters.view === "favourites" && !state.products.some((p) => isFavourite(p.id));
    dom.productGrid.innerHTML = `
      <div class="no-results">
        <div class="no-results-icon">${icon(noFavs ? "heart" : "search")}</div>
        <p>${noFavs ? "No favourites yet" : "No products found"}</p>
        <div class="no-results-hint">${noFavs ? "Tap the heart on any product to keep it here." : "Try a different search or remove some filters."}</div>
        <button class="btn-solid" data-reset>${noFavs ? "Browse all products" : "Clear search and filters"}</button>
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

/* Refresh one product's cart button without redrawing the grid. */
export function updateCardCartState(id) {
  $$(`[data-product-id="${id}"] .card-footer`).forEach((footer) => {
    const stepper = footer.querySelector(".card-stepper");
    if (stepper && isInCart(id)) stepper.querySelector("input").value = cartQty(id);
    else footer.innerHTML = cartControlHTML(id);
  });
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

export function updateUserButton() {
  if (state.currentUser) {
    dom.userLabel.textContent = state.currentUser.name || state.currentUser.phone;
    dom.userBtn.classList.add("logged-in");
  } else {
    dom.userLabel.textContent = "Login";
    dom.userBtn.classList.remove("logged-in");
  }
}
