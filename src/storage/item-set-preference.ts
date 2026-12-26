import { itemSetJSON, type ItemSet } from './item-sets';

export const ITEM_SET_SELECTION_KEY = 'web-lol-item-set-selection-v1';
const validKey = /^[0-9a-f]{16}$/;

/** Match a parsed set by content, independent of its list position and local authorship. */
export function itemSetSelectionKey(set: ItemSet): string {
  const text = itemSetJSON(set);
  // Two small non-cryptographic hashes keep the preference fixed-size even for large sets.
  let fnv = 0x811c9dc5;
  let djb = 5381;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    fnv = Math.imul(fnv ^ code, 0x01000193);
    djb = Math.imul(djb, 33) ^ code;
  }
  return [fnv, djb].map((value) => (value >>> 0).toString(16).padStart(8, '0')).join('');
}

export function readItemSetSelection(storage?: Pick<Storage, 'getItem'>): string | null {
  try {
    const key = (storage ?? globalThis.localStorage).getItem(ITEM_SET_SELECTION_KEY);
    return typeof key === 'string' && validKey.test(key) ? key : null;
  } catch {
    return null;
  }
}

export function writeItemSetSelection(key: string, storage?: Pick<Storage, 'setItem'>): boolean {
  if (!validKey.test(key)) return false;
  try {
    (storage ?? globalThis.localStorage).setItem(ITEM_SET_SELECTION_KEY, key);
    return true;
  } catch {
    return false;
  }
}

/** Call after the manager successfully saves an edit or removal. */
export function updateItemSetSelection(
  previous: ItemSet,
  replacement: ItemSet | null,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
): void {
  const key = readItemSetSelection(storage);
  if (!key || key !== itemSetSelectionKey(previous)) return;
  if (replacement) {
    const next = itemSetSelectionKey(replacement);
    if (key !== next) writeItemSetSelection(next, storage);
    return;
  }
  try {
    (storage ?? globalThis.localStorage).removeItem(ITEM_SET_SELECTION_KEY);
  } catch {
    // A stale preference is ignored when the set is absent from the shop.
  }
}
