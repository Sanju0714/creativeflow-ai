import "server-only";

import { createHash } from "node:crypto";
import { getRedis } from "@/lib/redis";
import {
  archiveGeneratedImage,
  archiveUploadedImage,
} from "@/lib/image-storage";
import { isOwnedImageStorageId } from "@/lib/types";
import type { ChatResponse, MediaAsset } from "@/lib/types";

const MAX_MEDIA_PER_RESPONSE = 8;

// Cache an already archived trusted artifact for this owner. Repeated
// status requests can reuse its reference without downloading it again.
async function archiveLiveAsset(
  userId: string,
  asset: MediaAsset
): Promise<MediaAsset> {
  const key = [
    "creativeflow:media:v1:source",
    userId,
    createHash("sha256").update(asset.url).digest("hex"),
  ].join(":");

  const redis = getRedis();
  const existing = await redis.get<string>(key);
  if (
    isOwnedImageStorageId(existing, userId, "generated") &&
    await redis.get<string>(`creativeflow:media:v1:asset:${existing}`) === "stored"
  ) {
    return { ...asset, storageId: existing };
  }

  // Source URLs come ONLY from a server-verified fal response.
  // The storage helper enforces the allowed HTTPS artifact hosts.
  const storageId = await archiveGeneratedImage(userId, asset.url);

  // A cache failure does not invalidate an otherwise stored image.
  try {
    await redis.set(key, storageId);
  } catch {
    // Identical bytes are still deduplicated by the storage helper.
  }

  return { ...asset, storageId };
}

// Invoke AFTER authentication, Agent response-ownership validation,
// and registration of the trusted execution snapshot.
//
// Preserve original preview URLs for the currently open chat. Durable
// storage IDs are used by history and the protected media route.
export async function archiveChatResponse(
  userId: string,
  response: ChatResponse,
  imageFile?: File
): Promise<ChatResponse> {
  if (response.error) return response;

  const warnings: string[] = [];
  const updated: ChatResponse = { ...response };

  const uploadTask = async () => {
    if (!imageFile) return;
    try {
      updated.attachmentStorageId = await archiveUploadedImage(userId, imageFile);
    } catch {
      warnings.push(
        "The uploaded image was not saved permanently. Its current preview is still available."
      );
    }
  };

  const mediaTask = async () => {
    // Mock responses contain static sample images, not fal output.
    // Those will use a separate safe static-sample restoration path.
    if (
      response.mode !== "live" ||
      response.status !== "completed" ||
      response.executionError ||
      response.pendingInputs?.length ||
      response.retryInputRequestId ||
      !response.media?.length
    ) return;

    // The current application normally generates one image. Cap the
    // number of archived assets per execution as defense in depth.
    const assets = response.media;
    let missed = false;

    updated.media = await Promise.all(
      assets.map(async (asset, index) => {
        if (asset.type !== "image") return asset;

        if (index >= MAX_MEDIA_PER_RESPONSE) {
          missed = true;
          return asset;
        }

        try {
          return await archiveLiveAsset(userId, asset);
        } catch {
          missed = true;
          return asset;
        }
      })
    );

    if (missed) {
      warnings.push(
        "Some generated images could not be saved permanently. Download them while the current previews are available."
      );
    }
  };

  // Upload archival and generated-image archival can run independently.
  await Promise.all([uploadTask(), mediaTask()]);

  if (warnings.length > 0) {
    updated.storageWarning = [response.storageWarning, ...warnings]
      .filter(Boolean)
      .join(" ");
  }

  return updated;
}
