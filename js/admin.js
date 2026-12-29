/* Admin: login, panel, product CRUD, orders, bulk CSV upload. */
import { state, saveToStorage } from "./store.js";
import { dom, $ } from "./dom.js";
import { CATEGORY_IMAGES, ADMIN_CREDENTIALS } from "./data.js";
import { showToast, formatDate } from "./utils.js";
import { renderProducts, renderLabelPills, renderFilterPills } from "./catalog.js?v=3.8";
import { useRemote, deleteProductRemote, upsertProductsRemote, uploadProductImageToStorage, fetchOrdersFromRemote } from "./supabase.js?v=3.11";

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

// ── Selected-label chips on the add/edit form ──────────────
export function renderFormLabels() {
  dom.formSelectedLabelsContainer.innerHTML = state.currentFormLabels
    .map((l) => `<button type="button" class="filter-chip" data-remove-label="${l}" aria-label="Remove ${l}">${l} ${icon("close")}</button>`)
    .join("");
  populateAdminFilters();
}

export function removeFormLabel(lbl) {
  state.currentFormLabels = state.currentFormLabels.filter((l) => l !== lbl);
  renderFormLabels();
}

// ── Login ──────────────────────────────────────────────────
export function openAdminLogin() {
  dom.adminLoginModal.classList.add("open");
  document.body.style.overflow = "hidden";
  dom.adminLoginError.textContent = "";
  dom.adminUsername.value = "";
  dom.adminPassword.value = "";
  dom.adminLoginBtn.disabled = true;
}

export function closeAdminLogin() {
  dom.adminLoginModal.classList.remove("open");
  document.body.style.overflow = "";
}

export function validateAdminForm() {
  dom.adminLoginBtn.disabled = !dom.adminUsername.value.trim() || !dom.adminPassword.value.trim();
}

export function attemptAdminLogin() {
  const user = dom.adminUsername.value.trim();
  const pass = dom.adminPassword.value.trim();
  if (user === ADMIN_CREDENTIALS.username && pass === ADMIN_CREDENTIALS.password) {
    state.isAdmin = true;
    closeAdminLogin();
    openAdminPanel();
    showToast("success", "Admin Login", "Welcome to the dashboard");
  } else {
    dom.adminLoginError.textContent = "Wrong username or password.";
    dom.adminPassword.value = "";
    dom.adminLoginBtn.disabled = true;
  }
}

// ── Panel ──────────────────────────────────────────────────
export function openAdminPanel() {
  dom.adminPanel.classList.add("open");
  document.body.style.overflow = "hidden";
  switchAdminTab("products");
  // Orders hold customer details, so they are only loaded here, never for visitors.
  if (useRemote) fetchOrdersFromRemote().then(renderAdminOrders);
}

export function closeAdminPanel() {
  dom.adminPanel.classList.remove("open");
  document.body.style.overflow = "";
}

export function switchAdminTab(tab, skipReset) {
  dom.adminTabBtns.forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === (tab === "add" ? "products" : tab)));
  dom.adminProductsTab.classList.toggle("active", tab === "products");
  dom.adminOrdersTab.classList.toggle("active", tab === "orders");
  dom.adminAddTab.classList.toggle("active", tab === "add");

  if (tab === "add" && !skipReset) resetAdminForm();
  if (tab === "products") renderAdminProducts();
  if (tab === "orders") renderAdminOrders();
}

// ── Filters / selects ──────────────────────────────────────
// Rebuilds a select's options without losing what is chosen in it.
function fillSelect(select, first, values, last) {
  const chosen = select.value;
  const option = ([value, text]) => `<option value="${value}">${text}</option>`;
  select.innerHTML = [first, ...values.map((v) => [v, v]), ...(last ? [last] : [])].map(option).join("");
  select.value = chosen;
  if (select.selectedIndex === -1) select.selectedIndex = 0;
}

