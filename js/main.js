/* Application entry point: bootstraps render, wires all events. */
import { state, saveToStorage } from "./store.js";
import { dom, $ } from "./dom.js";
import { showToast } from "./utils.js";
import {
  renderLabelPills,
  renderFilterPills,
  renderProducts,
  refreshCatalog,
  setCardSlide,
  filters,
  clearFilters,
} from "./catalog.js?v=3.11";
import { openDetails, closeDetails } from "./details.js?v=1.2";
import { downloadShownImage } from "./download.js?v=1.0";
import { initReminderCard } from "./reminder.js?v=1.4";
import { initImageReminderCard } from "./image-reminder.js?v=1.3";
import { initCertificate, openCertificate } from "./certificate.js?v=1.4";
import { initVisitingCard, openVisitingCard } from "./visiting-card.js?v=1.1";
import { initPages } from "./pages.js?v=1.2";
import { downloadCatalogue, downloadRateCatalogue, downloadVisualAidCatalogue } from "./exports.js?v=3.7";
import { initImageCatalogue, openImageCatalogue, closeImageCatalogue } from "./image-catalogue.js?v=1.1";
import {
  renderFormLabels,
  removeFormLabel,
  openAdminLogin,
  closeAdminLogin,
  validateAdminForm,
  attemptAdminLogin,
  openAdminPanel,
  closeAdminPanel,
  switchAdminTab,
  populateAdminFilters,
  renderAdminProducts,
  editProduct,
  deleteProduct,
  closeDeleteModal,
  saveProduct,
  resetAdminForm,
  handleImageUpload,
  handleVisualAidUpload,
  removeVisualAid,
  downloadSampleCSV,
  handleBulkUpload,
} from "./admin.js?v=3.17";
import { useRemote, fetchProductsFromRemote, restoreAdmin, adminLogout, onAdminSignedOut } from "./supabase.js?v=3.14";

const debounce = (fn, ms) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
};

// Closes any open admin menu; returns whether there was one.
function closeMenus(except) {
  const open = [...document.querySelectorAll(".admin-dropdown.open")].filter((d) => d !== except);
  open.forEach((d) => {
    d.classList.remove("open");
    d.querySelector(".admin-dropdown-toggle").setAttribute("aria-expanded", "false");
  });
  return open.length > 0;
}

function closeFilters() {
  document.body.classList.remove("filters-shown");
}

// Phones and tablets: the header options slide in from the right.
function setMenu(open) {
  if (document.body.classList.contains("menu-shown") === open) return;
  document.body.classList.toggle("menu-shown", open);
  $("#menu-open").setAttribute("aria-expanded", String(open));
  $(open ? "#menu-close" : "#menu-open").focus();
}

// Settles once a remembered admin login has been checked.
let adminReady = Promise.resolve(false);

/* Opened by visiting /admin, which sends the browser to /#admin. */
async function openAdmin() {
  await adminReady;
  if (state.isAdmin) openAdminPanel();
  else openAdminLogin();
}

/* Back to the visitor view, without the rates. */
async function leaveAdmin() {
  state.isAdmin = false;
  closeDeleteModal();
  closeAdminPanel();
  state.products = state.products.map(({ rate, ...p }) => p);
  saveToStorage("cr_products", state.products);
  refreshCatalog();
  showToast("info", "Logged out", "You are viewing the catalogue as a visitor.");
}

async function init() {
  // Paint immediately from local state — never block on the network.
  renderLabelPills();
  renderFilterPills();
  renderProducts();
  populateAdminFilters();
  bindEvents();
  initImageCatalogue();
  initReminderCard();
  initImageReminderCard();
  initCertificate();
  initVisitingCard();
  initPages({ "#certificate": openCertificate, "#visiting-card": openVisitingCard });

  // Sync from Supabase in the background, then refresh affected views.
  if (useRemote) {
    onAdminSignedOut(leaveAdmin);
    adminReady = restoreAdmin().catch(() => false);
    if (location.hash === "#admin") openAdmin();
    if (!(await adminReady)) await fetchProductsFromRemote();
    refreshCatalog();
    populateAdminFilters();
    if (dom.adminPanel.classList.contains("open")) renderAdminProducts();
  }
}

