// Stockage local (IndexedDB). Tout reste sur l'appareil.
// Magasins : items (la collection), kv (réglages, historique), cache (réponses de l'API).

const DB_NAME = "classeur";
const DB_VERSION = 1;
let dbPromise;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("items")) db.createObjectStore("items", { keyPath: "id" });
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache");
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Base bloquée par un autre onglet"));
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Transaction annulée"));
  }));
}

const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const db = {
  allItems: () => tx("items", "readonly", (s) => req2p(s.getAll())),
  putItem: (item) => tx("items", "readwrite", (s) => { s.put(item); }),
  putItems: (items) => tx("items", "readwrite", (s) => { for (const it of items) s.put(it); }),
  deleteItem: (id) => tx("items", "readwrite", (s) => { s.delete(id); }),
  clearItems: () => tx("items", "readwrite", (s) => { s.clear(); }),

  get: (key) => tx("kv", "readonly", (s) => req2p(s.get(key))),
  set: (key, value) => tx("kv", "readwrite", (s) => { s.put(value, key); }),
  clearKv: () => tx("kv", "readwrite", (s) => { s.clear(); }),

  cacheGet: (key) => tx("cache", "readonly", (s) => req2p(s.get(key))),
  cacheSet: (key, value) => tx("cache", "readwrite", (s) => { s.put(value, key); }),
  clearCache: () => tx("cache", "readwrite", (s) => { s.clear(); }),
};
