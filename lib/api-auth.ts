
import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  verifySession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

// Extract the verified session type
type VerifiedSession = NonNullable<
  ReturnType<typeof verifySession>
>;

// Authentication result
export type AuthenticationResult =
  | {
      authenticated: true;
      session: VerifiedSession;
    }
  | {
      authenticated: false;
      response: NextResponse;
    };

// Authenticate a request and return its verified session
export function authenticateRequest(
  request: NextRequest
): AuthenticationResult {
  // Retrieve the session cookie
  const token = request.cookies.get(
    SESSION_COOKIE_NAME
  )?.value;

  // Verify the signed session
  const session = verifySession(token);

  // Reject invalid or missing sessions
  if (!session) {
    return {
      authenticated: false,

      response: NextResponse.json(
        {
          error: "Authentication required. Please log in.",
        },
        {
          status: 401,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      ),
    };
  }

  // Validate request origin
  const origin = request.headers.get("origin");

  if (origin && origin !== request.nextUrl.origin) {
    return {
      authenticated: false,

      response: NextResponse.json(
        {
          error: "Request origin is not allowed.",
        },
        {
          status: 403,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      ),
    };
  }

  // Return the verified session
  return {
    authenticated: true,
    session,
  };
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
