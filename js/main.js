/* Application entry point: bootstraps render, wires all events. */
import { state, saveToStorage } from "./store.js";
import { dom, $ } from "./dom.js";
import { showToast } from "./utils.js";
import {
  renderLabelPills,
  renderFilterPills,
  renderProducts,
  refreshCatalog,
  updateUserButton,
  setCardSlide,
  filters,
  clearFilters,
  sliderToPrice,
  priceBounds,
} from "./catalog.js?v=3.5";
import { openDetails, closeDetails } from "./details.js";
import { toggleFavourite } from "./favourites.js";
import {
  addToCart,
  removeFromCart,
  updateQty,
  setQty,
  updateCartUI,
  openCart,
  closeCart,
} from "./cart.js";
import {
  openCustomerLogin,
  closeCustomerLogin,
  validateCustomerForm,
  customerLogin,
  placeOrder,
  openCustomerDashboard,
  closeCustomerDashboard,
  editOrder,
  saveReceiptFor,
  shareWhatsAppFor,
  downloadReceiptImage,
  shareOrderWhatsApp,
} from "./customer.js?v=1.0";
import { downloadCatalogue, downloadRateCatalogue, downloadImageCatalogue, downloadVisualAidCatalogue } from "./exports.js?v=3.5";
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
  renderAdminOrders,
  editProduct,
  deleteProduct,
  saveProduct,
  resetAdminForm,
  handleImageUpload,
  handleVisualAidUpload,
  removeVisualAid,
  downloadSampleCSV,
  handleBulkUpload,
} from "./admin.js?v=3.8";
import { useRemote, fetchProductsFromRemote, fetchOrdersFromRemote, seedSupabase } from "./supabase.js?v=3.8";

const debounce = (fn, ms) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
};

function closeCatalogueDropdown() {
  dom.catalogueDropdown?.classList.remove("open");
  dom.catalogueDropdownBtn?.setAttribute("aria-expanded", "false");
}

function closeFilters() {
  document.body.classList.remove("filters-shown");
}

function pulseCartBadge() {
  dom.cartBadge.style.transform = "scale(1.3)";
  setTimeout(() => (dom.cartBadge.style.transform = ""), 200);
}

