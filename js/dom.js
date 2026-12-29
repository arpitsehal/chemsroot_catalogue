/*
 * Cached DOM references. Module scripts are deferred, so the DOM
 * is fully parsed before this executes.
 */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => root.querySelectorAll(sel);

export const dom = {
  // Catalog
  productGrid: $("#product-grid"),
  filterPills: $("#filter-pills"),
  labelPills: $("#label-pills"),
  searchInput: $("#search-input"),
  productsHeading: $("#products-heading"),
  productCountEl: $("#product-count"),

  // Admin login modal
  adminLoginModal: $("#admin-login-modal"),
  adminLoginClose: $("#admin-login-close"),
  adminUsername: $("#admin-username"),
  adminPassword: $("#admin-password"),
  adminLoginBtn: $("#admin-login-btn"),
  adminLoginError: $("#admin-login-error"),

  // Admin panel
  adminToggle: $("#admin-toggle-btn"),
  adminPanel: $("#admin-panel"),
  closeAdminBtn: $("#close-admin-btn"),

  // Admin tabs
  adminTabBtns: $$(".admin-tab-btn"),
  adminProductsTab: $("#admin-products-tab"),
  adminOrdersTab: $("#admin-orders-tab"),
  adminAddTab: $("#admin-add-tab"),
  adminOrdersContent: $("#admin-orders-content"),

  // Admin products table
  adminProductSearch: $("#admin-product-search"),
  adminCategoryFilterEl: $("#admin-category-filter"),
  adminLabelFilterEl: $("#admin-label-filter"),
  adminProductsTbody: $("#admin-products-tbody"),

  // Admin form
  adminProductForm: $("#admin-product-form"),
  formEditId: $("#form-edit-id"),
  formProductId: $("#form-product-id"),
  formProductName: $("#form-product-name"),
  formComposition: $("#form-composition"),
  formDescription: $("#form-description"),
  formCategory: $("#form-category"),
  formCustomCategory: $("#form-custom-category"),
  formLabelSelect: $("#form-label-select"),
  formCustomLabelWrap: $("#form-custom-label-wrap"),
  formCustomLabel: $("#form-custom-label"),
  formAddLabelBtn: $("#form-add-label-btn"),
  formCancelCustomLabelBtn: $("#form-cancel-custom-label-btn"),
  formSelectedLabelsContainer: $("#form-selected-labels-container"),
  formPrice: $("#form-price"),
  formRate: $("#form-rate"),
  formPackaging: $("#form-packaging"),
  formBadge: $("#form-badge"),
  formImageInput: $("#form-image"),
  formImagePreview: $("#form-image-preview"),
  formVisualAidInput: $("#form-visual-aid"),
  formVisualAidPreview: $("#form-visual-aid-preview"),
  formRemoveVisualAidBtn: $("#form-remove-visual-aid-btn"),
  formTitle: $("#admin-form-title"),
  formSubmitBtn: $("#form-submit-btn"),
  formCancelBtn: $("#form-cancel-btn"),

  // Toast
  toastContainer: $("#toast-container"),

  // Catalogue export (admin header)
  catalogueDropdown: $("#catalogue-dropdown"),
  catalogueDropdownBtn: $("#catalogue-dropdown-btn"),
  catalogueDropdownMenu: $("#catalogue-dropdown-menu"),
  downloadCatalogueBtn: $("#download-catalogue-btn"),
  downloadRateCatalogueBtn: $("#download-rate-catalogue-btn"),
  downloadImageCatalogueBtn: $("#download-image-catalogue-btn"),
  downloadVisualAidCatalogueBtn: $("#download-visual-aid-catalogue-btn"),
  // Catalogue export (public, main catalog header)
  publicDownloadCatalogueBtn: $("#public-download-catalogue-btn"),
  printableCatalogue: $("#printable-catalogue"),

  // Image zoom
  imageZoomModal: $("#image-zoom-modal"),
  imageZoomContent: $("#image-zoom-content"),
  imageZoomClose: $("#image-zoom-close"),
};
