"use client";

import { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { Camera, X } from "lucide-react";

interface NewPhoto {
  key: string;
  file: File;
  preview: string;
}

export function MultiPhotoUpload({
  existingPhotos = [],
  onRemoveExisting,
  onNewFilesChange,
}: {
  existingPhotos?: string[];
  onRemoveExisting?: (url: string) => void;
  onNewFilesChange: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);
  const [compressing, setCompressing] = useState(false);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setCompressing(true);
    try {
      const compressed = await Promise.all(
        Array.from(fileList).map((file) =>
          imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, useWebWorker: true })
        )
      );
      const next = [
        ...newPhotos,
        ...compressed.map((file) => ({
          key: crypto.randomUUID(),
          file,
          preview: URL.createObjectURL(file),
        })),
      ];
      setNewPhotos(next);
      onNewFilesChange(next.map((p) => p.file));
    } finally {
      setCompressing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function removeNew(key: string) {
    const next = newPhotos.filter((p) => p.key !== key);
    setNewPhotos(next);
    onNewFilesChange(next.map((p) => p.file));
  }

  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Photos</p>
      <div className="flex flex-wrap gap-2">
        {existingPhotos.map((url) => (
          <div key={url} className="relative h-24 w-24 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Meal" className="h-24 w-24 rounded-xl object-cover" />
            {onRemoveExisting && (
              <button
                type="button"
                onClick={() => onRemoveExisting(url)}
                aria-label="Remove photo"
                className="absolute -right-2 -top-2 rounded-full bg-surface-raised p-1 text-foreground shadow"
              >
                <X size={14} />
              </button>
            )}
          </div>
        ))}

        {newPhotos.map((p) => (
          <div key={p.key} className="relative h-24 w-24 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt="New meal photo" className="h-24 w-24 rounded-xl object-cover" />
            <button
              type="button"
              onClick={() => removeNew(p.key)}
              aria-label="Remove photo"
              className="absolute -right-2 -top-2 rounded-full bg-surface-raised p-1 text-foreground shadow"
            >
              <X size={14} />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={compressing}
          className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-muted disabled:opacity-60"
        >
          <Camera size={20} />
          <span className="text-xs">{compressing ? "Adding…" : "Add"}</span>
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
    </div>
  );
}
