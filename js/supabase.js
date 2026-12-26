/*
 * Supabase sync layer. The client SDK is loaded lazily (dynamic import)
 * so it never blocks first paint and is skipped entirely when remote
 * persistence is disabled.
 */
import { state, saveToStorage } from "./store.js";
import { SEED_PRODUCTS } from "./data.js";
import { showToast } from "./utils.js";

const SUPABASE_URL = "https://ernnvnruesxnroquvede.supabase.co";
const SUPABASE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVybm52bnJ1ZXN4bnJvcXV2ZWRlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcwMzc2OTYsImV4cCI6MjA5MjYxMzY5Nn0.4wMpVSUPgihN3HwBvNvEk-SOSWFfEhj9Tb0mkeM7qXg";

export const useRemote = SUPABASE_URL !== "YOUR_SUPABASE_URL_HERE";

let clientPromise = null;

// Lazily import the SDK and create the client only once, on first use.
async function getClient() {
  if (!useRemote) return null;
  if (!clientPromise) {
    clientPromise = import("https://esm.sh/@supabase/supabase-js@2")
      .then((mod) => mod.createClient(SUPABASE_URL, SUPABASE_KEY))
      .catch((e) => {
        console.error("Supabase SDK load failed:", e);
        return null;
      });
  }
  return clientPromise;
}

const PRODUCT_IMAGES_BUCKET = "product-images";

// Uploads a client-resized data URL (from the admin form) to Supabase
// Storage instead of letting it land in the `products` table, where a
// base64 blob per row used to balloon a plain `select *` into tens of
// megabytes. Returns the public URL, or null if the upload failed (callers
// fall back to keeping the data URL locally rather than losing the edit).
export async function uploadProductImageToStorage(productId, kind, dataUrl) {
  const client = await getClient();
  if (!client) return null;
  const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl || "");
  if (!match) return null;
  try {
    const mime = match[1];
    const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const path = `products/${encodeURIComponent(productId)}/${kind}.${ext}`;
    const { error } = await client.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .upload(path, bytes, { contentType: mime, upsert: true });
    if (error) throw error;

    const { data } = client.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path);
    // Same path is overwritten on re-upload; version the URL so browsers/CDN
    // don't keep serving the old (e.g. blurry) copy.
    return `${data.publicUrl}?v=${Date.now()}`;
  } catch (e) {
    console.error(`Supabase storage upload error (${kind}):`, e);
    return null;
  }
}

export async function fetchProductsFromRemote() {
  const client = await getClient();
  if (!client) return;
  try {
    const { data, error } = await client.from("products").select("*");
    if (error) throw error;
    if (data && data.length > 0) {
      state.products = data;
      saveToStorage("cr_products", state.products);
    }
  } catch (e) {
    console.error("Supabase fetch products error:", e);
  }
}

export async function fetchOrdersFromRemote() {
  const client = await getClient();
  if (!client) return;
  try {
    const { data, error } = await client.from("orders").select("*");
    if (error) throw error;
    if (data) {
      state.orders = data;
      saveToStorage("cr_orders", state.orders);
    }
  } catch (e) {
    console.error("Supabase fetch orders error:", e);
  }
}

export async function upsertOrderRemote(dbOrder) {
  const client = await getClient();
  if (!client) return;
  const { error } = await client.from("orders").upsert([dbOrder]);
  if (error) console.error("Could not save order to Supabase:", error);
}

export async function deleteProductRemote(id) {
  const client = await getClient();
  if (!client) return { error: null };
  return client.from("products").delete().eq("id", id);
}

export async function upsertProductsRemote(rows) {
  const client = await getClient();
  if (!client) return { error: null };
  return client.from("products").upsert(rows);
}

export async function seedSupabase() {
  const client = await getClient();
  if (!client) {
    alert("Please configure SUPABASE_URL and SUPABASE_KEY in js/supabase.js first.");
    return;
  }
  if (!confirm("This will upload SEED_PRODUCTS to the Supabase database. Are you sure?")) return;

  showToast("info", "Seeding", "Uploading products...");
  try {
    const { error } = await client.from("products").upsert(SEED_PRODUCTS);
    if (error) throw error;
    showToast("success", "Success", "Products seeded to database!");
    await fetchProductsFromRemote();
    const { renderProducts } = await import("./catalog.js?v=3.5");
    renderProducts();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}
