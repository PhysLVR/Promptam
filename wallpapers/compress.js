/* ═══ بهینه‌سازی تصویر والپیپر — تغییر اندازه + کدگذاری WebP ═══ */

export const PRESETS = {
  desktop: { maxSide: 2560, q: 0.82, label: "دسکتاپ" },
  mobile:  { maxSide: 1600, q: 0.82, label: "موبایل" },
};

function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

function drawScaled(img, maxSide) {
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, w, h);
  return cv;
}

function canvasToBlob(cv, type, q) {
  return new Promise((resolve, reject) => {
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), type, q);
  });
}

/* فشرده‌سازی یک فایل تصویر → { blob, thumb, w, h, size, mime } */
export async function compressImage(file, { maxSide = 2560, q = 0.82 } = {}) {
  const img = await decode(file);
  const cv = drawScaled(img, maxSide);

  /* WebP با چند سطح کیفیت — کوچک‌ترین نتیجهٔ قابل‌قبول */
  let blob = null;
  let usedQ = q;
  const supportsWebp = cv.toDataURL("image/webp").startsWith("data:image/webp");
  if (supportsWebp) {
    blob = await canvasToBlob(cv, "image/webp", q);
    if (blob.size > 900 * 1024) {
      usedQ = Math.max(0.6, q - 0.12);
      const b2 = await canvasToBlob(cv, "image/webp", usedQ);
      if (b2.size < blob.size) blob = b2;
    }
  } else {
    blob = await canvasToBlob(cv, "image/jpeg", q);
  }

  /* بندانگشتی */
  const tcv = drawScaled(img, 520);
  let thumb = await canvasToBlob(tcv, supportsWebp ? "image/webp" : "image/jpeg", 0.7);

  return {
    blob,
    thumb,
    w: cv.width,
    h: cv.height,
    size: blob.size,
    mime: blob.type,
  };
}

export async function blobURL(rec, key = "blob") {
  const b = rec[key] instanceof Blob ? rec[key] : (rec[key] && rec[key].blob);
  if (!b) return "";
  return URL.createObjectURL(b);
}
