// src/features/messaging/components/MediaPreview.tsx
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, ExternalLink, Loader2, X } from "lucide-react";
import { FC, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  downloadMediaFile,
  getMediaViewUrl,
  isPdfMedia,
  resolveFilename,
} from "../utils/mediaUrl";

interface MediaPreviewProps {
  url: string | null;
  isOpen: boolean;
  onClose: () => void;
  mimeType?: string;
  fileName?: string;
}

export const MediaPreview: FC<MediaPreviewProps> = ({
  url,
  isOpen,
  onClose,
  mimeType = "",
  fileName = "sacred-media",
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pdfObjectUrlRef = useRef<string | null>(null);

  const isImage = mimeType.startsWith("image/");
  const isVideo = mimeType.startsWith("video/");
  const isAudio = mimeType.startsWith("audio/");
  const isPdf = isPdfMedia(url, mimeType);
  const displayName = url ? resolveFilename(url, mimeType, fileName) : fileName;

  // Pause video when closing
  useEffect(() => {
    if (!isOpen && videoRef.current) videoRef.current.pause();
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [isOpen, onClose]);

  // For PDFs, fetch as a blob and render via object URL.
  // This prevents Cloudinary/raw responses from triggering a download prompt
  // or showing a blank iframe when Content-Disposition is attachment.
  useEffect(() => {
    if (!isOpen || !url || !isPdf) {
      setPdfLoading(false);
      setPdfError(null);
      setPdfBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      pdfObjectUrlRef.current = null;
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setPdfLoading(true);
    setPdfError(null);
    setPdfBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    pdfObjectUrlRef.current = null;

    (async () => {
      try {
        const res = await fetch(getMediaViewUrl(url), {
          signal: controller.signal,
          mode: "cors",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
        const objectUrl = URL.createObjectURL(pdfBlob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        pdfObjectUrlRef.current = objectUrl;
        setPdfBlobUrl(objectUrl);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setPdfError("PDF preview could not be loaded.");
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (pdfObjectUrlRef.current) {
        URL.revokeObjectURL(pdfObjectUrlRef.current);
        pdfObjectUrlRef.current = null;
      }
    };
  }, [isOpen, url, isPdf]);

  const handleDownload = useCallback(async () => {
    if (!url || isDownloading) return;
    try {
      setIsDownloading(true);
      await downloadMediaFile(url, mimeType, fileName);
    } finally {
      setIsDownloading(false);
    }
  }, [url, fileName, mimeType, isDownloading]);

  const handleOpenInNewTab = useCallback(async () => {
    if (!url || isOpening) return;
    // For PDFs, open a blob URL so the browser renders it instead of downloading
    // the raw Cloudinary URL (which may send Content-Disposition: attachment).
    if (isPdf) {
      if (pdfBlobUrl) {
        window.open(pdfBlobUrl, "_blank", "noopener,noreferrer");
        return;
      }
      const win = window.open("about:blank", "_blank");
      try {
        setIsOpening(true);
        const res = await fetch(getMediaViewUrl(url), { mode: "cors" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
        const objectUrl = URL.createObjectURL(pdfBlob);
        if (win) {
          win.location.href = objectUrl;
        } else {
          window.open(objectUrl, "_blank", "noopener,noreferrer");
        }
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      } catch {
        if (win) win.close();
        window.open(getMediaViewUrl(url), "_blank", "noopener,noreferrer");
      } finally {
        setIsOpening(false);
      }
      return;
    }
    window.open(getMediaViewUrl(url), "_blank", "noopener,noreferrer");
  }, [url, isPdf, pdfBlobUrl, isOpening]);

  if (!url || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${displayName}`}
          className="fixed inset-0 z-[200] flex flex-col bg-black/95 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
        >
          {/* backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
            onClick={onClose}
          />

          {/* top bar */}
          <div className="relative z-[210] shrink-0 border-b border-white/10 bg-black/85 backdrop-blur-sm">
            <div className="px-3 sm:px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-white text-xs sm:text-sm font-bold truncate">
                  {displayName}
                </p>
                <p className="text-white/50 text-[10px] truncate">ፋይል ቅድመ እይታ</p>
              </div>
              <button
                type="button"
                aria-label="Close preview"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-500 active:scale-95 text-white text-xs font-bold shrink-0 shadow-md transition-all"
                title="Close"
              >
                <X size={16} />
                <span>Close</span>
              </button>
            </div>
            <div className="px-3 sm:px-4 pb-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-label="Open in new tab"
                onClick={() => void handleOpenInNewTab()}
                disabled={isOpening}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all min-w-[96px] disabled:opacity-50"
              >
                {isOpening ? <Loader2 size={15} className="animate-spin" /> : <ExternalLink size={15} />}
                <span>{isOpening ? "Opening…" : "Open"}</span>
              </button>
              <button
                type="button"
                aria-label="Download file"
                onClick={() => void handleDownload()}
                disabled={isDownloading}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold transition-all disabled:opacity-50 min-w-[110px]"
              >
                {isDownloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                <span>{isDownloading ? "Downloading…" : "Download"}</span>
              </button>
            </div>
          </div>

          {/* content */}
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="relative z-[205] flex-1 flex items-center justify-center
              w-full min-h-0 p-4"
            onClick={(e) => e.stopPropagation()}>

            {isImage && (
              <img
                src={url}
                alt={displayName}
                draggable={false}
                className="max-w-full max-h-full object-contain rounded-xl
                  shadow-2xl select-none"
              />
            )}

            {isVideo && (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video
                ref={videoRef}
                src={url}
                controls
                autoPlay
                className="max-w-full max-h-full rounded-xl shadow-2xl outline-none
                  preview-video"
              />
            )}

            {isAudio && (
              <div className="flex flex-col items-center gap-5 p-8 bg-white/5
                rounded-3xl border border-white/10 w-full max-w-sm">
                <div className="w-16 h-16 rounded-full bg-amber-500/20 flex
                  items-center justify-center text-4xl">
                  🎵
                </div>
                <p className="text-white font-semibold text-sm text-center
                  truncate w-full">
                  {displayName}
                </p>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <audio src={url} controls autoPlay className="w-full" />
              </div>
            )}

            {/* PDF preview (blob URL prevents download prompt / blank iframe on raw Cloudinary URLs) */}
            {isPdf && (
              <div className="w-full h-full flex flex-col gap-2 min-h-0">
                <div className="w-full flex-1 min-h-[55vh] rounded-xl overflow-hidden bg-white relative">
                  {pdfLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white text-slate-500">
                      <Loader2 size={28} className="animate-spin text-amber-500" />
                      <p className="text-sm font-medium">PDF በመጫን ላይ…</p>
                    </div>
                  )}
                  {!pdfLoading && pdfError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white text-slate-600 p-6 text-center">
                      <span className="text-4xl">📄</span>
                      <p className="text-sm font-semibold">ቅድመ እይታ መክፈት አልተቻለም</p>
                      <p className="text-xs text-slate-500">{pdfError}</p>
                      <p className="text-xs text-slate-500">Open ወይም Download ይጠቀሙ።</p>
                    </div>
                  )}
                  {!pdfLoading && !pdfError && pdfBlobUrl && (
                    <iframe
                      src={pdfBlobUrl}
                      title={displayName}
                      className="w-full h-full border-0"
                    />
                  )}
                </div>
                <p className="text-white/50 text-[10px] text-center">
                  ቅድመ እይታ ካልታየ በዚህ መሣሪያ ላይ Open ወይም Download ይጠቀሙ።
                </p>
              </div>
            )}

            {/* unsupported types */}
            {!isImage && !isVideo && !isAudio && !isPdf && (
              <div className="flex flex-col items-center gap-4 p-8 sm:p-10 bg-white/5
                rounded-3xl border border-white/10 text-center max-w-xs w-full">
                <span className="text-5xl">📄</span>
                <p className="text-white font-semibold text-sm break-all">{displayName}</p>
                <p className="text-white/50 text-xs">
                  This file type cannot be previewed inline.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  <button
                    type="button"
                    onClick={handleOpenInNewTab}
                    className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white
                      rounded-2xl font-bold text-xs transition-all inline-flex items-center gap-1.5">
                    <ExternalLink size={14} />
                    <span>Open</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    disabled={isDownloading}
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white
                      rounded-2xl font-bold text-xs transition-all disabled:opacity-50 inline-flex items-center gap-1.5">
                    {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    <span>{isDownloading ? "Downloading…" : "Download"}</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
