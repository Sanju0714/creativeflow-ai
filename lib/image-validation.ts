
import {
  MAX_IMAGE_SIZE,
  SUPPORTED_IMAGE_TYPES,
  type SupportedImageMimeType,
} from "./types";

// Image validation result
export type ImageValidationResult =
  | {
      valid: true;
      mimeType: SupportedImageMimeType;
    }
  | {
      valid: false;
      error: string;
    };

// Check whether a MIME type is supported
export function isSupportedImageType(
  mimeType: string
): mimeType is SupportedImageMimeType {
  return SUPPORTED_IMAGE_TYPES.some(
    (type) => type === mimeType
  );
}

// Basic validation for frontend and backend
export function validateImageFile(
  file: File
): ImageValidationResult {
  if (file.size === 0) {
    return {
      valid: false,
      error: "The selected image is empty.",
    };
  }

  if (file.size > MAX_IMAGE_SIZE) {
    return {
      valid: false,
      error: "Image size must not exceed 3 MB.",
    };
  }

  if (!isSupportedImageType(file.type)) {
    return {
      valid: false,
      error: "Only JPG, PNG and WebP images are supported.",
    };
  }

  return {
    valid: true,
    mimeType: file.type,
  };
}

// Detect image format using file signature
export function detectImageMimeType(
  bytes: Uint8Array
): SupportedImageMimeType | null {
  // JPEG signature
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG signature
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP signature: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

// Validate image metadata and actual file signature
export async function validateImageContent(
  file: File
): Promise<ImageValidationResult> {
  const basicValidation = validateImageFile(file);

  if (!basicValidation.valid) {
    return basicValidation;
  }

  try {
    const header = new Uint8Array(
      await file.slice(0, 16).arrayBuffer()
    );

    const detectedType = detectImageMimeType(header);

    if (!detectedType) {
      return {
        valid: false,
        error: "The uploaded file is not a supported image.",
      };
    }

    if (detectedType !== basicValidation.mimeType) {
      return {
        valid: false,
        error: "The image content does not match its file type.",
      };
    }

    return {
      valid: true,
      mimeType: detectedType,
    };
  } catch {
    return {
      valid: false,
      error: "Unable to read the selected image.",
    };
  }
}

// Format image size for display in the UI
export function formatImageSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
