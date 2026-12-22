
import {
  connection,
  NextRequest,
  NextResponse,
} from "next/server";

import {
  getRequestSession,
  resolveExecutionMode,
} from "@/lib/api-auth";

import {
  canAccessLiveMode,
} from "@/lib/auth";

// Return account-specific application configuration
export async function GET(request: NextRequest) {
  // Configuration depends on the incoming request.
  // Prevent account-specific configuration from being prerendered.
  await connection();

  try {
    // Retrieve the verified session
    const session = getRequestSession(request);

    // Resolve authorized execution mode
    const mode = resolveExecutionMode(session);

    // Determine account role
    const role = session?.role ?? "guest";

    // Determine account-level Live Mode permission
    const liveAccess = session
      ? canAccessLiveMode(session)
      : false;

    return NextResponse.json(
      {
        mode,

        authenticated: Boolean(session),

        role,

        liveAccess,

        features: {
          imageGeneration: true,
          imageEditing: true,
          imageUpload: true,
          modelSelection: true,
          creativeBriefBuilder: true,
          imageGallery: true,

          videoGeneration: false,
          audioGeneration: false,
          threeDGeneration: false,

          persistentHistory: false,
          persistentGallery: false,
        },
      },
      {
        status: 200,

        headers: {
          "Cache-Control": "no-store",
          Vary: "Cookie",
        },
      }
    );
  } catch (error) {
    console.error(
      "Configuration API error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          "Unable to retrieve application configuration.",
      },
      {
        status: 500,

        headers: {
          "Cache-Control": "no-store",
          Vary: "Cookie",
        },
      }
    );
  }
}
