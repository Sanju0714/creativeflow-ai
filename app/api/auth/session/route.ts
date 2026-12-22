
import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  canAccessLiveMode,
} from "@/lib/auth";

import {
  getRequestSession,
  resolveExecutionMode,
} from "@/lib/api-auth";

// Retrieve the current authenticated session
export async function GET(request: NextRequest) {
  const session = getRequestSession(request);

  // Resolve mode using centralized authorization
  const mode = resolveExecutionMode(session);

  const headers = {
    "Cache-Control": "no-store",
    Vary: "Cookie",
  };

  // Guest session
  if (!session) {
    return NextResponse.json(
      {
        authenticated: false,

        username: null,

        user: null,

        role: "guest",

        liveAccess: false,

        mode,
      },
      {
        status: 200,
        headers,
      }
    );
  }

  // Account-level Live Mode permission
  const liveAccess = canAccessLiveMode(session);

  // Return safe authenticated user information
  return NextResponse.json(
    {
      authenticated: true,

      // Retained for frontend compatibility
      username: session.email,

      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
        liveAccess,
      },

      role: session.role,

      liveAccess,

      mode,
    },
    {
      status: 200,
      headers,
    }
  );
}