async function init() {
  // Paint immediately from local state — never block on the network.
  renderLabelPills();
  renderFilterPills();
  renderProducts();
  updateCartUI();
  updateUserButton();
  populateAdminFilters();
  bindEvents();

  // Sync from Supabase in the background, then refresh affected views.
  if (useRemote) {
    Promise.allSettled([fetchProductsFromRemote(), fetchOrdersFromRemote()]).then(() => {
      renderLabelPills();
      renderFilterPills();
      renderProducts();
      populateAdminFilters();
      if (state.isAdmin) {
        renderAdminProducts();
        renderAdminOrders();
      }
    });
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
  $("#favourites-btn").addEventListener("click", () => {
    showView("favourites");
    window.scrollTo({ top: 0 });
  });
  $("#orders-btn").addEventListener("click", () => {
    if (state.currentUser) openCustomerDashboard();
    else openCustomerLogin();
  });

  // ── Sidebar filters ──
  $("#filters").addEventListener("change", (e) => {
    const { group } = e.target.dataset;
    if (!group) return;
    if (group === "visualAid") filters.visualAid = e.target.checked;
    else if (e.target.checked) filters[group].add(e.target.value);
    else filters[group].delete(e.target.value);
    refreshCatalog();
  });

  // Prices at either end of the range mean "no limit".
  const setPrice = (min, max) => {
    const [lo, hi] = priceBounds();
    filters.minPrice = min > lo ? min : null;
    filters.maxPrice = max < hi ? max : null;
    refreshCatalog();
  };
  const minRange = $("#price-min-range");
  const maxRange = $("#price-max-range");
  const onSlide = debounce(() => setPrice(sliderToPrice(+minRange.value), sliderToPrice(+maxRange.value)), 60);
  minRange.addEventListener("input", () => {
    minRange.value = Math.min(+minRange.value, +maxRange.value);
    onSlide();
  });
  maxRange.addEventListener("input", () => {
    maxRange.value = Math.max(+minRange.value, +maxRange.value);
    onSlide();
  });
  ["#price-min", "#price-max"].forEach((sel) =>
    $(sel).addEventListener("change", (e) => {
      const [lo, hi] = priceBounds();
      const read = (s, fallback) => ($(s).value === "" ? fallback : Math.max(0, +$(s).value));
      const a = read("#price-min", lo);
      const b = read("#price-max", hi);
      e.target.blur(); // lets the box show the tidied value
      setPrice(Math.min(a, b), Math.max(a, b));
    })
  );

  $("#filters-clear").addEventListener("click", () => {
    clearFilters();
    refreshCatalog();
  });
  $("#active-filters").addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;
    const { chip: group, value } = chip.dataset;
    if (group === "price") filters.minPrice = filters.maxPrice = null;
    else if (group === "visualAid") filters.visualAid = false;
    else filters[group].delete(value);
    refreshCatalog();
  });
  $("#sort-select").addEventListener("change", (e) => {
    filters.sort = e.target.value;
    renderProducts();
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
  dom.downloadImageCatalogueBtn?.addEventListener("click", downloadImageCatalogue);
  dom.downloadVisualAidCatalogueBtn?.addEventListener("click", downloadVisualAidCatalogue);

  // ── Catalogue download dropdown ──
  dom.catalogueDropdownBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = dom.catalogueDropdown.classList.toggle("open");
    dom.catalogueDropdownBtn.setAttribute("aria-expanded", String(isOpen));
  });
  dom.catalogueDropdownMenu?.addEventListener("click", (e) => {
    if (e.target.closest(".admin-dropdown-item")) closeCatalogueDropdown();
  });
  document.addEventListener("click", (e) => {
    if (dom.catalogueDropdown?.classList.contains("open") && !dom.catalogueDropdown.contains(e.target)) {
      closeCatalogueDropdown();
    }
  });
  dom.publicDownloadCatalogueBtn?.addEventListener("click", downloadCatalogue);

  // ── Product cards and the details window share these controls ──
  const onProductClick = (e) => {
    const product = e.target.closest("[data-product-id]");
    if (!product) return false;
    const id = product.dataset.productId;
    const fav = e.target.closest(".fav-btn");
    const step = e.target.closest("[data-step]");

    if (fav) {
      const on = toggleFavourite(id);
      document.querySelectorAll(`.fav-btn[data-fav="${id}"]`).forEach((b) => {
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      if (filters.view === "favourites") refreshCatalog();
    } else if (e.target.closest(".add-to-cart-btn")) {
      addToCart(id, 1);
      pulseCartBadge();
    } else if (step) {
      updateQty(id, +step.dataset.step);
      pulseCartBadge();
    } else return false;
    return true;
  };
  const onQtyTyped = (e) => {
    const stepper = e.target.closest(".card-stepper");
    if (!stepper) return;
    // Clearing the box is not a request to remove the item; typing 0 is.
    const qty = parseInt(e.target.value, 10);
    if (qty >= 0) setQty(stepper.dataset.id, qty);
    else e.target.value = state.cart.find((i) => i.id === stepper.dataset.id)?.qty ?? 1;
  };

  dom.productGrid.addEventListener("change", onQtyTyped);
  dom.productGrid.addEventListener("click", (e) => {
    if (e.target.closest("[data-reset]")) {
      clearFilters();
      dom.searchInput.value = state.searchQuery = "";
      showView("all");
      return;
    }
    if (onProductClick(e) || e.target.closest(".card-footer")) return;
    const card = e.target.closest(".product-card");
    if (!card) return;
    const image = card.querySelector(".card-image");
    if (e.target.closest(".visual-aid-btn")) setCardSlide(image, image.dataset.slide === "1" ? 0 : 1);
    else openDetails(card.dataset.productId, image.dataset.slide === "1");
  });

  // ── Product details window ──
  const detailsModal = $("#details-modal");
  $("#details-close").addEventListener("click", closeDetails);
  detailsModal.addEventListener("change", onQtyTyped);
  detailsModal.addEventListener("click", (e) => {
    if (e.target === detailsModal) return closeDetails();
    if (onProductClick(e)) return;
    const thumb = e.target.closest("[data-photo]");
    const photo = detailsModal.querySelector(".details-photo");
    if (thumb) photo.src = thumb.dataset.photo;
    else if (e.target === photo) {
      dom.imageZoomContent.src = photo.src;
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

  // ── Cart panel ──
  dom.cartToggle.addEventListener("click", openCart);
  dom.cartOverlay.addEventListener("click", closeCart);
  dom.closeCartBtn.addEventListener("click", closeCart);

  dom.cartItemsEl.addEventListener("click", (e) => {
    const qtyBtn = e.target.closest(".qty-btn");
    const removeBtn = e.target.closest(".remove-item-btn");
    if (qtyBtn) updateQty(qtyBtn.dataset.id, qtyBtn.dataset.action === "increase" ? 1 : -1);
    if (removeBtn) {
      const p = state.products.find((pr) => pr.id === removeBtn.dataset.id);
      removeFromCart(removeBtn.dataset.id);
      showToast("info", "Removed", p ? p.name : "Item removed");
    }
  });

  // ── Checkout ──
  dom.checkoutBtn.addEventListener("click", () => {
    if (state.cart.length === 0) return;
    closeCart();
    if (state.currentUser) placeOrder();
    else setTimeout(() => openCustomerLogin("checkout"), 300);
  });

  // ── Customer login modal ──
  dom.customerModalClose.addEventListener("click", closeCustomerLogin);
  dom.customerModal.addEventListener("click", (e) => {
    if (e.target === dom.customerModal) closeCustomerLogin();
  });
  dom.phoneInput.addEventListener("input", validateCustomerForm);
  dom.customerNameInput.addEventListener("input", validateCustomerForm);
  dom.customerLoginBtn.addEventListener("click", customerLogin);
  dom.continueShoppingBtn.addEventListener("click", closeCustomerLogin);

  // ── Success step actions ──
  dom.btnSaveReceipt?.addEventListener("click", () => {
    if (state.lastPlacedOrder) downloadReceiptImage(state.lastPlacedOrder);
  });
  dom.btnShareWa?.addEventListener("click", () => {
    if (state.lastPlacedOrder) shareOrderWhatsApp(state.lastPlacedOrder);
  });

  // ── Customer dashboard ──
  dom.customerDashboardClose?.addEventListener("click", closeCustomerDashboard);
  dom.customerDashboardModal?.addEventListener("click", (e) => {
    if (e.target === dom.customerDashboardModal) closeCustomerDashboard();
  });
  dom.customerLogoutBtn?.addEventListener("click", () => {
    state.currentUser = null;
    saveToStorage("cr_user", null);
    updateUserButton();
    closeCustomerDashboard();
    showToast("info", "Logged Out", "You have been securely logged out.");
  });

  // Dashboard order actions (delegated)
  dom.customerOrdersList.addEventListener("click", (e) => {
    const btn = e.target.closest(".order-action-btn");
    if (!btn) return;
    const id = btn.dataset.orderId;
    if (btn.dataset.orderAction === "edit") editOrder(id);
    else if (btn.dataset.orderAction === "save") saveReceiptFor(id);
    else if (btn.dataset.orderAction === "share") shareWhatsAppFor(id);
  });

  // ── User button ──
  dom.userBtn.addEventListener("click", () => {
    if (state.currentUser) openCustomerDashboard();
    else openCustomerLogin();
  });

  // ── Admin entry ──
  dom.adminToggle.addEventListener("click", () => {
    if (state.isAdmin) openAdminPanel();
    else openAdminLogin();
  });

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
  dom.closeAdminBtn.addEventListener("click", closeAdminPanel);
  dom.adminTabBtns.forEach((btn) => btn.addEventListener("click", () => switchAdminTab(btn.dataset.tab)));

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
  const adminSeedBtn = document.getElementById("admin-seed-supabase-btn");

  adminBulkSampleBtn?.addEventListener("click", downloadSampleCSV);
  if (adminBulkUploadBtn && adminBulkUploadInput) {
    adminBulkUploadBtn.addEventListener("click", () => adminBulkUploadInput.click());
    adminBulkUploadInput.addEventListener("change", (e) => {
      handleBulkUpload(e.target.files[0]);
      adminBulkUploadInput.value = "";
    });
  }
  adminSeedBtn?.addEventListener("click", seedSupabase);

  // ── Global keyboard ──
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (dom.catalogueDropdown?.classList.contains("open")) closeCatalogueDropdown();
    else if (dom.imageZoomModal.classList.contains("open")) closeZoom();
    else if (detailsModal.classList.contains("open")) closeDetails();
    else if (document.body.classList.contains("filters-shown")) closeFilters();
    else if (dom.customerModal.classList.contains("open")) closeCustomerLogin();
    else if (dom.adminLoginModal.classList.contains("open")) closeAdminLogin();
    else if (dom.adminPanel.classList.contains("open")) closeAdminPanel();
    else if (dom.cartPanel.classList.contains("open")) closeCart();
  });
}

init();