export function populateAdminFilters() {
  // Include types and specialties that only exist on products.
  const merge = (known, used) => [...new Set([...known, ...used])].filter((v) => v && v !== "All");
  const categories = merge(state.dynamicCategories, state.products.map((p) => p.category));
  const labels = merge(state.dynamicLabels, state.products.flatMap((p) => p.labels || []));

  fillSelect(dom.adminCategoryFilterEl, ["All", "All types"], categories);
  fillSelect(dom.adminLabelFilterEl, ["All", "All specialties"], labels);
  fillSelect(dom.formCategory, ["", "Choose a type"], categories, ["Custom...", "+ New type"]);
  fillSelect(
    dom.formLabelSelect,
    ["", "Add a specialty"],
    labels.filter((l) => !state.currentFormLabels.includes(l)),
    ["Custom...", "+ New specialty"]
  );
}

// ── Products table ─────────────────────────────────────────
export function renderAdminProducts() {
  let list = state.products;
  if (state.adminCategoryFilter !== "All") list = list.filter((p) => p.category === state.adminCategoryFilter);
  if (state.adminLabelFilter !== "All") list = list.filter((p) => p.labels && p.labels.includes(state.adminLabelFilter));
  if (state.adminSearch.trim()) {
    const q = state.adminSearch.toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.composition.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }

  $("#admin-product-count").textContent = `${list.length} product${list.length !== 1 ? "s" : ""}`;
  if (list.length === 0) {
    dom.adminProductsTbody.innerHTML = `<tr><td colspan="7" class="admin-empty"><strong>No products found</strong>Try a different search or filter.</td></tr>`;
    return;
  }

  dom.adminProductsTbody.innerHTML = list
    .map(
      (p) => `
      <tr>
        <td class="cell-main">
          <div class="cell-product">
            <img src="${p.image}" alt="" loading="lazy" decoding="async" />
            <div><strong>${p.name}</strong><small>${p.id}</small></div>
          </div>
        </td>
        <td class="cell-composition"><span title="${p.composition}">${p.composition}</span></td>
        <td>${p.category}</td>
        <td class="cell-specialty"><div class="cell-labels">${(p.labels || ["General"]).map((l) => `<span class="card-tag">${l}</span>`).join("")}</div></td>
        <td class="num${p.price > 0 ? "" : " cell-zero"}" data-label="MRP">₹${p.price.toFixed(2)}</td>
        <td class="num" data-label="Rate">${p.rate != null && p.rate !== "" && !isNaN(p.rate) ? "₹" + Number(p.rate).toFixed(2) : '<span class="cell-empty">Not set</span>'}</td>
        <td class="cell-actions">
          <div class="admin-actions-cell">
            <button class="admin-action-btn edit" data-edit-id="${p.id}" aria-label="Edit ${p.name}" title="Edit">${icon("edit")}</button>
            <button class="admin-action-btn delete" data-delete-id="${p.id}" aria-label="Delete ${p.name}" title="Delete">${icon("trash")}</button>
          </div>
        </td>
      </tr>`
    )
    .join("");
}

// ── Orders ─────────────────────────────────────────────────
export function renderAdminOrders() {
  // Database rows use snake_case; orders saved in this browser use camelCase.
  const orders = state.orders
    .map((o) => ({
      id: o.orderId ?? o.order_id,
      placedAt: o.placedAt ?? o.placed_at,
      boxes: o.totalBoxes ?? o.total_boxes,
      customer: o.customer || {},
      items: o.items || [],
    }))
    .sort((a, b) => new Date(b.placedAt) - new Date(a.placedAt));

  $("#admin-order-count").textContent = orders.length ? `${orders.length} order${orders.length !== 1 ? "s" : ""}` : "";
  if (orders.length === 0) {
    dom.adminOrdersContent.innerHTML = `<div class="admin-card admin-empty"><strong>No past orders</strong>Orders placed before online ordering was removed appear here.</div>`;
    return;
  }
  dom.adminOrdersContent.innerHTML = orders
    .map(
      (o) => `
      <article class="admin-card admin-order">
        <div class="admin-order-header">
          <div><strong>${o.customer.name || "Unknown customer"}</strong><span>${o.customer.phone || ""}</span></div>
          <div class="admin-order-meta">${o.id}<br />${formatDate(o.placedAt)}</div>
        </div>
        ${o.items.map((i) => `<div class="admin-order-item"><span>${i.name}</span><span>${i.qty} boxes</span></div>`).join("")}
        <div class="admin-order-total"><span>Total</span><span>${o.boxes} boxes</span></div>
      </article>`
    )
    .join("");
}