function bindEvents() {
  // ── Quick tabs ──
  const showView = (view) => {
    filters.view = view;
    refreshCatalog();
  };
  $("#view-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest(".view-tab");
    if (tab) showView(tab.dataset.view);
  });

  // ── Header options ──
  $("#header-nav").addEventListener("click", (e) => {
    if (e.target.closest("a, button")) setMenu(false);
  });
  $("#menu-open").addEventListener("click", () => setMenu(true));
  $("#menu-overlay").addEventListener("click", () => setMenu(false));

  // ── Sidebar filters ──
  $("#filters").addEventListener("change", (e) => {
    const { group } = e.target.dataset;
    if (!group) return;
    if (group === "visualAid") filters.visualAid = e.target.checked;
    else if (e.target.checked) filters[group].add(e.target.value);
    else filters[group].delete(e.target.value);
    refreshCatalog();
  });

  $("#filters-clear").addEventListener("click", () => {
    clearFilters();
    refreshCatalog();
  });
  $("#active-filters").addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;
    const { chip: group, value } = chip.dataset;
    if (group === "visualAid") filters.visualAid = false;
    else filters[group].delete(value);
    refreshCatalog();
  });

  // Phones: the sidebar slides in over the page.
  $("#filters-open").addEventListener("click", () => {
    document.body.classList.add("filters-shown");
    $("#filters-close").focus();
  });
  ["#filters-close", "#filters-overlay", "#filters-apply"].forEach((sel) =>
    $(sel).addEventListener("click", closeFilters)
  );

  // ── Catalog: search (debounced) ──
  dom.searchInput.addEventListener(
    "input",
    debounce(() => {
      state.searchQuery = dom.searchInput.value;
      refreshCatalog();
    }, 200)
  );

  // ── Catalog: download buttons (admin + public) ──
  dom.downloadCatalogueBtn?.addEventListener("click", downloadCatalogue);
  dom.downloadRateCatalogueBtn?.addEventListener("click", downloadRateCatalogue);
  dom.downloadImageCatalogueBtn?.addEventListener("click", openImageCatalogue);
  dom.downloadVisualAidCatalogueBtn?.addEventListener("click", downloadVisualAidCatalogue);

  // ── Admin menus (Import, Download) ──
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest(".admin-dropdown-toggle");
    const menu = toggle?.closest(".admin-dropdown");
    closeMenus(menu);
    if (menu) toggle.setAttribute("aria-expanded", String(menu.classList.toggle("open")));
  });
  dom.publicDownloadCatalogueBtn?.addEventListener("click", downloadCatalogue);
  $("#public-image-catalogue-btn").addEventListener("click", openImageCatalogue);

  // ── Image download buttons (cards, details, zoom) ──
  // Capture phase, so the click doesn't also open or close a window.
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest("[data-download]");
      if (!btn) return;
      e.stopPropagation();
      downloadShownImage(btn);
    },
    true
  );

  // ── Product cards ──
  dom.productGrid.addEventListener("click", (e) => {
    if (e.target.closest("[data-reset]")) {
      clearFilters();
      dom.searchInput.value = state.searchQuery = "";
      showView("all");
      return;
    }
    const card = e.target.closest(".product-card");
    if (!card) return;
    const image = card.querySelector(".card-image");
    if (e.target.closest(".visual-aid-btn")) setCardSlide(image, image.dataset.slide === "1" ? 0 : 1);
    else openDetails(card.dataset.productId, image.dataset.slide === "1");
  });

  // ── Product details window ──
  const detailsModal = $("#details-modal");
  $("#details-close").addEventListener("click", closeDetails);
  detailsModal.addEventListener("click", (e) => {
    if (e.target === detailsModal) return closeDetails();
    const thumb = e.target.closest("[data-photo]");
    const photo = detailsModal.querySelector(".details-photo");
    if (thumb) photo.src = thumb.dataset.photo;
    else if (e.target === photo) {
      dom.imageZoomModal.dataset.productId = photo.closest("[data-product-id]").dataset.productId;
      dom.imageZoomContent.src = photo.getAttribute("src");
      dom.imageZoomModal.classList.add("open");
    }
  });

  // ── Image zoom ──
  const closeZoom = () => {
    dom.imageZoomModal.classList.remove("open");
    setTimeout(() => {
      if (!dom.imageZoomModal.classList.contains("open")) dom.imageZoomContent.src = "";
    }, 200);
  };
  dom.imageZoomModal.addEventListener("click", (e) => {
    if (e.target === dom.imageZoomModal || e.target === dom.imageZoomClose) closeZoom();
  });

  // ── Catalog: swipe left on a card image to reveal its visual aid ──
  let swipeCard = null;
  let swipeStartX = null;
  let swipeStartY = null;

  dom.productGrid.addEventListener(
    "touchstart",
    (e) => {
      const cardImage = e.target.closest(".card-image.has-visual-aid");
      if (!cardImage) return;
      swipeCard = cardImage;
      swipeStartX = e.touches[0].clientX;
      swipeStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  dom.productGrid.addEventListener(
    "touchend",
    (e) => {
      if (!swipeCard || swipeStartX === null) return;
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - swipeStartX;
      const deltaY = touch.clientY - swipeStartY;
      const card = swipeCard;
      swipeCard = null;
      swipeStartX = null;
      swipeStartY = null;

      // Ignore short drags and mostly-vertical scrolling gestures.
      if (Math.abs(deltaX) < 40 || Math.abs(deltaX) < Math.abs(deltaY)) return;

      const currentSlide = parseInt(card.dataset.slide || "0", 10);
      if (deltaX < 0 && currentSlide === 0) setCardSlide(card, 1);
      else if (deltaX > 0 && currentSlide === 1) setCardSlide(card, 0);
    },
    { passive: true }
  );

  // ── Admin login ──
  dom.adminLoginClose.addEventListener("click", closeAdminLogin);
  dom.adminLoginModal.addEventListener("click", (e) => {
    if (e.target === dom.adminLoginModal) closeAdminLogin();
  });
  dom.adminUsername.addEventListener("input", validateAdminForm);
  dom.adminPassword.addEventListener("input", validateAdminForm);
  dom.adminLoginBtn.addEventListener("click", attemptAdminLogin);
  dom.adminPassword.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !dom.adminLoginBtn.disabled) attemptAdminLogin();
  });

  // ── Admin panel ──
  // The panel covers the staging banner, so say it here too.
  $("#admin-env").hidden = window.CR_ENV.name !== "staging";
  $("#admin-logout-btn").addEventListener("click", adminLogout);
  dom.closeAdminBtn.addEventListener("click", closeAdminPanel);

  $("#admin-add-btn").addEventListener("click", () => switchAdminTab("add"));

  dom.adminProductSearch.addEventListener(
    "input",
    debounce(() => {
      state.adminSearch = dom.adminProductSearch.value;
      renderAdminProducts();
    }, 200)
  );
  dom.adminCategoryFilterEl.addEventListener("change", () => {
    state.adminCategoryFilter = dom.adminCategoryFilterEl.value;
    renderAdminProducts();
  });
  dom.adminLabelFilterEl.addEventListener("change", () => {
    state.adminLabelFilter = dom.adminLabelFilterEl.value;
    renderAdminProducts();
  });

  dom.adminProductsTbody.addEventListener("click", (e) => {
    const editBtn = e.target.closest(".admin-action-btn.edit");
    const deleteBtn = e.target.closest(".admin-action-btn.delete");
    if (editBtn) editProduct(editBtn.dataset.editId);
    if (deleteBtn) deleteProduct(deleteBtn.dataset.deleteId);
  });

  // ── Admin form: custom category / labels ──
  dom.formCategory.addEventListener("change", (e) => {
    const custom = e.target.value === "Custom...";
    dom.formCustomCategory.style.display = custom ? "block" : "none";
    dom.formCustomCategory.required = custom;
  });

  dom.formLabelSelect.addEventListener("change", (e) => {
    const val = e.target.value;
    if (!val) return;
    if (val === "Custom...") {
      dom.formCustomLabelWrap.style.display = "flex";
      dom.formLabelSelect.style.display = "none";
    } else if (!state.currentFormLabels.includes(val)) {
      state.currentFormLabels.push(val);
      renderFormLabels();
    }
    dom.formLabelSelect.value = "";
  });

  dom.formCancelCustomLabelBtn.addEventListener("click", () => {
    dom.formCustomLabelWrap.style.display = "none";
    dom.formLabelSelect.style.display = "block";
    dom.formCustomLabel.value = "";
  });

  dom.formAddLabelBtn.addEventListener("click", () => {
    const val = dom.formCustomLabel.value.trim();
    if (!val) return;
    if (!state.dynamicLabels.includes(val)) {
      state.dynamicLabels.push(val);
      saveToStorage("cr_labels", state.dynamicLabels);
    }
    if (!state.currentFormLabels.includes(val)) {
      state.currentFormLabels.push(val);
      renderFormLabels();
    }
    dom.formCustomLabelWrap.style.display = "none";
    dom.formLabelSelect.style.display = "block";
    dom.formCustomLabel.value = "";
  });

  // Remove a selected label chip (delegated)
  dom.formSelectedLabelsContainer.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-remove-label]");
    if (chip) removeFormLabel(chip.dataset.removeLabel);
  });

  dom.formImageInput.addEventListener("change", (e) => handleImageUpload(e.target.files[0]));
  dom.formVisualAidInput.addEventListener("change", (e) => handleVisualAidUpload(e.target.files[0]));
  dom.formRemoveVisualAidBtn.addEventListener("click", removeVisualAid);
  dom.adminProductForm.addEventListener("submit", saveProduct);
  dom.formCancelBtn.addEventListener("click", () => {
    resetAdminForm();
    switchAdminTab("products");
  });

  // ── Admin bulk upload ──
  const adminBulkUploadBtn = document.getElementById("admin-bulk-upload-btn");
  const adminBulkSampleBtn = document.getElementById("admin-bulk-sample-btn");
  const adminBulkUploadInput = document.getElementById("admin-bulk-upload-input");

  adminBulkSampleBtn?.addEventListener("click", downloadSampleCSV);
  if (adminBulkUploadBtn && adminBulkUploadInput) {
    adminBulkUploadBtn.addEventListener("click", () => adminBulkUploadInput.click());
    adminBulkUploadInput.addEventListener("change", (e) => {
      handleBulkUpload(e.target.files[0]);
      adminBulkUploadInput.value = "";
    });
  }

  // ── Global keyboard ──
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (closeMenus()) return;
    if ($("#delete-confirm-modal")?.classList.contains("open")) closeDeleteModal();
    else if ($("#image-catalogue-modal").classList.contains("open")) closeImageCatalogue();
    else if (dom.imageZoomModal.classList.contains("open")) closeZoom();
    else if (detailsModal.classList.contains("open")) closeDetails();
    else if (document.body.classList.contains("menu-shown")) setMenu(false);
    else if (document.body.classList.contains("filters-shown")) closeFilters();
    else if (dom.adminLoginModal.classList.contains("open")) closeAdminLogin();
    else if (dom.adminPanel.classList.contains("open")) closeAdminPanel();
  });
}

init();
