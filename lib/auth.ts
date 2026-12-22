
import "server-only";

import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import {
  getUserByEmail,
  getReviewerEmail,
  normalizeEmail,
  isValidEmail,
  verifyPassword,
  toPublicUser,
  type PublicUser,
  type UserRole,
} from "./users";

// Session configuration
export const SESSION_COOKIE_NAME =
  "creativeflow_session";

export const SESSION_DURATION = 8 * 60 * 60;

// Multi-user session payload
export interface SessionPayload {
  userId: string;
  username: string;
  email: string;
  name: string;
  role: UserRole;
  liveAccess: boolean;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
}

// Read and validate the session signing secret
function getSessionSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error(
      "Invalid or missing session secret."
    );
  }

  return secret;
}

// Authenticate reviewer or registered user
export async function authenticateUser(
  email: string,
  password: string
): Promise<PublicUser | null> {
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !password ||
    password.length > 256
  ) {
    return null;
  }

  const normalizedEmail = normalizeEmail(email);

  if (!isValidEmail(normalizedEmail)) {
    return null;
  }

  const account = await getUserByEmail(
    normalizedEmail
  );

  // Perform password verification even when the
  // account does not exist to reduce timing differences
  const dummyHash =
    "00000000000000000000000000000000:" +
    "0".repeat(128);

  const passwordMatches = await verifyPassword(
    password,
    account?.passwordHash ?? dummyHash
  );

  if (!account || !passwordMatches) {
    return null;
  }

  return toPublicUser(account);
}

// Compatibility helper for the existing login API
// This will be replaced by authenticateUser in Phase 15.4
export async function verifyCredentials(
  email: string,
  password: string
): Promise<boolean> {
  // Until the login API is migrated, restrict this
  // legacy authentication path to the reviewer.
  if (
    normalizeEmail(email) !== getReviewerEmail()
  ) {
    return false;
  }

  const user = await authenticateUser(
    email,
    password
  );

  return user !== null;
}

// Generate an HMAC signature
function signPayload(
  payload: string,
  secret: string
): string {
  return createHmac(
    "sha256",
    Buffer.from(secret, "hex")
  )
    .update(payload)
    .digest("base64url");
}

// Create a signed session for an authenticated user
export function createSession(
  user?: PublicUser
): string {
  const secret = getSessionSecret();

  // Temporary compatibility with the existing
  // reviewer-only login route
  const account: PublicUser = user ?? {
    id: "creativeflow-reviewer",
    name: "GoStudio Reviewer",
    email: getReviewerEmail(),
    role: "reviewer",
    liveAccess: true,
    createdAt: "2026-12-22T00:00:00.000Z",
  };

  const now = Math.floor(Date.now() / 1000);

  const session: SessionPayload = {
    userId: account.id,

    // Retained for compatibility with existing
    // conversation ownership and security logic
    username: account.email,

    email: account.email,
    name: account.name,
    role: account.role,
    liveAccess: account.liveAccess,

    issuedAt: now,
    expiresAt: now + SESSION_DURATION,

    nonce: randomBytes(16).toString("hex"),
  };

  const payload = Buffer.from(
    JSON.stringify(session),
    "utf8"
  ).toString("base64url");

  const signature = signPayload(
    payload,
    secret
  );

  return `${payload}.${signature}`;
}

// Verify a signed session
export function verifySession(
  token: string | undefined
): SessionPayload | null {
  if (!token || token.length > 2048) {
    return null;
  }

  try {
    const secret = getSessionSecret();

    const parts = token.split(".");

    if (parts.length !== 2) {
      return null;
    }

    const [payload, signature] = parts;

    if (
      !/^[A-Za-z0-9_-]+$/.test(payload) ||
      !/^[A-Za-z0-9_-]{43}$/.test(signature)
    ) {
      return null;
    }

    const expectedSignature = signPayload(
      payload,
      secret
    );

    const actual = Buffer.from(
      signature,
      "utf8"
    );

    const expected = Buffer.from(
      expectedSignature,
      "utf8"
    );

    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      return null;
    }

    const session = JSON.parse(
      Buffer.from(payload, "base64url")
        .toString("utf8")
    ) as SessionPayload;

    const now = Math.floor(Date.now() / 1000);

    // Validate user identity
    if (
      typeof session.userId !== "string" ||
      !session.userId ||
      session.userId.length > 128 ||
      typeof session.email !== "string" ||
      !isValidEmail(session.email) ||
      session.email !== normalizeEmail(session.email) ||
      session.username !== session.email ||
      typeof session.name !== "string" ||
      !session.name ||
      session.name.length > 80
    ) {
      return null;
    }

    // Validate account permissions
    if (
      (session.role !== "user" &&
        session.role !== "reviewer") ||
      typeof session.liveAccess !== "boolean"
    ) {
      return null;
    }

    // Validate reviewer identity
    if (session.role === "reviewer") {
      if (
        session.userId !== "creativeflow-reviewer" ||
        session.email !== getReviewerEmail() ||
        !session.liveAccess
      ) {
        return null;
      }
    }

    // Prevent ordinary accounts from obtaining
    // reviewer privileges
    if (
      session.role === "user" &&
      (
        session.liveAccess ||
        session.userId === "creativeflow-reviewer" ||
        session.email === getReviewerEmail()
      )
    ) {
      return null;
    }

    // Validate session lifetime
    if (
      !Number.isSafeInteger(session.issuedAt) ||
      !Number.isSafeInteger(session.expiresAt) ||
      session.issuedAt > now ||
      session.expiresAt <= now ||
      session.expiresAt - session.issuedAt !==
        SESSION_DURATION
    ) {
      return null;
    }

    // Validate unique session nonce
    if (
      typeof session.nonce !== "string" ||
      !/^[a-f0-9]{32}$/.test(session.nonce)
    ) {
      return null;
    }

    return session;

  } catch {
    return null;
  }
}

// Determine whether a session permits Live Mode
export function canAccessLiveMode(
  session: SessionPayload | null
): boolean {
  return (
    session !== null &&
    session.role === "reviewer" &&
    session.liveAccess === true
  );
}

// Secure session cookie configuration
export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_DURATION,
  };
}
