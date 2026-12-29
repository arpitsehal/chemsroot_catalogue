/* Favourite products, remembered on this device. */
import { loadFromStorage, saveToStorage } from "./store.js";

const favourites = new Set(loadFromStorage("cr_favourites", []));

export const isFavourite = (id) => favourites.has(id);

export function toggleFavourite(id) {
  if (!favourites.delete(id)) favourites.add(id);
  saveToStorage("cr_favourites", [...favourites]);
  return favourites.has(id);
}