// ── Add / edit form ────────────────────────────────────────
export function resetAdminForm() {
  dom.formEditId.value = "";
  dom.formProductId.value = "";
  dom.formProductName.value = "";
  dom.formComposition.value = "";
  dom.formDescription.value = "";
  dom.formCategory.value = "";
  if (dom.formLabelSelect) dom.formLabelSelect.value = "";
  dom.formPrice.value = "";
  if (dom.formRate) dom.formRate.value = "";
  dom.formPackaging.value = "";
  dom.formBadge.value = "";
  dom.formImageInput.value = "";
  dom.formImagePreview.style.display = "none";
  dom.formImagePreview.src = "";
  state.uploadedImageDataUrl = null;
  dom.formVisualAidInput.value = "";
  dom.formVisualAidPreview.style.display = "none";
  dom.formVisualAidPreview.src = "";
  dom.formRemoveVisualAidBtn.style.display = "none";
  state.uploadedVisualAidDataUrl = null;
  dom.formCustomCategory.value = "";
  dom.formCustomCategory.style.display = "none";
  dom.formCustomCategory.required = false;
  dom.formCustomLabel.value = "";
  dom.formCustomLabelWrap.style.display = "none";
  dom.formLabelSelect.style.display = "block";
  state.currentFormLabels = [];
  renderFormLabels();
  dom.formTitle.textContent = "Add product";
  dom.formSubmitBtn.textContent = "Add product";
  dom.formProductId.disabled = false;
}

export function editProduct(productId) {
  const p = state.products.find((pr) => pr.id === productId);
  if (!p) return;

  switchAdminTab("add", true);
  resetAdminForm();

  dom.formEditId.value = p.id;
  dom.formProductId.value = p.id;
  dom.formProductId.disabled = true;
  dom.formProductName.value = p.name;
  dom.formComposition.value = p.composition;
  dom.formDescription.value = p.description;

  state.currentFormLabels = p.labels ? [...p.labels] : ["General"];
  renderFormLabels();

  dom.formCategory.value = p.category;
  dom.formPrice.value = p.price;
  if (dom.formRate) dom.formRate.value = p.rate != null ? p.rate : "";
  dom.formPackaging.value = p.packaging;
  dom.formBadge.value = p.badge || "";

  if (p.image && !p.image.startsWith("assets/")) {
    state.uploadedImageDataUrl = p.image;
    dom.formImagePreview.src = p.image;
    dom.formImagePreview.style.display = "block";
  } else {
    state.uploadedImageDataUrl = null;
    dom.formImagePreview.style.display = "none";
    dom.formImagePreview.src = "";
  }

  if (p.visualAid) {
    state.uploadedVisualAidDataUrl = p.visualAid;
    dom.formVisualAidPreview.src = p.visualAid;
    dom.formVisualAidPreview.style.display = "block";
    dom.formRemoveVisualAidBtn.style.display = "inline-block";
  } else {
    state.uploadedVisualAidDataUrl = null;
    dom.formVisualAidPreview.style.display = "none";
    dom.formVisualAidPreview.src = "";
    dom.formRemoveVisualAidBtn.style.display = "none";
  }

  dom.formTitle.textContent = `Edit ${p.name}`;
  dom.formSubmitBtn.textContent = "Save changes";
}

