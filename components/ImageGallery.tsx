
"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import type { AgentMode } from "@/lib/types";

export interface GalleryImage {
  id: string;
  url: string;
  conversationId: string;
  conversationTitle: string;
  timestamp: string;
  model?: string;
  mode?: AgentMode;
}

interface ImageGalleryProps {
  images: GalleryImage[];
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRemoveImages: (ids: string[]) => void;
  loading: boolean;
  unavailable: boolean;
  saving: boolean;
  error: string;
}

function formatDate(timestamp: string) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Current session";
  }

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function GalleryImageCard({
  image,
  onSelectConversation,
  onRemove,
  saving,
}: {
  image: GalleryImage;
  onSelectConversation: (id: string) => void;
  onRemove: (id: string) => void;
  saving: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  async function handleDownload() {
    setIsDownloading(true);
    setDownloadError("");

    let objectUrl: string | undefined;

    try {
      const response = await fetch(image.url);

      if (!response.ok) {
        throw new Error("Unable to download image");
      }

      const blob = await response.blob();

      if (!blob.type.startsWith("image/")) {
        throw new Error("Invalid image format");
      }

      const extensions: Record<string, string> = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/svg+xml": "svg",
        "image/avif": "avif",
      };

      const extension =
        extensions[blob.type] || "img";

      objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = objectUrl;
      link.download =
        `creativeflow-${image.id.replace(/[^a-zA-Z0-9_-]/g, "-")}.${extension}`;

      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setDownloadError(
        "Download unavailable. Open the image to save it manually."
      );
    } finally {
      if (objectUrl) {
        const urlToRevoke = objectUrl;

        window.setTimeout(() => {
          URL.revokeObjectURL(urlToRevoke);
        }, 1000);
      }

      setIsDownloading(false);
    }
  }

  return (
    <article className="group overflow-hidden rounded-2xl border border-border bg-surface transition-colors duration-200 hover:border-accent/40">

      {/* Image preview */}
      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-surface-hover">

        {imageFailed ? (
          <div className="flex flex-col items-center gap-3 p-5 text-center">

            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-muted"
              aria-hidden="true"
            >
              <rect
                x="3"
                y="3"
                width="18"
                height="18"
                rx="2"
              />
              <path d="m3 16 5-5 4 4" />
              <path d="m15 9 6 6" />
              <path d="m3 3 18 18" />
            </svg>

            <p className="text-sm font-medium text-foreground">
              Image unavailable
            </p>

            <p className="text-xs text-muted">
              The image link may have expired.
            </p>
          </div>
        ) : (
          <img
            src={image.url}
            alt={`Generated image from ${image.conversationTitle}`}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
          />
        )}

        {/* Mock mode indicator */}
        {image.mode === "mock" && (
          <span className="absolute left-3 top-3 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
            Mock Preview
          </span>
        )}
      </div>

      {/* Image information */}
      <div className="p-4">

        <h3
          title={image.conversationTitle}
          className="truncate text-sm font-semibold text-foreground"
        >
          {image.conversationTitle}
        </h3>

        <p className="mt-1 text-xs text-muted">
          {formatDate(image.timestamp)}
        </p>

        {image.model && (
          <p
            title={image.model}
            className="mt-2 truncate text-[11px] text-accent-light"
          >
            {image.model}
          </p>
        )}

        {/* Image actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">

          {/* Open image */}
          <a
            href={image.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open image"
            aria-label="Open image in a new tab"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted transition-colors hover:border-accent/40 hover:bg-surface-hover hover:text-accent-light"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 3h6v6" />
              <path d="M10 14 21 3" />
              <path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />
            </svg>
          </a>

          {/* Download image */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading || imageFailed}
            title="Download image"
            aria-label="Download image"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted transition-colors hover:border-accent/40 hover:bg-surface-hover hover:text-accent-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isDownloading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
              </svg>
            )}
          </button>

          {/* Return to conversation */}
          <button
            type="button"
            onClick={() =>
              onSelectConversation(image.conversationId)
            }
            title="View conversation"
            aria-label="View associated conversation"
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-accent/10 px-3 text-xs font-medium text-accent-light transition-colors hover:bg-accent/20"
          >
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
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
            </svg>

            View chat
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => onRemove(image.id)}
            title="Remove from gallery"
            aria-label="Remove image from gallery"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-red-600 transition-colors hover:border-red-400 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" />
            </svg>
          </button>

        </div>

        {downloadError && (
          <p
            role="alert"
            className="mt-3 text-xs leading-relaxed text-amber-700 dark:text-amber-400"
          >
            {downloadError}
          </p>
        )}

      </div>
    </article>
  );
}

