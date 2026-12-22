
import "server-only";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  verifySession,
  canAccessLiveMode,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

import type { AgentMode } from "@/lib/types";

// Extract the verified session type
export type VerifiedSession = NonNullable<
  ReturnType<typeof verifySession>
>;

// Standard security headers
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

// Authentication result
export type AuthenticationResult =
  | {
      authenticated: true;
      session: VerifiedSession;
      mode: AgentMode;
    }
  | {
      authenticated: false;
      response: NextResponse;
    };

// Resolve execution mode on the server
export function resolveExecutionMode(
  session: VerifiedSession | null
): AgentMode {
  // Guests always use Mock Mode
  if (!session) {
    return "mock";
  }

  // Server configuration must enable Live Mode
  if (process.env.AGENT_MODE !== "live") {
    return "mock";
  }

  // Only authorized reviewer accounts
  // may access Live Mode
  if (!canAccessLiveMode(session)) {
    return "mock";
  }

  return "live";
}

// Validate request origin
export function isAllowedRequestOrigin(
  request: NextRequest
): boolean {
  const origin = request.headers.get("origin");

  // Require a matching origin for requests
  // that may change application state
  if (
    request.method !== "GET" &&
    request.method !== "HEAD"
  ) {
    return origin === request.nextUrl.origin;
  }

  // Read-only requests may omit the origin
  return (
    !origin ||
    origin === request.nextUrl.origin
  );
}

// Retrieve a verified session
export function getRequestSession(
  request: NextRequest
): VerifiedSession | null {
  const token = request.cookies.get(
    SESSION_COOKIE_NAME
  )?.value;

  return verifySession(token) ?? null;
}

// Authenticate a protected API request
export function authenticateRequest(
  request: NextRequest
): AuthenticationResult {
  // Retrieve and verify the session
  const session = getRequestSession(request);

  // Reject invalid or missing sessions
  if (!session) {
    return {
      authenticated: false,

      response: NextResponse.json(
        {
          error:
            "Authentication required. Please log in.",
        },
        {
          status: 401,
          headers: NO_STORE_HEADERS,
        }
      ),
    };
  }

  // Reject cross-origin requests
  if (!isAllowedRequestOrigin(request)) {
    return {
      authenticated: false,

      response: NextResponse.json(
        {
          error:
            "Request origin is not allowed.",
        },
        {
          status: 403,
          headers: NO_STORE_HEADERS,
        }
      ),
    };
  }

  // Resolve the authorized execution mode
  const mode = resolveExecutionMode(session);

  // Return verified identity and execution mode
  return {
    authenticated: true,
    session,
    mode,
  };
}

// Require explicit Live Mode authorization
export function requireLiveAuthorization(
  session: VerifiedSession
): NextResponse | null {
  if (resolveExecutionMode(session) !== "live") {
    return NextResponse.json(
      {
        error:
          "Live AI access is not available for this account.",
      },
      {
        status: 403,
        headers: NO_STORE_HEADERS,
      }
    );
  }

  return null;
}

// Preserve compatibility with existing API routes
export function requireAuthentication(
  request: NextRequest
): NextResponse | null {
  const result = authenticateRequest(request);

  if (!result.authenticated) {
    return result.response;
  }

  return null;
}
