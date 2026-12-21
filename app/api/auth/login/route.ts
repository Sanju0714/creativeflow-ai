
import { NextRequest, NextResponse } from "next/server";

import {
  verifyCredentials,
  createSession,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
} from "@/lib/auth";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

// Handle login requests
export async function POST(request: NextRequest) {
  try {
    // Reject cross-origin login requests
    const origin = request.headers.get("origin");

    if (
      origin &&
      origin !== request.nextUrl.origin
    ) {
      return NextResponse.json(
        { error: "Request origin is not allowed." },
        {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // Require JSON request content
    const contentType =
      request.headers.get("content-type") ?? "";

    if (
      contentType.split(";")[0].trim().toLowerCase() !==
      "application/json"
    ) {
      return NextResponse.json(
        { error: "Invalid content type." },
        {
          status: 415,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // Apply a shared login rate limit.
    // Changing usernames or sessions cannot bypass it.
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

    let body: unknown;

    // Parse login request
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request." },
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
        { error: "Invalid request format." },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    const { username, password } =
      body as Record<string, unknown>;

    // Validate credentials format
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password ||
      username.length > 128 ||
      password.length > 256
    ) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid login ID and password.",
        },
        {
          status: 400,
          headers: rateLimitHeaders,
        }
      );
    }

    // Verify credentials on the server
    const isValid = await verifyCredentials(
      username.trim(),
      password
    );

    if (!isValid) {
      return NextResponse.json(
        {
          error: "Invalid login ID or password.",
        },
        {
          status: 401,
          headers: rateLimitHeaders,
        }
      );
    }

    // Create a signed session token
    const sessionToken = createSession();

    // Prepare successful login response
    const response = NextResponse.json(
      {
        success: true,
        message: "Login successful.",
      },
      {
        status: 200,
        headers: rateLimitHeaders,
      }
    );

    // Store the session in an HttpOnly cookie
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
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
