import "server-only";

import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";
import { getRedis } from "@/lib/redis";

import {
  MAX_IMAGE_SIZE,
  MAX_STORED_IMAGE_SIZE,
  isOwnedImageStorageId,
} from "@/lib/types";

import type {
  StoredImageKind,
  SupportedImageMimeType,
} from "@/lib/types";

// Conservative application limits under the 1 GB Hobby storage allowance.
// Reservations are permanent until an explicit storage-cleanup procedure.
const MAX_ACCOUNT_IMAGE_BYTES = 50 * 1024 * 1024;
const MAX_GLOBAL_IMAGE_BYTES = 500 * 1024 * 1024;

const mimeExtensions: Record<SupportedImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function detectImageMimeType(bytes: Uint8Array): SupportedImageMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff &&
      bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";

  if (bytes.length >= 8 &&
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
        .every((byte, index) => bytes[index] === byte)) return "image/png";

  if (bytes.length >= 12 &&
      [0x52, 0x49, 0x46, 0x46].every((byte, index) => bytes[index] === byte) &&
      [0x57, 0x45, 0x42, 0x50].every((byte, index) => bytes[index + 8] === byte)) {
    return "image/webp";
  }

  return null;
}

function validAccountId(userId: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(userId);
}

function blobPath(userId: string, storageId: string): string {
  if (!validAccountId(userId) || !isOwnedImageStorageId(storageId, userId)) {
    throw new Error("Invalid image storage reference.");
  }
  const [, kind, filename] = storageId.split("~");
  return `creativeflow/v1/${userId}/${kind}/${filename}`;
}

function reservationKey(storageId: string): string {
  return `creativeflow:media:v1:asset:${storageId}`;
}

// Atomically reserve bytes for a previously unseen account + image digest.
// A failed write keeps its reservation so uncertain failures cannot bypass
// quotas. Retrying that same image reuses the reservation.
const RESERVE_SCRIPT = `
local previous = redis.call("GET", KEYS[1])
if previous == "stored" then return 2 end
if previous == "reserved" then return 1 end
if previous then return 0 end

local size = tonumber(ARGV[1])
local account = tonumber(redis.call("GET", KEYS[2]) or "0")
local total = tonumber(redis.call("GET", KEYS[3]) or "0")
if account + size > tonumber(ARGV[2]) or total + size > tonumber(ARGV[3]) then
  return 0
end

redis.call("SET", KEYS[1], "reserved")
redis.call("INCRBY", KEYS[2], size)
redis.call("INCRBY", KEYS[3], size)
return 1
`;

// Only call from a trusted server handler after authenticating the account.
// Image IDs are content-addressed and scoped to owner and image kind.
export async function storePrivateImage(
  userId: string,
  kind: StoredImageKind,
  bytes: Uint8Array,
  expectedMimeType?: string
): Promise<string> {
  if (!validAccountId(userId) || (kind !== "upload" && kind !== "generated")) {
    throw new Error("Invalid image storage identity.");
  }

  const maxBytes = kind === "upload" ? MAX_IMAGE_SIZE : MAX_STORED_IMAGE_SIZE;
  if (!bytes.length || bytes.length > maxBytes) {
    throw new Error("Image exceeds the storage size limit.");
  }

  const mimeType = detectImageMimeType(bytes);
  if (!mimeType || (expectedMimeType && mimeType !== expectedMimeType)) {
    throw new Error("Image storage supports valid JPEG, PNG and WebP files.");
  }

  const digest = createHash("sha256").update(bytes).digest("hex");
  const storageId = `${userId}~${kind}~${digest}.${mimeExtensions[mimeType]}`;
  const redis = getRedis();
  const key = reservationKey(storageId);

  const reservation = await redis.eval<string[], number>(
    RESERVE_SCRIPT,
    [
      key,
      `creativeflow:media:v1:account:${userId}:bytes`,
      "creativeflow:media:v1:global:bytes",
    ],
    [String(bytes.length), String(MAX_ACCOUNT_IMAGE_BYTES), String(MAX_GLOBAL_IMAGE_BYTES)]
  );

  if (reservation === 2) return storageId;
  if (reservation !== 1) throw new Error("Image storage quota reached.");

  // The deterministic pathname represents the exact same bytes on a retry.
  // Concurrent identical uploads may overwrite only identical content.
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  await put(blobPath(userId, storageId), blob, {
    access: "private",
    contentType: mimeType,
    addRandomSuffix: false,
    allowOverwrite: true,
    abortSignal: AbortSignal.timeout(20000),
  });

  await redis.set(key, "stored");
  return storageId;
}

// Called only after chat upload validation. Fal's temporary upload remains
// independent; this private archival URL must not be sent to the model.
export async function archiveUploadedImage(userId: string, file: File): Promise<string> {
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
    throw new Error("Invalid upload size.");
  }
  return storePrivateImage(
    userId, "upload", new Uint8Array(await file.arrayBuffer()), file.type
  );
}

// Trusted fal artifact URLs only. No browser-supplied URL, redirect,
// alternate port or non-HTTPS request is permitted.
function trustedFalArtifact(url: string): URL {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== "https:" ||
    parsed.username || parsed.password || parsed.port ||
    !(host === "fal.media" || host.endsWith(".fal.media"))
  ) {
    throw new Error("Unsupported image artifact host.");
  }
  return parsed;
}

// Read a streamed response with a hard limit even if Content-Length is
// missing or incorrect.
async function readBoundedImage(response: Response): Promise<Uint8Array> {
  const length = response.headers.get("content-length");
  if (length && Number(length) > MAX_STORED_IMAGE_SIZE) {
    await response.body?.cancel();
    throw new Error("Generated image exceeds storage limit.");
  }
  if (!response.body) throw new Error("Image response is empty.");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_STORED_IMAGE_SIZE) {
        await reader.cancel();
        throw new Error("Generated image exceeds storage limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

// The source must come from the authorized fal Agent response, never
// from a prompt, client-provided history or an arbitrary remote URL.
export async function archiveGeneratedImage(userId: string, sourceUrl: string): Promise<string> {
  const source = trustedFalArtifact(sourceUrl);

  const response = await fetch(source, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Unable to retrieve the generated image.");
  }

  const bytes = await readBoundedImage(response);
  return storePrivateImage(userId, "generated", bytes);
}

// Never pass an arbitrary client URL or pathname to the Blob SDK.
// Access is scoped to the verified account and archived asset record.
export async function readStoredImage(userId: string, storageId: string) {
  if (!isOwnedImageStorageId(storageId, userId)) return null;

  const state = await getRedis().get<string>(reservationKey(storageId));
  if (state !== "stored") return null;

  const result = await get(blobPath(userId, storageId), {
    access: "private",
    abortSignal: AbortSignal.timeout(15000),
  });

  if (!result || result.statusCode !== 200 || !result.stream) return null;

  const expectedType = storageId.endsWith(".jpg") ? "image/jpeg" :
    storageId.endsWith(".png") ? "image/png" : "image/webp";

  if (result.blob.contentType !== expectedType) {
    await result.stream.cancel();
    return null;
  }

  return { stream: result.stream, contentType: expectedType };
}
