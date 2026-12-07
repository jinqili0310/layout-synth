/**
 * Images from the user's own files. SPEC 2.4 bounds `src` to 2048 characters and localStorage holds only a
 * few megabytes, so a file is scaled down and kept in IndexedDB, and the page stores `local:<id>`.
 */
const DB_NAME = 'layout-editor-images';
const STORE = 'images';
const MAX_SIDE = 1600;
export const LOCAL_PREFIX = 'local:';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened'));
  });
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onerror = () => { db.close(); reject(tx.error ?? request.error ?? new Error('IndexedDB request failed')); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error('IndexedDB request aborted (storage may be full)')); };
  }));
}

export interface PreparedFile {
  blob: Blob;
  width: number;
  height: number;
}

/** Decodes the file, measures it and scales it so its longer side is at most MAX_SIDE px. */
export async function prepareFile(file: File): Promise<PreparedFile> {
  const bitmap = await createImageBitmap(file);
  const natural = { width: bitmap.width, height: bitmap.height };
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
  if (!blob) throw new Error('the image could not be encoded');
  return { blob, ...natural };
}

export async function saveLocalImage(id: string, blob: Blob): Promise<string> {
  await run('readwrite', (store) => store.put(blob, id));
  return `${LOCAL_PREFIX}${id}`;
}

export function deleteLocalImages(srcs: readonly string[]): Promise<void> {
  const ids = srcs.filter((src) => src.startsWith(LOCAL_PREFIX)).map((src) => src.slice(LOCAL_PREFIX.length));
  if (ids.length === 0) return Promise.resolve();
  return openDb().then((db) => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    for (const id of ids) tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error('IndexedDB delete failed')); };
  }));
}

const objectUrls = new Map<string, Promise<string>>();

/** A URL the browser can draw: the src itself, or an object URL for a `local:` image. */
export function resolveImage(src: string): Promise<string> {
  if (!src.startsWith(LOCAL_PREFIX)) return Promise.resolve(src);
  let url = objectUrls.get(src);
  if (!url) {
    url = run<unknown>('readonly', (store) => store.get(src.slice(LOCAL_PREFIX.length))).then((value) => {
      if (!(value instanceof Blob)) throw new Error(`image ${src} is not in this browser's storage`);
      return URL.createObjectURL(value);
    });
    objectUrls.set(src, url);
  }
  return url;
}

/** The natural size of an image at a URL. */
export function measureUrl(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('the image could not be loaded from that address'));
    img.src = url;
  });
}
