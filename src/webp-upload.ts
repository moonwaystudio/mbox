const WEBP_TYPE = "image/webp";
const WEBP_QUALITY = 0.9;
const PREFERENCE_KEY = "mbox:upload-as-webp";
const PREFERENCE_EVENT = "mbox:webp-upload-preference";
let temporaryPreference: boolean | undefined;

export function webpUploadEnabled(): boolean {
  if (typeof window === "undefined") return false;
  if (temporaryPreference !== undefined) return temporaryPreference;
  try { return window.localStorage.getItem(PREFERENCE_KEY) === "true"; }
  catch { return false; }
}

export function setWebpUploadEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(PREFERENCE_KEY, String(enabled));
    temporaryPreference = undefined;
  } catch { temporaryPreference = enabled; }
  window.dispatchEvent(new CustomEvent<boolean | null>(PREFERENCE_EVENT, { detail: temporaryPreference ?? null }));
}

export function subscribeToWebpUpload(notify: () => void): () => void {
  const onLocalChange = (event: Event) => {
    const detail = (event as CustomEvent<boolean | null>).detail;
    temporaryPreference = typeof detail === "boolean" ? detail : undefined;
    notify();
  };
  const onStorageChange = (event: StorageEvent) => {
    if (event.key !== PREFERENCE_KEY && event.key !== null) return;
    try { if (event.storageArea !== window.localStorage) return; }
    catch { return; }
    temporaryPreference = undefined;
    notify();
  };
  window.addEventListener(PREFERENCE_EVENT, onLocalChange);
  window.addEventListener("storage", onStorageChange);
  return () => {
    window.removeEventListener(PREFERENCE_EVENT, onLocalChange);
    window.removeEventListener("storage", onStorageChange);
  };
}

export async function prepareWebpUploads(files: File[]): Promise<File[]> {
  const prepared: File[] = [];
  // Decode one file at a time to avoid allocating a full canvas per image in the batch.
  for (const file of files) prepared.push(await convertUploadToWebp(file));
  return prepared;
}

async function convertUploadToWebp(file: File): Promise<File> {
  if (file.type === WEBP_TYPE) return file;
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    throw new Error(`“${file.name}”不受支持，请选择 JPEG、PNG 或 WebP 图片。`);
  }

  let url: string | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    await image.decode();

    canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context || !canvas.width || !canvas.height) throw new Error("Image could not be drawn");
    context.drawImage(image, 0, 0);
    const target = canvas;
    const blob = await new Promise<Blob | null>((resolve) => target.toBlob(resolve, WEBP_TYPE, WEBP_QUALITY));
    // Unsupported output formats can cause canvas to silently return PNG.
    if (!blob?.size || blob.type !== WEBP_TYPE) throw new Error("WebP encoding failed");
    const name = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${name}.webp`, { type: WEBP_TYPE, lastModified: file.lastModified });
  } catch {
    throw new Error(`“${file.name}”无法转换为 WebP，请检查图片，或关闭转换后重试。`);
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (canvas) canvas.width = canvas.height = 0;
  }
}
