/* One-click download of a product photo or visual aid. */
import { state } from "./store.js";
import { showToast } from "./utils.js";

const EXTENSIONS = { "image/jpeg": "jpg", "image/svg+xml": "svg" };

async function saveImage(src, name) {
  // Browsers ignore the download filename for images on another site, so
  // fetch the file first. "reload" skips the copy cached by the <img> tag,
  // which may lack the headers that let us read it.
  const res = await fetch(src, { cache: "reload" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  if (!blob.type.startsWith("image/")) throw new Error(`Not an image: ${blob.type}`);

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${name}.${EXTENSIONS[blob.type] || blob.type.split("/")[1]}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

/* Saves whichever image is showing next to the clicked button. */
export async function downloadShownImage(button) {
  const root = button.closest("[data-product-id]");
  const p = state.products.find((pr) => pr.id === root?.dataset.productId);
  if (!p) return;
  const card = root.querySelector(".card-image");
  const src = card
    ? card.dataset.slide === "1" ? p.visualAid : p.image
    : root.querySelector(".details-photo, #image-zoom-content").getAttribute("src");
  const name = `${p.name}${src === p.visualAid ? " visual aid" : ""}`.replace(/[\\/:*?"<>|]+/g, "-").trim();

  button.disabled = true;
  try {
    await saveImage(src, name);
    showToast("success", "Image downloaded", name);
  } catch (e) {
    console.error("Image download failed:", e);
    showToast("error", "Download failed", "Please check your connection and try again.");
  } finally {
    button.disabled = false;
  }
}
