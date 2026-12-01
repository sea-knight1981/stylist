// IndexedDB storage, kept on the phone. Stores: items, history, kv (profile, feedback, settings).

const DB_NAME = 'stylist';
const VERSION = 1;
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('history')) db.createObjectStore('history', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => resolve(out && 'result' in out ? out.result : out);
    t.onerror = () => reject(t.error);
  }));
}

export const db = {
  all: store => tx(store, 'readonly', s => s.getAll()),
  put: (store, val) => tx(store, 'readwrite', s => s.put(val)),
  del: (store, key) => tx(store, 'readwrite', s => s.delete(key)),
  clear: store => tx(store, 'readwrite', s => s.clear()),
  get: (key, fallback) => tx('kv', 'readonly', s => s.get(key)).then(v => v === undefined ? fallback : v),
  set: (key, val) => tx('kv', 'readwrite', s => s.put(val, key)),
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function exportAll() {
  const [items, history, profile, feedback] = await Promise.all([
    db.all('items'), db.all('history'), db.get('profile', null), db.get('feedback', {}),
  ]);
  return { app: 'personal-stylist', version: 1, exported: new Date().toISOString(), items, history, profile, feedback };
}

export async function importAll(data) {
  if (!data || data.app !== 'personal-stylist' || !Array.isArray(data.items)) throw new Error('Not a stylist backup file');
  await db.clear('items'); await db.clear('history');
  for (const it of data.items) await db.put('items', it);
  for (const h of data.history || []) await db.put('history', h);
  if (data.profile) await db.set('profile', data.profile);
  await db.set('feedback', data.feedback || {});
}

export async function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (_) { /* ignore */ }
  return false;
}
