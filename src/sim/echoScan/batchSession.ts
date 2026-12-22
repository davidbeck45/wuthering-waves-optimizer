// Wuthering Tools+: the photo importer's work, kept outside its component (batch 31, states-01 and states-07).
//
// The rows lived in PhoneEchoBatchParser.vue. Ryan's importer unmounts that component to show the duplicate review, so
// Cancel there threw away every row; leaving the page did the same. And the album's photos were marked "imported" on
// the press of Add, before anything was saved, so the next album scan skipped echoes that were never added.
//
// Here the rows, the album and a scan that is running belong to this module: they last until they are added, cleared
// or the page is reloaded (which asks first). A photo is marked when the inventory saves its echo (`expectSaves`).
//
// The one reload the app makes by itself (perf/chunkReload.ts, a tab older than the site) asks `hasRowsNotAdded` first.
import { computed, effectScope, nextTick, ref, shallowRef, watch } from "vue";
import { holdReload } from "../perf/chunkReload";
import { refusedStores } from "../storage/persistGuard";
import type { AlbumPhoto, ScanItem } from "./batchItems";

export interface AlbumInfo {
  albumId: string | null;
  resolvedUrl: string;
  photos: AlbumPhoto[];
}

export const items = ref<ScanItem[]>([]);
export const isScanning = ref(false);
export const progress = ref({ done: 0, total: 0 });
export const currentStep = ref("");
export const albumUrl = ref("");
export const album = ref<AlbumInfo | null>(null);
export const includeImported = ref(false);
export const importedIds = ref<Set<string>>(new Set());

/** rows the player saw in the review and chose not to add: still in the table, but nothing to warn about */
const declined = ref<Set<string>>(new Set());

/** rows whose very echo the inventory holds: a second photo of it, or a review of duplicates that was cancelled */
const owned = shallowRef<ReadonlySet<string>>(new Set());
let following: ReturnType<typeof effectScope> | null = null;
/** Keeps `owned` in step with the rows and the inventory, on every page. The importer gives the comparison, because the
 *  echo tables it needs are too heavy for this module. Returns the stop. */
export function followOwned(ownedRows: () => ReadonlySet<string>): () => void {
  following?.stop();
  const scope = (following = effectScope(true));
  scope.run(() => watch(ownedRows, (ids) => (owned.value = ids), { immediate: true }));
  return () => scope.stop();
}

/** Rows with a read echo that is not in the inventory yet. A row left out in the review counts again once it is ticked. */
export const rowsNotAdded = computed(() => items.value.filter((item) => item.record && !owned.value.has(item.id) && (item.include || !declined.value.has(item.id))).length);

/** Work a reload would throw away: read rows that were not added, or a scan that is running. */
export const hasRowsNotAdded = (): boolean => rowsNotAdded.value > 0 || isScanning.value;
holdReload(hasRowsNotAdded);

export function clearRows(): void {
  items.value = [];
  declined.value = new Set();
  progress.value = { done: 0, total: 0 };
  endImport();
}

// ---- which photos of an album are in the inventory already, remembered in this browser
const ALBUM_MEMORY_KEY = "wuthering-tools-plus.echoScan.albums";

export const albumKeyOf = (info: AlbumInfo | null): string | null => info?.albumId ?? info?.resolvedUrl ?? null;

export function loadImportedIds(key: string): Set<string> {
  try {
    const all = JSON.parse(localStorage.getItem(ALBUM_MEMORY_KEY) ?? "{}") as Record<string, { photoIds?: string[] }>;
    return new Set(all[key]?.photoIds ?? []);
  } catch {
    return new Set();
  }
}

export function saveImportedIds(key: string, ids: Set<string>): void {
  try {
    const all = JSON.parse(localStorage.getItem(ALBUM_MEMORY_KEY) ?? "{}") as Record<string, unknown>;
    all[key] = { photoIds: [...ids], updatedAt: new Date().toISOString() };
    localStorage.setItem(ALBUM_MEMORY_KEY, JSON.stringify(all));
  } catch {
    /* storage may be unavailable; the memory is a convenience */
  }
}

