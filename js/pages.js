/* Pages opened from the header. Each has its own address, so Back and links work. */
import { $ } from "./dom.js";

const PAGES = {
  "#reminder-card": "#reminder-page",
  "#image-reminder-card": "#image-reminder-page",
  "#certificate": "#certificate-page",
  "#visiting-card": "#visiting-page",
};

/* `onOpen` maps an address to a function to run whenever that page opens. */
export function initPages(onOpen = {}) {
  let current = null;
  const show = () => {
    const page = PAGES[location.hash] ? location.hash : "";
    if (page === current) return;
    const first = current === null;
    current = page;
    $("#catalog-page").hidden = page !== "";
    $("#site-header .search-bar").hidden = page !== "";
    Object.entries(PAGES).forEach(([hash, selector]) => {
      $(selector).hidden = hash !== page;
      const link = $(`#header-nav [href="${hash}"]`);
      if (hash === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    if (page || !first) window.scrollTo({ top: 0, behavior: "instant" });
    onOpen[page]?.();
  };
  window.addEventListener("hashchange", show);
  show();
}