// ── Delete ─────────────────────────────────────────────────
export function deleteProduct(productId) {
  const p = state.products.find((pr) => pr.id === productId);
  if (!p) return;
  state.pendingDeleteId = productId;
  showDeleteModal(p.name, p.id);
}

function showDeleteModal(name, id) {
  let modal = document.getElementById("delete-confirm-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "delete-confirm-modal";
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal delete-modal" role="alertdialog" aria-labelledby="delete-modal-title" aria-describedby="delete-modal-msg">
        <div class="modal-icon">${icon("trash")}</div>
        <h2 id="delete-modal-title">Delete this product?</h2>
        <p class="modal-subtitle" id="delete-modal-msg"></p>
        <div class="delete-modal-actions">
          <button class="btn-outline" id="delete-confirm-no">Cancel</button>
          <button class="btn-solid btn-danger" id="delete-confirm-yes">Delete</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    document.getElementById("delete-confirm-yes").addEventListener("click", () => {
      if (state.pendingDeleteId) confirmDelete(state.pendingDeleteId);
      closeDeleteModal();
    });
    document.getElementById("delete-confirm-no").addEventListener("click", closeDeleteModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeDeleteModal();
    });
  }
  document.getElementById("delete-modal-msg").textContent = `${name} (${id}) will be removed from the catalogue. This cannot be undone.`;
  modal.classList.add("open");
}

export function closeDeleteModal() {
  const modal = document.getElementById("delete-confirm-modal");
  if (modal) modal.classList.remove("open");
  state.pendingDeleteId = null;
}

async function confirmDelete(productId) {
  const p = state.products.find((pr) => pr.id === productId);
  if (!p) return;

  if (useRemote) {
    const { error } = await deleteProductRemote(productId);
    if (error) {
      showToast("error", "Database Error", "Could not delete product.");
      return;
    }
  }

  state.products = state.products.filter((pr) => pr.id !== productId);
  saveToStorage("cr_products", state.products);

  renderProducts();
  renderAdminProducts();
  showToast("info", "Product Deleted", p.name);
}