export default function ImageGallery({
  images,
  onNewChat,
  onSelectConversation,
  onRemoveImages,
  loading,
  unavailable,
  saving,
  error,
}: ImageGalleryProps) {

  function removeOne(id: string) {
    if (window.confirm("Remove this image from the gallery? It will remain in its original chat.")) {
      onRemoveImages([id]);
    }
  }

  function clearGallery() {
    if (window.confirm("Clear all images from the gallery? Your original chats and images will be kept.")) {
      onRemoveImages(images.map(image => image.id));
    }
  }

  const sortedImages = [...images].sort(
    (a, b) =>
      new Date(b.timestamp).getTime() -
      new Date(a.timestamp).getTime()
  );

  return (
    <section
      aria-label="Generated image gallery"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background text-foreground"
    >
      <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:px-10">

        {/* Gallery heading */}
        <div className="flex flex-wrap items-start justify-between gap-4">

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-accent-light">
              Creative Library
            </p>

            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Images
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
              Explore your generated and edited images,
              revisit conversations and download your
              creative work.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-xs font-medium text-accent-light">
              {images.length}{" "}
              {images.length === 1 ? "image" : "images"}
            </span>
            <button
              type="button"
              onClick={clearGallery}
              disabled={!images.length || saving || loading || unavailable}
              className="rounded-lg border border-red-300 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "Updating…" : "Clear Gallery"}
            </button>
          </div>

        </div>

        <div className="my-7 border-t border-border" />

        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            {error}
          </p>
        )}

        {/* Empty gallery */}
        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-muted">Loading images…</p>
        ) : unavailable ? (
          <p className="py-12 text-center text-sm text-muted">Your gallery is temporarily unavailable.</p>
        ) : sortedImages.length === 0 ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center px-4 text-center">

            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl border border-accent/20 bg-accent/10 text-accent-light">

              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="36"
                height="36"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect
                  x="6"
                  y="6"
                  width="15"
                  height="15"
                  rx="2"
                />
                <circle cx="11" cy="11" r="1.5" />
                <path d="m21 16-4-4-7 9" />
                <path d="M17 3H5a2 2 0 0 0-2 2v12" />
              </svg>

            </div>

            <h2 className="text-2xl font-semibold tracking-tight">
              No images in your gallery
            </h2>

            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              New images you generate or edit will appear here automatically.
            </p>

            <button
              type="button"
              onClick={onNewChat}
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              <span
                className="text-lg leading-none"
                aria-hidden="true"
              >
                +
              </span>

              Create your first image
            </button>

          </div>
        ) : (

          /* Responsive image gallery */
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">

            {sortedImages.map((image) => (
              <GalleryImageCard
                key={image.id}
                image={image}
                onSelectConversation={
                  onSelectConversation
                }
                onRemove={removeOne}
                saving={saving}
              />
            ))}

          </div>
        )}

        {/* Session storage information */}
        <div className="mt-10 flex items-start gap-2.5 rounded-xl border border-border bg-surface p-4">

          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mt-0.5 shrink-0 text-accent-light"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 11v5" />
            <path d="M12 8h.01" />
          </svg>


          <p className="text-xs leading-relaxed text-muted">
            Removing images or clearing the gallery does not delete them
            from their original chats. Gallery changes are saved automatically for signed-in users.
          </p>

        </div>

      </div>
    </section>
  );
}
