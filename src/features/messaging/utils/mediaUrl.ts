// src/features/messaging/utils/mediaUrl.ts

const MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/heic": ".heic",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/ogg": ".ogg",
  "audio/aac": ".aac",
  "audio/m4a": ".m4a",
  "audio/x-m4a": ".m4a",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "text/plain": ".txt",
};

/**
 * Resolves a human-readable filename with extension from originalName, URL, and MIME type.
 */
export function resolveFilename(
  url: string,
  mimeType?: string,
  originalName?: string
): string {
  if (originalName) {
    if (/\.[a-zA-Z0-9]{2,5}$/.test(originalName)) return originalName;
    return originalName + (MIME_EXT[mimeType ?? ""] ?? "");
  }
  const raw = url.split("/").pop()?.split("?")[0] ?? "file";
  let decoded = decodeURIComponent(raw);
  // Cloudinary public_ids are often "173...-name"; strip leading timestamp for readability.
  decoded = decoded.replace(/^\d{10,16}[-_]/, "");
  if (/\.[a-zA-Z0-9]{2,5}$/.test(decoded)) return decoded;
  return decoded + (MIME_EXT[mimeType ?? ""] ?? "");
}

/**
 * Checks whether an attachment is a PDF by MIME type or URL path.
 */
export function isPdfMedia(url?: string | null, mimeType?: string): boolean {
  if (mimeType === "application/pdf") return true;
  if (!url) return false;
  const cleanPath = url.split("?")[0].split("#")[0].toLowerCase();
  return cleanPath.endsWith(".pdf");
}

/**
 * Returns a safe direct URL for viewing/opening in a browser or iframe.
 * Never injects `fl_attachment:false` (which breaks Cloudinary `/raw/upload/` URLs with 400).
 */
export function getMediaViewUrl(url: string): string {
  return url;
}

/**
 * Returns a download URL. For Cloudinary `image`/`video` uploads, adds `fl_attachment:<name>`
 * so Cloudinary sends Content-Disposition: attachment. For `/raw/upload/` resources (PDFs, docs),
 * Cloudinary rejects URL transformations with 400, so the raw URL is returned unchanged.
 */
export function getMediaDownloadUrl(url: string, filename?: string): string {
  if (url.includes("/raw/upload/")) {
    return url;
  }
  if (url.includes("/upload/") && !url.includes("/fl_attachment")) {
    const safe = (filename || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
    return url.replace("/upload/", `/upload/fl_attachment:${safe}/`);
  }
  return url;
}

/**
 * Blob URLs are kept alive for the lifetime of the page.
 * Revoking them while an iframe or new tab is still loading caused
 * `net::ERR_FILE_NOT_FOUND` (especially for large PDFs / slow networks).
 * The browser reclaims them automatically on navigation/unload.
 */
const blobUrlCache = new Map<string, string>();
const inflightFetches = new Map<string, Promise<string>>();

export async function getCachedMediaBlobUrl(
  url: string,
  mimeType?: string
): Promise<string> {
  const cached = blobUrlCache.get(url);
  if (cached) return cached;

  const inflight = inflightFetches.get(url);
  if (inflight) return inflight;

  const promise = (async () => {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const blob = await response.blob();
    const typedBlob =
      mimeType && blob.type !== mimeType
        ? new Blob([blob], { type: mimeType })
        : blob;
    const objectUrl = URL.createObjectURL(typedBlob);
    blobUrlCache.set(url, objectUrl);
    return objectUrl;
  })();

  inflightFetches.set(url, promise);
  try {
    return await promise;
  } finally {
    inflightFetches.delete(url);
  }
}

/**
 * Opens a URL in a new tab in a way that works even when `window.open`
 * is missing or stubbed out (e.g. in-app WebViews / custom browsers).
 */
export function safeOpenInNewTab(url: string): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    if (typeof window.open === "function") {
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (opened) return true;
    }
    // Fallback for WebViews where window.open is unavailable or blocked.
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

/**
 * Downloads a media file with the resolved filename.
 * Uses a cached blob URL (never revoked early) so large files on slow
 * connections don't fail with `net::ERR_FILE_NOT_FOUND`.
 */
export async function downloadMediaFile(
  url: string,
  mimeType?: string,
  originalName?: string
): Promise<void> {
  const name = resolveFilename(url, mimeType, originalName);

  try {
    const blobUrl = await getCachedMediaBlobUrl(url);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = name;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    const a = document.createElement("a");
    a.href = getMediaDownloadUrl(url, name);
    a.download = name;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