// ── Save (add / update) ────────────────────────────────────
export async function saveProduct(e) {
  e.preventDefault();

  const id = dom.formProductId.value.trim();
  const name = dom.formProductName.value.trim();
  const composition = dom.formComposition.value.trim();
  const description = dom.formDescription.value.trim();
  let category = dom.formCategory.value;

  if (category === "Custom...") {
    category = dom.formCustomCategory.value.trim();
    if (category && !state.dynamicCategories.includes(category)) {
      state.dynamicCategories.push(category);
      saveToStorage("cr_categories", state.dynamicCategories);
    }
  }

  const labels = [...state.currentFormLabels];
  const price = parseFloat(dom.formPrice.value);
  const rateRaw = dom.formRate ? dom.formRate.value.trim() : "";
  const rate = rateRaw === "" ? null : parseFloat(rateRaw);
  const packaging = dom.formPackaging.value.trim();
  const badge = dom.formBadge.value;
  const editId = dom.formEditId.value;

  const fallbackImage = CATEGORY_IMAGES[category] || "assets/pharma_tablets.png";
  let image = fallbackImage;

  if (editId) {
    const idx = state.products.findIndex((p) => p.id === editId);
    if (idx !== -1 && state.products[idx].image && !state.products[idx].image.startsWith("assets/")) {
      image = state.uploadedImageDataUrl || state.products[idx].image;
    } else {
      image = state.uploadedImageDataUrl || fallbackImage;
    }
  } else {
    image = state.uploadedImageDataUrl || fallbackImage;
  }

  let visualAid = state.uploadedVisualAidDataUrl || null;

  if (!id || !name || !composition || !description || !category || labels.length === 0 || isNaN(price) || !packaging) {
    showToast("warning", "Missing Fields", "Please fill in all required fields and add at least one label.");
    return;
  }

  // Newly picked images arrive as client-resized data URLs. Push them to
  // Supabase Storage now rather than letting the base64 land in the
  // `products` row — keeps every future `select *` light instead of
  // ballooning it the way the old base64-in-DB rows used to.
  // `uploadedImageDataUrl`/`uploadedVisualAidDataUrl` also carry the
  // product's *existing* image URL when editing without picking a new
  // file (see editProduct()) -- only a "data:" value is a freshly picked
  // file that actually needs uploading.
  const productId = editId || id;
  if (useRemote) {
    if (state.uploadedImageDataUrl?.startsWith("data:")) {
      const url = await uploadProductImageToStorage(productId, "image", state.uploadedImageDataUrl);
      if (url) image = url;
      else showToast("warning", "Storage Upload Failed", "Image saved locally but could not be uploaded to storage.");
    }
    if (state.uploadedVisualAidDataUrl?.startsWith("data:")) {
      const url = await uploadProductImageToStorage(productId, "visual-aid", state.uploadedVisualAidDataUrl);
      if (url) visualAid = url;
      else showToast("warning", "Storage Upload Failed", "Visual aid saved locally but could not be uploaded to storage.");
    }
  }

  if (editId) {
    const idx = state.products.findIndex((p) => p.id === editId);
    if (idx !== -1) {
      state.products[idx] = { ...state.products[idx], name, composition, description, category, labels, price, rate, packaging, badge, image, visualAid };
      showToast("success", "Product Updated", name);
    }
  } else {
    if (state.products.some((p) => p.id === id)) {
      showToast("error", "Duplicate ID", `Product ID "${id}" already exists`);
      return;
    }
    state.products.push({ id, name, composition, description, category, labels, price, rate, packaging, badge, image, visualAid });
    showToast("success", "Product Added", name);
  }

  saveToStorage("cr_products", state.products);

  if (useRemote) {
    const { error } = await upsertProductsRemote([{ id, name, composition, description, category, labels, price, rate, packaging, badge, image, visualAid }]);
    if (error) {
      showToast("error", "Database Error", "Saved locally, but could not save to Supabase.");
      console.error(error);
    }
  }

  populateAdminFilters();
  renderLabelPills();
  renderFilterPills();
  renderProducts();
  renderAdminProducts();
  resetAdminForm();
  switchAdminTab("products");
}

// ── Image upload (client-side resize) ──────────────────────
// Phone photos arrive at ~3000-4000px; we cap the longest side so storage
// stays reasonable, but keep enough resolution that small label text stays
// legible (the old 400px/q0.7 cap made clicked photos unreadable).
const MAX_IMAGE_DIMENSION = 1600;
const JPEG_QUALITY = 0.9;

