// Turns picked files into what the read endpoints accept: photos shrunk to
// JPEG in the browser (iPhone HEIC included), PDFs passed through.

const MAX_PDF_BYTES = 3 * 1024 * 1024;
const MAX_BATCH_CHARS = 4200000; // Vercel's request limit is 4.5 MB

const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const isHeic = (f) => /^image\/hei[cf]/.test(f.type) || /\.hei[cf]$/i.test(f.name);

function readBase64(blob) {
  return new Promise(function(resolve, reject) {
    const r = new FileReader();
    r.onload = function() { resolve(String(r.result).split(",")[1] || ""); };
    r.onerror = function() { reject(new Error("read")); };
    r.readAsDataURL(blob);
  });
}

function loadImage(blob) {
  return new Promise(function(resolve, reject) {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = function() { resolve({ img, url }); };
    img.onerror = function() { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}

async function shrink(file, maxEdge) {
  let loaded;
  try {
    loaded = await loadImage(file);
  } catch (e) {
    if (!isHeic(file)) throw e;
    // Safari opens HEIC itself; other browsers need the converter.
    const { heicTo } = await import("heic-to/csp");
    loaded = await loadImage(await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 }));
  }
  const { img, url } = loaded;
  try {
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Drawing to a canvas also drops the photo's GPS and camera data.
    return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Throws an Error whose message can be shown to visitors.
export async function prepareFile(file, { maxEdge }) {
  if (isPdf(file)) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name} is over 3 MB. Upload just the page with the usage and charges, or a photo of it.`);
    return { mediaType: "application/pdf", data: await readBase64(file) };
  }
  try {
    return { mediaType: "image/jpeg", data: await shrink(file, maxEdge) };
  } catch {
    throw new Error(`${file.name} couldn't be opened. Save it as a JPEG or PDF and try again.`);
  }
}

// Splits prepared files into requests that fit the size limit.
export function batches(files, maxCount) {
  const out = [];
  let size = 0;
  files.forEach(function(f) {
    const cur = out[out.length - 1];
    if (!cur || cur.length >= maxCount || size + f.data.length > MAX_BATCH_CHARS) { out.push([f]); size = f.data.length; }
    else { cur.push(f); size += f.data.length; }
  });
  return out;
}
