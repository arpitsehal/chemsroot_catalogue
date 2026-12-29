/* Product details window. */
import { state } from "./store.js";
import { $ } from "./dom.js";
import { getBadgeHTML } from "./utils.js";

export function openDetails(id, showVisualAid = false) {
  const p = state.products.find((pr) => pr.id === id);
  if (!p) return;
  const rows = [
    ["Composition", p.composition],
    ["Packaging", p.packaging],
    ["Product type", p.category],
    ["Specialty", (p.labels || []).join(", ")],
    ["Product ID", p.id],
  ].filter(([, v]) => v);

  $("#details-content").innerHTML = `
    <div class="details" data-product-id="${p.id}">
      <div class="details-media">
        <div class="details-photo-wrap">
        <img class="details-photo" src="${showVisualAid && p.visualAid ? p.visualAid : p.image}" alt="${p.name}" title="Click to zoom" />
        <button class="pill-btn image-download" data-download><svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg><span>Download</span></button>
        </div>
        ${p.visualAid ? `
        <div class="details-thumbs">
          <button data-photo="${p.image}" aria-label="Product photo"><img src="${p.image}" alt="" /></button>
          <button data-photo="${p.visualAid}" aria-label="Visual aid"><img src="${p.visualAid}" alt="" /></button>
        </div>` : ""}
      </div>
      <div class="details-info">
        ${getBadgeHTML(p.badge)}
        <h2>${p.name}</h2>
        <div class="card-price"><span class="currency">MRP</span> ₹${p.price.toFixed(2)}</div>
        ${p.description && p.description !== p.composition ? `<p class="details-description">${p.description}</p>` : ""}
        <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      </div>
    </div>`;
  $("#details-modal").classList.add("open");
  document.body.style.overflow = "hidden";
  $("#details-close").focus();
}

export function closeDetails() {
  $("#details-modal").classList.remove("open");
  document.body.style.overflow = "";
}
