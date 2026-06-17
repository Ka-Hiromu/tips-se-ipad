// Tips_SE iPad — IndexedDB 永続化
// sounds: 音源バイト列(Blob)を id で保存し、再起動後も復元できるようにする。
// kv:     プリセット(パッド構成)などの小さなデータ。

const DB_NAME = "tips_se_ipad";
const DB_VER = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("sounds")) db.createObjectStore("sounds");
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(store, mode, fn) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && r.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

// ---- 音源(Blob) ----
export function putSound(id, blob) { return tx("sounds", "readwrite", s => s.put(blob, id)); }
export function getSound(id) { return tx("sounds", "readonly", s => s.get(id)); }
export function delSound(id) { return tx("sounds", "readwrite", s => s.delete(id)); }
export function allSoundIds() { return tx("sounds", "readonly", s => s.getAllKeys()); }

// ---- KV（プリセット等） ----
export function putKV(key, value) { return tx("kv", "readwrite", s => s.put(value, key)); }
export function getKV(key) { return tx("kv", "readonly", s => s.get(key)); }

const PRESET_KEY = "preset";
export function savePreset(preset) { return putKV(PRESET_KEY, preset); }
export function loadPreset() { return getKV(PRESET_KEY); }
