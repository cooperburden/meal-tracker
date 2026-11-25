"use client";

import { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { Camera, X } from "lucide-react";

export function PhotoUpload({
  onChange,
}: {
  onChange: (photo: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1600,
        useWebWorker: true,
      });
      onChange(compressed);
      setPreview(URL.createObjectURL(compressed));
    } finally {
      setCompressing(false);
    }
  }

  function clear() {
    onChange(null);
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Meal photo (optional)</p>
      {preview ? (
        <div className="relative w-32">
          {/* Local blob preview of a user-selected photo — not remote/user content, safe as a plain img. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Meal preview" className="h-32 w-32 rounded-xl object-cover" />
          <button
            type="button"
            onClick={clear}
            aria-label="Remove photo"
            className="absolute -right-2 -top-2 rounded-full bg-surface-raised p-1 text-foreground shadow"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={compressing}
          className="flex h-32 w-32 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-muted disabled:opacity-60"
        >
          <Camera size={22} />
          <span className="text-xs">{compressing ? "Compressing…" : "Add photo"}</span>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
    </div>
  );
}
