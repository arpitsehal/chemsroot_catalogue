/*
 * Supabase sync layer. The client SDK is loaded lazily (dynamic import)
 * so it never blocks first paint and is skipped entirely when remote
 * persistence is disabled.
 */
import { state, saveToStorage } from "./store.js";

// Live or staging project, chosen by web address in js/env.js.
const { supabaseUrl: SUPABASE_URL, supabaseKey: SUPABASE_KEY } = window.CR_ENV;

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

// What visitors may read. The database refuses them `rate`, so asking for
// "*" without an admin login fails.
const PUBLIC_COLUMNS = 'id,name,composition,description,price,category,labels,image,badge,packaging,"visualAid"';

/* Loads products into state; with `asAdmin`, including rates. Returns whether it worked. */
export async function fetchProductsFromRemote(asAdmin = false) {
  const client = await getClient();
  if (!client) return false;
  try {
    const { data, error } = await client.from("products").select(asAdmin ? "*" : PUBLIC_COLUMNS);
    if (error) throw error;
    // Logged in while this visitor request was running: keep the full list.
    if (!asAdmin && state.isAdmin) return true;
    if (data && data.length > 0) {
      state.products = data;
      saveToStorage("cr_products", state.products);
    }
    return true;
  } catch (e) {
    console.error("Supabase fetch products error:", e);
    return false;
  }
}

// ── Admin login (Supabase Auth) ────────────────────────────
// The database decides who is an admin (see supabase_admin_security.sql).
// `state.isAdmin` only controls what this page shows.

// Rates must be loaded before the panel opens: saving a product whose rate
// is missing would blank it in the database.
async function enterAdmin(client) {
  const { data, error } = await client.rpc("is_admin");
  if (error) {
    console.error("Admin check failed:", error);
    return "Could not check admin access. Please try again.";
  }
  if (data !== true) {
    await client.auth.signOut({ scope: "local" });
    return "This account does not have admin access.";
  }
  if (!(await fetchProductsFromRemote(true))) return "Could not load the products. Please try again.";
  state.isAdmin = true;
  return null;
}

/* Returns an error message, or null when logged in. */
export async function adminLogin(email, password) {
  const client = await getClient();
  if (!client) return "Could not connect. Please check your internet and try again.";
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "invalid_credentials") return "Wrong email or password.";
    if (error.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
    console.error("Login failed:", error);
    return "Could not log in. Please try again.";
  }
  return enterAdmin(client);
}

/* Picks up a login remembered from an earlier visit. Returns whether it worked. */
export async function restoreAdmin() {
  const client = await getClient();
  if (!client) return false;
  const { data } = await client.auth.getSession();
  return data.session ? (await enterAdmin(client)) === null : false;
}

export async function adminLogout() {
  const client = await getClient();
  await client?.auth.signOut({ scope: "local" });
}

/* Runs when the login ends: logged out here, in another tab, or expired. */
export async function onAdminSignedOut(callback) {
  const client = await getClient();
  client?.auth.onAuthStateChange((event) => {
    // Supabase calls must not run inside this callback, so defer.
    if (event === "SIGNED_OUT" && state.isAdmin) setTimeout(callback, 0);
  });
}

export async function deleteProductRemote(id) {
  const client = await getClient();
  if (!client) return { error: null };
  // A refused delete is not an error, it just removes nothing.
  const { data, error } = await client.from("products").delete().eq("id", id).select("id");
  return { error: error || (data.length === 0 ? new Error("Nothing was deleted") : null) };
}

export async function upsertProductsRemote(rows) {
  const client = await getClient();
  if (!client) return { error: null };
  return client.from("products").upsert(rows);
}
