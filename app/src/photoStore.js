// Visit photos live on this device only, in IndexedDB. They are resized first so
// a full home walk stays small. Nothing is uploaded; the advisor shares them.
const DB = "eg-visit", STORE = "photos", MAX_EDGE = 1600;

function run(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
}

async function resize(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error("This file could not be read as a photo."));
      i.src = url;
    });
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    // Re-encoding also drops the photo's location data.
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    if (!blob) throw new Error("This photo could not be processed.");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

export async function savePhoto(file) {
  const blob = await resize(file);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await run("readwrite", (s) => s.put(blob, id));
  return id;
}
export const loadPhoto = (id) => run("readonly", (s) => s.get(id));
export const deletePhoto = (id) => run("readwrite", (s) => s.delete(id));
export const clearPhotos = () => run("readwrite", (s) => s.clear());
