import { NextRequest, NextResponse } from "next/server";

import { authenticateRequest } from "@/lib/api-auth";
import { readStoredImage } from "@/lib/image-storage";
import { isOwnedImageStorageId } from "@/lib/types";

const NO_STORE = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};

function notFound() {
  return NextResponse.json(
    { error: "Image not found." },
    { status: 404, headers: NO_STORE }
  );
}

// Images are streamed from private Blob storage only after authenticating
// the request and verifying that the stored reference belongs to the account.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ storageId: string }> }
) {
  try {
    const auth = authenticateRequest(request);
    if (!auth.authenticated) return auth.response;

    const { storageId } = await params;
    const userId = auth.session.userId;

    if (!isOwnedImageStorageId(storageId, userId)) return notFound();

    const image = await readStoredImage(userId, storageId);
    if (!image) return notFound();

    return new NextResponse(image.stream, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": image.contentType,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load stored image." },
      { status: 502, headers: NO_STORE }
    );
  }
}
