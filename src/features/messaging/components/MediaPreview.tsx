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
  const videoRef = useRef<HTMLVideoElement>(null);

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

  const handleDownload = useCallback(async () => {
    if (!url || isDownloading) return;
    try {
      setIsDownloading(true);
      await downloadMediaFile(url, mimeType, fileName);
    } finally {
      setIsDownloading(false);
    }
  }, [url, fileName, mimeType, isDownloading]);

  const handleOpenInNewTab = useCallback(() => {
    if (!url) return;
    window.open(getMediaViewUrl(url), "_blank", "noopener,noreferrer");
  }, [url]);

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
                onClick={handleOpenInNewTab}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all min-w-[96px]"
              >
                <ExternalLink size={15} />
                <span>Open</span>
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

            {/* PDF preview (direct URL; avoids raw transformation 400 failures) */}
            {isPdf && (
              <div className="w-full h-full flex flex-col gap-2 min-h-0">
                <div className="w-full flex-1 min-h-[55vh] rounded-xl overflow-hidden bg-white">
                  <iframe
                    src={getMediaViewUrl(url)}
                    title={displayName}
                    className="w-full h-full border-0"
                    loading="lazy"
                  />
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
