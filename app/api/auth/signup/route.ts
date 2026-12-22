
import { NextRequest, NextResponse } from "next/server";

import {
  createUser,
  normalizeEmail,
  isValidEmail,
  isValidPassword,
} from "@/lib/users";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

// Standard response headers
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

// Maximum signup request size
const MAX_BODY_SIZE = 4096;

// Validate same-origin requests
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  return origin === request.nextUrl.origin;
}

// Identify the client for registration rate limiting
function getClientIdentifier(
  request: NextRequest
): string {
  if (process.env.VERCEL === "1") {
    const forwardedFor = request.headers.get(
      "x-vercel-forwarded-for"
    );

    if (forwardedFor) {
      return forwardedFor
        .split(",")[0]
        .trim()
        .slice(0, 128) || "unknown-client";
    }
  }

  // Shared fallback for local development or
  // environments without a trusted client IP
  return "unknown-client";
}

// Read a bounded JSON request body
async function readSignupBody(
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
        throw new Error("Request body too large.");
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

// Register a new CreativeFlow AI user
export async function POST(
  request: NextRequest
) {
  try {
    // Prevent cross-origin registration requests
    if (!isSameOrigin(request)) {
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

    // Apply rate limiting before password hashing
    const rateLimit = await checkRateLimit(
      "signup",
      getClientIdentifier(request)
    );

    const headers = getRateLimitHeaders(rateLimit);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many registration attempts. Please try again later.",
          retryAfter: rateLimit.retryAfter,
        },
        {
          status: 429,
          headers,
        }
      );
    }

    // Accept JSON requests only
    const contentType =
      request.headers.get("content-type") ?? "";

    if (
      contentType.split(";")[0].trim().toLowerCase() !==
      "application/json"
    ) {
      return NextResponse.json(
        {
          error: "Content type must be application/json.",
        },
        {
          status: 415,
          headers,
        }
      );
    }

    // Reject oversized requests
    const contentLength =
      request.headers.get("content-length");

    if (
      contentLength !== null &&
      Number(contentLength) > MAX_BODY_SIZE
    ) {
      return NextResponse.json(
        {
          error: "Registration request is too large.",
        },
        {
          status: 413,
          headers,
        }
      );
    }

    // Parse the bounded request body
    let body: unknown;

    try {
      body = await readSignupBody(request);
    } catch {
      return NextResponse.json(
        {
          error: "Invalid or oversized registration request.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Validate request structure
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        {
          error: "Invalid registration details.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    const data = body as Record<string, unknown>;

    // Only accept supported registration fields
    const allowedFields = new Set([
      "name",
      "email",
      "password",
      "confirmPassword",
    ]);

    if (
      Object.keys(data).some(
        (key) => !allowedFields.has(key)
      )
    ) {
      return NextResponse.json(
        {
          error: "Unsupported registration fields.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    const {
      name,
      email,
      password,
      confirmPassword,
    } = data;

    // Validate field types
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof confirmPassword !== "string"
    ) {
      return NextResponse.json(
        {
          error: "All registration fields are required.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    const normalizedName = name.trim();
    const normalizedEmail = normalizeEmail(email);

    // Validate full name
    if (
      normalizedName.length < 2 ||
      normalizedName.length > 80
    ) {
      return NextResponse.json(
        {
          error:
            "Name must contain 2 to 80 characters.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Validate email
    if (!isValidEmail(normalizedEmail)) {
      return NextResponse.json(
        {
          error: "Please enter a valid email address.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Validate password strength requirements
    if (!isValidPassword(password)) {
      return NextResponse.json(
        {
          error:
            "Password must contain 8 to 128 characters.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Confirm both passwords match
    if (password !== confirmPassword) {
      return NextResponse.json(
        {
          error: "Passwords do not match.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Create the account using server-controlled
    // roles and permissions
    const result = await createUser(
      normalizedName,
      normalizedEmail,
      password
    );

    if (!result.success) {
      return NextResponse.json(
        {
          error: result.error,
        },
        {
          status: 409,
          headers,
        }
      );
    }

    // Registration does not automatically create
    // a session or grant Live Mode access
    return NextResponse.json(
      {
        success: true,

        message:
          "Account created successfully. Please sign in.",

        user: result.user,
      },
      {
        status: 201,
        headers,
      }
    );

  } catch (error) {
    // Never log passwords or request contents
    console.error(
      "Signup API error:",
      error instanceof Error
        ? error.name
        : "UnknownError"
    );

    return NextResponse.json(
      {
        error:
          "Unable to create your account. Please try again later.",
      },
      {
        status: 500,
        headers: NO_STORE_HEADERS,
      }
    );
  }
}
