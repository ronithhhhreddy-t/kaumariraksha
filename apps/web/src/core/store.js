// Offline-first storage. Collections live in memory for instant synchronous reads and are
// persisted to IndexedDB (object store "kv"). Large binary data (recordings, scans) goes to "blobs".

const DB_NAME = 'mother001';
const DB_VERSION = 1;
let db = null;
const mem = Object.create(null);
const subs = new Map();
const timers = new Map();

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return resolve(null);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve(null);
  });
}

function tx(storeName, mode, fn) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve(undefined);
    const t = db.transaction(storeName, mode);
    const s = t.objectStore(storeName);
    let result;
    const r = fn(s);
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function initStore() {
  try { db = await openDb(); } catch { db = null; }
  if (db) {
    await new Promise((resolve) => {
      const t = db.transaction('kv', 'readonly');
      const s = t.objectStore('kv');
      const req = s.openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (c) { mem[c.key] = c.value; c.continue(); }
      };
      t.oncomplete = resolve;
      t.onerror = resolve;
    });
  } else {
    // Fallback: localStorage (private mode / old browsers)
    try {
      const raw = localStorage.getItem('mother001_store');
      if (raw) Object.assign(mem, JSON.parse(raw));
    } catch { /* ignore */ }
  }
}

function persist(name) {
  clearTimeout(timers.get(name));
  timers.set(name, setTimeout(() => {
    timers.delete(name);
    if (db) {
      tx('kv', 'readwrite', (s) => s.put(mem[name], name)).catch((e) => console.warn('store persist failed', name, e));
    } else {
      try { localStorage.setItem('mother001_store', JSON.stringify(mem)); } catch { /* quota */ }
    }
  }, 60));
}

/** Flush pending writes immediately (before unload / lock). */
export function flush() {
  for (const [name, t] of timers) {
    clearTimeout(t);
    timers.delete(name);
    if (db) tx('kv', 'readwrite', (s) => s.put(mem[name], name)).catch(() => {});
  }
}

const clone = (v) => (v === undefined ? v : typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

export function get(name, fallback) {
  if (mem[name] === undefined && fallback !== undefined) return clone(fallback);
  return mem[name];
}

export function set(name, value) {
  mem[name] = value;
  persist(name);
  emit(name, value);
  return value;
}

export function update(name, fn, fallback) {
  return set(name, fn(get(name, fallback)));
}

export const list = (name) => (Array.isArray(mem[name]) ? mem[name] : []);

export const uid = (p = '') =>
  p + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Math.random().toString(36).slice(2) + Date.now().toString(36));

export function add(name, item, { append = false } = {}) {
  const it = { id: item.id || uid(), createdAt: item.createdAt || Date.now(), ...item };
  set(name, append ? [...list(name), it] : [it, ...list(name)]);
  return it;
}

export function patch(name, id, changes) {
  let out = null;
  set(name, list(name).map((x) => (x.id === id ? (out = { ...x, ...(typeof changes === 'function' ? changes(x) : changes) }) : x)));
  return out;
}

export function remove(name, id) {
  set(name, list(name).filter((x) => x.id !== id));
}

export const find = (name, id) => list(name).find((x) => x.id === id);

export function subscribe(name, cb) {
  if (!subs.has(name)) subs.set(name, new Set());
  subs.get(name).add(cb);
  return () => subs.get(name)?.delete(cb);
}

function emit(name, value) {
  subs.get(name)?.forEach((cb) => { try { cb(value); } catch (e) { console.error(e); } });
  subs.get('*')?.forEach((cb) => { try { cb(name, value); } catch (e) { console.error(e); } });
}

/* ───────── blobs ───────── */
const blobMem = new Map();
export async function putBlob(id, blob) {
  if (!db) { blobMem.set(id, blob); return id; }
  await tx('blobs', 'readwrite', (s) => s.put(blob, id));
  return id;
}
export async function getBlob(id) {
  if (!db) return blobMem.get(id);
  return tx('blobs', 'readonly', (s) => s.get(id));
}
export async function delBlob(id) {
  if (!db) { blobMem.delete(id); return; }
  await tx('blobs', 'readwrite', (s) => s.delete(id));
}

/** Store a CryptoKey (non-extractable keys can be persisted in IndexedDB, never exported). */
export async function putKey(id, key) {
  if (!db) { blobMem.set('key:' + id, key); return; }
  await tx('blobs', 'readwrite', (s) => s.put(key, 'key:' + id));
}
export async function getKey(id) {
  if (!db) return blobMem.get('key:' + id);
  return tx('blobs', 'readonly', (s) => s.get('key:' + id));
}

export async function wipeAll() {
  for (const k of Object.keys(mem)) delete mem[k];
  if (db) {
    await tx('kv', 'readwrite', (s) => s.clear());
    await tx('blobs', 'readwrite', (s) => s.clear());
  }
  try { localStorage.removeItem('mother001_store'); } catch { /* ignore */ }
}

export const keys = () => Object.keys(mem);
