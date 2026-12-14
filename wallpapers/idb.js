/* ═══ ذخیرهٔ والپیپرهای شخصی در IndexedDB ═══ */
const DB_NAME = "promptam-walls";
const STORE = "walls";
const META = "meta";
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const st = t.objectStore(STORE);
    const out = fn(st);
    t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    t.onerror = () => reject(t.error);
  });
}

export async function putWall(rec) {
  return tx("readwrite", (st) => st.put(rec));
}
export async function getWall(id) {
  const r = await tx("readonly", (st) => st.get(id));
  return r;
}
export async function deleteWall(id) {
  return tx("readwrite", (st) => st.delete(id));
}
export async function allWalls() {
  const r = await tx("readonly", (st) => st.getAll());
  return r || [];
}
export async function clearWalls() {
  return tx("readwrite", (st) => st.clear());
}