/** `key`: the album the photos came from, which may no longer be the one that is open. */
export function rememberImported(photoIds: readonly string[], key: string | null): void {
  if (!key || !photoIds.length) return;
  const next = loadImportedIds(key);
  for (const id of photoIds) next.add(id);
  saveImportedIds(key, next);
  if (key === albumKeyOf(album.value)) importedIds.value = next;
}

// ---- from "Add" to the inventory
interface ExpectedSave {
  itemId: string;
  /** what the echo is, in the inventory's own terms (utils/echoIdentity.ts) */
  key: string;
}
/** the inventory store, as far as this needs it */
interface SaveWatch {
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  $onAction(callback: (context: { name: string; args: unknown[]; after(done: () => void): void }) => void, detached?: boolean): () => void;
}

let expected: ExpectedSave[] = [];
let saved = 0;
// eslint-disable-next-line no-unused-vars -- the parameters of a function type
let inInventory: (key: string) => boolean = () => false;
let unwatch: (() => void) | null = null;
let settle: ReturnType<typeof setTimeout> | null = null;

/** A row is done: out of the table, its photo remembered. Not when the browser refused to store the inventory (it is
 *  full): the echo is gone after a reload then, and the next album scan must find its photo again. The store writes a
 *  tick after the save. */
function finish(itemId: string): void {
  const item = items.value.find((i) => i.id === itemId);
  if (!item) return;
  items.value = items.value.filter((i) => i.id !== itemId);
  const { photo, albumKey } = item;
  if (!photo) return;
  void nextTick(() => {
    if (!refusedStores.value.includes("inventory")) rememberImported([photo.id], albumKey ?? null);
  });
}

/**
 * The rows handed to the importer, which may still ask about duplicates, save some, or be cancelled. Each row leaves
 * the table when the inventory saves its echo, and only then is its photo marked.
 */
// eslint-disable-next-line no-unused-vars -- the parameters of a function type
export function expectSaves(rows: ExpectedSave[], store: SaveWatch, keyOf: (echo: unknown) => string, isInInventory: (key: string) => boolean): void {
  endImport();
  expected = rows;
  inInventory = isInInventory;
  unwatch = store.$onAction(({ name, args, after }) => {
    if (name !== "saveEcho") return;
    after(() => {
      const key = keyOf(args[0]);
      const at = expected.findIndex((e) => e.key === key);
      if (at < 0) return;
      const [row] = expected.splice(at, 1);
      saved += 1;
      finish(row!.itemId);
      // the saves of one import follow each other without a pause
      if (settle) clearTimeout(settle);
      settle = setTimeout(endImport, 0);
    });
  }, true);
}

/**
 * The import is over. After a confirmed one, the rows left are those the player unticked in the review: a duplicate the
 * inventory holds is done (its photo too); anything else stays in the table, unticked. After Cancel nothing was
 * saved and every row stays as it was.
 */
export function endImport(): void {
  if (settle) clearTimeout(settle);
  settle = null;
  unwatch?.();
  unwatch = null;
  const left = saved ? expected : [];
  expected = [];
  saved = 0;
  for (const { itemId, key } of left) {
    if (inInventory(key)) {
      finish(itemId);
      continue;
    }
    const item = items.value.find((i) => i.id === itemId);
    if (item) item.include = false;
    declined.value = new Set([...declined.value, itemId]);
  }
}

// ---- a reload or a closed tab asks first, on every page while there are rows (no listener otherwise: a page with one
// is kept out of the browser's back/forward cache)
const ask = (event: BeforeUnloadEvent): void => event.preventDefault();
let guard: ReturnType<typeof effectScope> | null = null;
export function guardUnload(host: Pick<Window, "addEventListener" | "removeEventListener"> = window): () => void {
  if (!guard) {
    guard = effectScope(true);
    guard.run(() =>
      watch(hasRowsNotAdded, (yes) => (yes ? host.addEventListener("beforeunload", ask) : host.removeEventListener("beforeunload", ask)), { immediate: true, flush: "sync" }),
    );
  }
  return () => {
    guard?.stop();
    guard = null;
    host.removeEventListener("beforeunload", ask);
  };
}
