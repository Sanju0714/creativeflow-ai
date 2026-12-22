
import { NextRequest, NextResponse } from "next/server";

import {
  authenticateUser,
  createSession,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
} from "@/lib/auth";

import {
  normalizeEmail,
  isValidEmail,
} from "@/lib/users";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

// Standard response headers
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

// Maximum login request size
const MAX_BODY_SIZE = 4096;

// Read a bounded JSON request body
async function readLoginBody(
  request: NextRequest
): Promise<unknown> {
  const reader = request.body?.getReader();

  if (!reader) {
    throw new Error("Missing request body.");
  }

  const decoder = new TextDecoder();

  let totalBytes = 0;
  let body = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_BODY_SIZE) {
        await reader.cancel();

        throw new Error(
          "Request body too large."
        );
      }

      body += decoder.decode(value, {
        stream: true,
      });
    }

    body += decoder.decode();

    return JSON.parse(body);

  } finally {
    reader.releaseLock();
  }
}

// Handle email-based login requests
export async function POST(
  request: NextRequest
) {
  try {
    // Reject cross-origin login requests
    const origin = request.headers.get("origin");

    if (origin !== request.nextUrl.origin) {
      return NextResponse.json(
        {
          error: "Request origin is not allowed.",
        },
        {
          status: 403,
          headers: NO_STORE_HEADERS,
        }
      );
    }

    // Require JSON request content
    const contentType =
      request.headers.get("content-type") ?? "";

    if (
      contentType
        .split(";")[0]
        .trim()
        .toLowerCase() !== "application/json"
    ) {
      return NextResponse.json(
        {
          error: "Invalid content type.",
        },
        {
          status: 415,
          headers: NO_STORE_HEADERS,
        }
      );
    }

    // Retain the existing shared login rate limit.
    // Changing emails or sessions cannot bypass it.
    const rateLimit = await checkRateLimit(
      "login",
      "global-login"
    );

    const rateLimitHeaders =
      getRateLimitHeaders(rateLimit);

    // Reject excessive login attempts
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many login attempts. Please try again later.",

          retryAfter: rateLimit.retryAfter,
        },
        {
          status: 429,
          headers: rateLimitHeaders,
        }
      );
    }

    // Reject oversized declared request bodies
    const contentLength =
      request.headers.get("content-length");

    if (
      contentLength !== null &&
      Number(contentLength) > MAX_BODY_SIZE
    ) {
      return NextResponse.json(
        {
          error: "Login request is too large.",
        },
        {
          status: 413,
          headers: rateLimitHeaders,
        }
      );
    }

    // Parse bounded login request
    let body: unknown;

    try {
      body = await readLoginBody(request);

    } catch {
      return NextResponse.json(
        {
          error: "Invalid or oversized login request.",
        },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    // Validate request structure
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        {
          error: "Invalid request format.",
        },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    const data = body as Record<string, unknown>;

    // Reject unexpected fields
    const allowedFields = new Set([
      "email",
      "password",
    ]);

    if (
      Object.keys(data).some(
        (key) => !allowedFields.has(key)
      )
    ) {
      return NextResponse.json(
        {
          error: "Unsupported login fields.",
        },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    const { email, password } = data;

    // Validate credential types and lengths
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password ||
      email.length > 254 ||
      password.length > 256
    ) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid email and password.",
        },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    // Normalize email address
    const normalizedEmail =
      normalizeEmail(email);

    // Validate email format
    if (!isValidEmail(normalizedEmail)) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid email address.",
        },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    // Authenticate reviewer or registered user
    const user = await authenticateUser(
      normalizedEmail,
      password
    );

    // Use a generic authentication error
    // to avoid revealing whether an account exists
    if (!user) {
      return NextResponse.json(
        {
          error: "Invalid email or password.",
        },
        {
          status: 401,
          headers: rateLimitHeaders,
        }
      );
    }

    // Create a signed session using the
    // authenticated user's actual identity
    const sessionToken = createSession(user);

    // Prepare successful login response
    const response = NextResponse.json(
      {
        success: true,

        message: "Login successful.",

        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          liveAccess: user.liveAccess,
        },
      },
      {
        status: 200,
        headers: rateLimitHeaders,
      }
    );

    // Store session in a secure HttpOnly cookie
    response.cookies.set(
      SESSION_COOKIE_NAME,
      sessionToken,
      getSessionCookieOptions()
    );

    return response;

  } catch (error) {
    // Never log passwords or session tokens
    console.error(
      "Login API error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          "Unable to sign in. Please try again later.",
      },
      {
        status: 500,
        headers: NO_STORE_HEADERS,
      }
    );
  }
}