function resizeImageFile(file, onDone) {
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      let source = img;
      let width = img.naturalWidth;
      let height = img.naturalHeight;
      const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
      const targetW = Math.round(width * scale);
      const targetH = Math.round(height * scale);

      // Halve in steps: one big drawImage jump (e.g. 4000px -> 1600px)
      // aliases and blurs fine text in several browsers.
      while (width / 2 >= targetW) {
        width = Math.round(width / 2);
        height = Math.round(height / 2);
        const step = document.createElement("canvas");
        step.width = width;
        step.height = height;
        const sctx = step.getContext("2d");
        sctx.imageSmoothingQuality = "high";
        sctx.drawImage(source, 0, 0, width, height);
        source = step;
      }

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff"; // transparent PNGs -> white, not black, in JPEG
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(source, 0, 0, targetW, targetH);
      onDone(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
}

export function handleImageUpload(file) {
  if (!file) {
    state.uploadedImageDataUrl = null;
    dom.formImagePreview.style.display = "none";
    return;
  }
  resizeImageFile(file, (dataUrl) => {
    state.uploadedImageDataUrl = dataUrl;
    dom.formImagePreview.src = dataUrl;
    dom.formImagePreview.style.display = "block";
  });
}

export function handleVisualAidUpload(file) {
  if (!file) {
    state.uploadedVisualAidDataUrl = null;
    dom.formVisualAidPreview.style.display = "none";
    dom.formRemoveVisualAidBtn.style.display = "none";
    return;
  }
  resizeImageFile(file, (dataUrl) => {
    state.uploadedVisualAidDataUrl = dataUrl;
    dom.formVisualAidPreview.src = dataUrl;
    dom.formVisualAidPreview.style.display = "block";
    dom.formRemoveVisualAidBtn.style.display = "inline-block";
  });
}

export function removeVisualAid() {
  state.uploadedVisualAidDataUrl = null;
  dom.formVisualAidInput.value = "";
  dom.formVisualAidPreview.style.display = "none";
  dom.formVisualAidPreview.src = "";
  dom.formRemoveVisualAidBtn.style.display = "none";
}

// ── Bulk CSV ───────────────────────────────────────────────
export function downloadSampleCSV() {
  const header = "ID,Name,Composition,Description,Price,Category,Labels,Packaging,Badge\n";
  const r1 = "CR-TAB-101,New Paracetamol 500mg,Paracetamol IP 500mg,Effective relief from fever.,35.00,Tablets,General,Strip of 10 tablets,New\n";
  const r2 = "CR-SYR-102,Cough Syrup,Dextromethorphan,Relief from cough.,75.00,Syrups,General;Pediatric,100ml bottle,\n";
  const blob = new Blob([header + r1 + r2], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sample_products.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (char === '"') inQuotes = !inQuotes;
    else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else current += char;
  }
  result.push(current);
  return result.map((s) => s.trim());
}

export function handleBulkUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const lines = event.target.result.split("\n");
      if (lines.length < 2) throw new Error("File is empty or missing data rows.");

      let added = 0,
        updated = 0;
      const newProducts = [];

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCSVLine(line);
        if (cols.length < 8) continue;

        const id = cols[0],
          name = cols[1],
          composition = cols[2],
          description = cols[3];
        const price = parseFloat(cols[4]),
          category = cols[5],
          labelsRaw = cols[6];
        const packaging = cols[7],
          badge = cols[8] || "";
        if (!id || !name) continue;

        const labelsArray = labelsRaw ? labelsRaw.split(";").map((l) => l.trim()).filter(Boolean) : ["General"];
        const image = CATEGORY_IMAGES[category] || "assets/pharma_tablets.png";

        newProducts.push({ id, name, composition, description, price: isNaN(price) ? 0 : price, category, labels: labelsArray, image, packaging, badge });
        if (category && !state.dynamicCategories.includes(category)) state.dynamicCategories.push(category);
        labelsArray.forEach((l) => {
          if (!state.dynamicLabels.includes(l)) state.dynamicLabels.push(l);
        });
      }

      if (newProducts.length === 0) throw new Error("No valid products found.");

      newProducts.forEach((newP) => {
        const idx = state.products.findIndex((p) => p.id === newP.id);
        if (idx >= 0) {
          if (state.products[idx].image && !state.products[idx].image.startsWith("assets/")) newP.image = state.products[idx].image;
          state.products[idx] = newP;
          updated++;
        } else {
          state.products.push(newP);
          added++;
        }
      });

      saveToStorage("cr_products", state.products);
      saveToStorage("cr_categories", state.dynamicCategories);
      saveToStorage("cr_labels", state.dynamicLabels);

      if (useRemote) {
        showToast("info", "Syncing", "Syncing with database...");
        const { error } = await upsertProductsRemote(newProducts);
        if (error) {
          showToast("error", "Database Sync Error", "Saved locally, but failed to sync with database.");
          console.error(error);
        } else {
          showToast("success", "Database Synced", "All products successfully synced to database.");
        }
      }

      populateAdminFilters();
      renderLabelPills();
      renderFilterPills();
      renderProducts();
      renderAdminProducts();
      showToast("success", "Bulk Upload Complete", `Added: ${added}, Updated: ${updated}`);
    } catch (err) {
      showToast("error", "Upload Failed", err.message);
    }
  };
  reader.readAsText(file);
}
