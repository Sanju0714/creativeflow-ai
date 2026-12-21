
import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

// Session configuration
export const SESSION_COOKIE_NAME = "creativeflow_session";

export const SESSION_DURATION = 8 * 60 * 60;

// Session payload structure
interface SessionPayload {
  username: string;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
}

// Read and validate server-side configuration
function getAuthConfig() {
  const username = process.env.AUTH_USERNAME;
  const passwordHash = process.env.AUTH_PASSWORD_HASH;
  const sessionSecret = process.env.AUTH_SESSION_SECRET;

  if (
    !username ||
    !passwordHash ||
    !sessionSecret
  ) {
    throw new Error(
      "Authentication configuration is incomplete."
    );
  }

  if (!/^[a-f0-9]{64}$/i.test(sessionSecret)) {
    throw new Error("Invalid session secret.");
  }

  if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(passwordHash)) {
    throw new Error("Invalid password hash.");
  }

  return {
    username,
    passwordHash,
    sessionSecret,
  };
}

// Derive a password hash asynchronously
function derivePasswordHash(
  password: string,
  salt: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

// Verify evaluator credentials
export async function verifyCredentials(
  username: string,
  password: string
): Promise<boolean> {
  if (
    !username ||
    !password ||
    username.length > 128 ||
    password.length > 256
  ) {
    return false;
  }

  const config = getAuthConfig();

  const [salt, storedHash] =
    config.passwordHash.split(":");

  const calculatedHash = await derivePasswordHash(
    password,
    salt
  );

  const expectedHash = Buffer.from(
    storedHash,
    "hex"
  );

  const passwordMatches = timingSafeEqual(
    calculatedHash,
    expectedHash
  );

  return (
    username === config.username &&
    passwordMatches
  );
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

// Create a signed session after successful login
export function createSession(): string {
  const config = getAuthConfig();

  const now = Math.floor(Date.now() / 1000);

  const session: SessionPayload = {
    username: config.username,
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
    config.sessionSecret
  );

  return `${payload}.${signature}`;
}

// Verify a signed session
export function verifySession(
  token: string | undefined
): SessionPayload | null {
  if (
    !token ||
    token.length > 2048
  ) {
    return null;
  }

  try {
    const config = getAuthConfig();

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
      config.sessionSecret
    );

    const actual = Buffer.from(signature, "utf8");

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

    if (
      session.username !== config.username ||
      !Number.isSafeInteger(session.issuedAt) ||
      !Number.isSafeInteger(session.expiresAt) ||
      session.issuedAt > now ||
      session.expiresAt <= now ||
      session.expiresAt - session.issuedAt !==
        SESSION_DURATION ||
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
