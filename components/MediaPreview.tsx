
"use client";

import { useState } from "react";
import type { MediaAsset } from "@/lib/types";

interface MediaPreviewProps {
  media: MediaAsset[];
}

interface ImageCardProps {
  asset: MediaAsset;
  index: number;
}

// Individual image preview card
function ImageCard({
  asset,
  index,
}: ImageCardProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const [isDownloading, setIsDownloading] =
    useState(false);

  const [downloadError, setDownloadError] =
    useState("");

  // Download the generated image
  async function handleDownload() {
    if (isDownloading) return;

    setIsDownloading(true);
    setDownloadError("");

    try {
      const response = await fetch(asset.url);

      if (!response.ok) {
        throw new Error("Unable to download image.");
      }

      const blob = await response.blob();

      if (!blob.type.startsWith("image/")) {
        throw new Error("Invalid image format.");
      }

      const extensions: Record<string, string> = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
        "image/svg+xml": "svg",
        "image/gif": "gif",
        "image/avif": "avif",
      };

      const extension =
        extensions[blob.type] ?? "img";

      const downloadUrl =
        URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = downloadUrl;

      link.download =
        `CreativeFlow-${Date.now()}-${index + 1}.${extension}`;

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);
    } catch {
      setDownloadError(
        "Direct download unavailable. Open the image and save it manually."
      );
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border-light bg-surface shadow-sm shadow-black/5 dark:shadow-black/10">

      {/* Image preview area */}
      <div className="relative flex min-h-32 items-center justify-center bg-surface-hover">

        {/* Loading state */}
        {isLoading && !hasError && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3"
          >
            <span
              aria-hidden="true"
              className="h-7 w-7 animate-spin rounded-full border-2 border-accent/30 border-t-accent-light"
            />

            <p className="text-xs text-muted">
              Loading image...
            </p>
          </div>
        )}

        {/* Error state */}
        {hasError ? (
          <div
            role="alert"
            className="flex min-h-48 flex-col items-center justify-center gap-3 p-6 text-center"
          >

            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">

              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="3"
                  width="18"
                  height="18"
                  rx="2"
                />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <path d="m21 15-5-5L5 21" />
                <path d="m3 3 18 18" />
              </svg>

            </div>

            <p className="text-sm font-medium text-foreground">
              Image preview unavailable
            </p>

            <p className="max-w-xs text-xs leading-relaxed text-muted">
              The image URL may have expired or
              could not be loaded.
            </p>

          </div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={asset.url}
            alt={`Creative image ${index + 1}`}
            loading="eager"
            decoding="async"
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setHasError(true);
            }}
            className={`max-h-[500px] w-full object-contain transition-opacity duration-300 ${
              isLoading
                ? "opacity-0"
                : "opacity-100"
            }`}
          />
        )}

      </div>

      {/* Image information */}
      <div className="border-t border-border p-4">

        <div className="flex flex-wrap items-center justify-between gap-3">

          {/* Image title and model */}
          <div className="min-w-0">

            <div className="flex items-center gap-2">

              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent-light">

                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect
                    x="3"
                    y="3"
                    width="18"
                    height="18"
                    rx="2"
                  />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="m21 15-5-5L5 21" />
                </svg>

              </div>

              <p className="text-sm font-semibold text-foreground">
                Creative Image
              </p>

            </div>

            {asset.model && (
              <p className="mt-2 break-all text-xs text-muted">
                Model: {asset.model}
              </p>
            )}

            <p className="mt-1 text-[11px] text-muted">
              CreativeFlow AI
            </p>

          </div>

          {/* Image actions */}
          <div className="flex flex-wrap items-center gap-2">

            {/* Open image */}
            <a
              href={asset.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg border border-border-light bg-background px-3 py-2 text-xs font-medium text-accent-light transition-colors hover:border-accent/40 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent-light"
            >

              Open Image

              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17 17 7" />
                <path d="M7 7h10v10" />
              </svg>

            </a>

            {/* Download image */}
            <button
              type="button"
              onClick={handleDownload}
              disabled={
                isDownloading ||
                isLoading ||
                hasError
              }
              aria-busy={isDownloading}
              className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50"
            >

              {isDownloading ? (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent-foreground/30 border-t-accent-foreground"
                />
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3v12" />
                  <path d="m7 10 5 5 5-5" />
                  <path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
                </svg>
              )}

              {isDownloading
                ? "Downloading..."
                : "Download"}

            </button>

          </div>

        </div>

        {/* Download error message */}
        {downloadError && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
          >
            {downloadError}
          </p>
        )}

      </div>

    </div>
  );
}

// Main media preview component
export default function MediaPreview({
  media,
}: MediaPreviewProps) {
  if (!media || media.length === 0) {
    return null;
  }

  // Version 1 supports image previews only
  const images = media.filter(
    (asset) => asset.type === "image"
  );

  if (images.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 grid gap-4">

      {images.map((asset, index) => (
        <ImageCard
          key={`${asset.url}-${index}`}
          asset={asset}
          index={index}
        />
      ))}

    </div>
  );
}
