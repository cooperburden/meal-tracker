"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/**
 * A row of square meal-photo thumbnails. Tapping one opens a full-screen
 * viewer (swipe or arrows to move between photos, tap X / Escape to close).
 */
export function PhotoThumbnails({
  photos,
  alt,
  className = "flex gap-2 overflow-x-auto",
}: {
  photos: string[];
  alt: string;
  className?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <>
      <div className={className}>
        {photos.map((url, i) => (
          <button
            key={url}
            type="button"
            aria-label={`View photo ${i + 1} of ${photos.length}`}
            onClick={(e) => {
              // Thumbnails can sit inside a link (e.g. a home meal row that
              // opens its edit page) — open the viewer instead.
              e.preventDefault();
              e.stopPropagation();
              setOpenIndex(i);
            }}
            className="shrink-0 overflow-hidden rounded-lg active:opacity-80"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={alt} className="h-24 w-24 object-cover" />
          </button>
        ))}
      </div>
      {openIndex !== null && (
        <PhotoViewer photos={photos} alt={alt} startIndex={openIndex} onClose={() => setOpenIndex(null)} />
      )}
    </>
  );
}

const SWIPE_THRESHOLD_PX = 50;

function PhotoViewer({
  photos,
  alt,
  startIndex,
  onClose,
}: {
  photos: string[];
  alt: string;
  startIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const touchStartX = useRef<number | null>(null);
  const count = photos.length;

  const prev = () => setIndex((i) => (i - 1 + count) % count);
  const next = () => setIndex((i) => (i + 1) % count);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
      else if (e.key === "ArrowRight") setIndex((i) => (i + 1) % count);
    }
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [count, onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95"
      onClick={(e) => {
        // React events bubble out of portals to the thumbnails' parents (a
        // home meal row is a link) — keep viewer clicks from reaching them.
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || count < 2) return;
        const dx = e.changedTouches[0].clientX - touchStartX.current;
        touchStartX.current = null;
        if (dx > SWIPE_THRESHOLD_PX) prev();
        else if (dx < -SWIPE_THRESHOLD_PX) next();
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photos[index]}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[100dvh] max-w-full select-none object-contain"
      />

      <button
        type="button"
        aria-label="Close photo"
        onClick={onClose}
        className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-black/60 p-2 text-white"
      >
        <X size={22} />
      </button>

      {count > 1 && (
        <>
          <p className="absolute left-1/2 top-[max(1rem,env(safe-area-inset-top))] -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm text-white">
            {index + 1} / {count}
          </p>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white"
          >
            <ChevronLeft size={24} />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white"
          >
            <ChevronRight size={24} />
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
