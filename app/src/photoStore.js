// Visit photos are kept on this device in IndexedDB, resized so a full home walk
// stays small. "Save to CRM" uploads them; a photo then also has a url.
const DB = "eg-visit", STORE = "photos", MAX_EDGE = 1600;

function run(mode, fn) {
  return new Promise((resolve, reject) => {
    // Some phones never answer when storage is full or blocked.
    const timer = setTimeout(() => reject(new Error("This device's photo storage isn't responding.")), 10000);
    const fail = (e) => { clearTimeout(timer); reject(e || new Error("This device can't store photos right now.")); };
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = open.onblocked = () => fail(open.error);
      open.onsuccess = () => {
        try {
          const tx = open.result.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          tx.oncomplete = () => { clearTimeout(timer); open.result.close(); resolve(req.result); };
          tx.onerror = tx.onabort = () => { open.result.close(); fail(tx.error); };
        } catch (e) { open.result.close(); fail(e); }
      };
    } catch (e) { fail(e); }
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
// Hand-off file helpers: photos travel as text inside the visit file.
export async function photoToText(photo) {
  const blob = await photoBlob(photo);
  if (!blob) return null;
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
}
export async function photoFromText(text) {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(text || "");
  if (!match) throw new Error("A photo in this file could not be read.");
  const bytes = Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0));
  return savePhoto(new Blob([bytes], { type: "image/jpeg" }));
}
export const loadPhoto = (id) => run("readonly", (s) => s.get(id));
// The photo itself, from this device or, for a visit opened from the CRM, its link.
export async function photoBlob(photo) {
  const blob = await loadPhoto(photo.id).catch(() => null);
  if (blob || !photo.url) return blob || null;
  try { const r = await fetch(photo.url); return r.ok ? await r.blob() : null; } catch { return null; }
}
export const deletePhoto = (id) => run("readwrite", (s) => s.delete(id));
export const clearPhotos = () => run("readwrite", (s) => s.clear());
