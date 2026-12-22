
import "server-only";

import {
  createHash,
  randomUUID,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

import { getRedis } from "./redis";

// Supported account roles
export type UserRole = "user" | "reviewer";

// Stored user account
export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  liveAccess: boolean;
  createdAt: string;
}

// Safe account information returned to the client
export type PublicUser = Omit<
  UserAccount,
  "passwordHash"
>;

// Normalize email addresses
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Basic email format validation
export function isValidEmail(email: string): boolean {
  return (
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

// Validate passwords for new registrations
export function isValidPassword(
  password: string
): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128
  );
}

// Generate a Redis key without exposing
// the email address in the key name
function userKey(email: string): string {
  const identifier = createHash("sha256")
    .update(normalizeEmail(email))
    .digest("hex");

  return `creativeflow:user:${identifier}`;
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

// Generate a salted password hash
export async function hashPassword(
  password: string
): Promise<string> {
  const salt = randomBytes(16).toString("hex");

  const hash = await derivePasswordHash(
    password,
    salt
  );

  return `${salt}:${hash.toString("hex")}`;
}

// Verify a stored password hash
export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  if (
    !password ||
    password.length > 256 ||
    !/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(
      passwordHash
    )
  ) {
    return false;
  }

  const [salt, storedHash] =
    passwordHash.split(":");

  const calculatedHash =
    await derivePasswordHash(password, salt);

  const expectedHash = Buffer.from(
    storedHash,
    "hex"
  );

  return timingSafeEqual(
    calculatedHash,
    expectedHash
  );
}

// Read the configured reviewer email
export function getReviewerEmail(): string {
  const email = normalizeEmail(
    process.env.AUTH_EMAIL ?? "demo@gostudio.ai"
  );

  if (!isValidEmail(email)) {
    throw new Error("Invalid reviewer email.");
  }

  return email;
}

// Retrieve the existing environment-based reviewer
function getReviewerAccount(): UserAccount {
  const passwordHash =
    process.env.AUTH_PASSWORD_HASH;

  if (
    !passwordHash ||
    !/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(
      passwordHash
    )
  ) {
    throw new Error(
      "Reviewer authentication is not configured."
    );
  }

  return {
    id: "creativeflow-reviewer",
    name: "GoStudio Reviewer",
    email: getReviewerEmail(),
    passwordHash,
    role: "reviewer",
    liveAccess: true,
    createdAt: "2026-12-22T00:00:00.000Z",
  };
}

// Retrieve an account using its email
export async function getUserByEmail(
  email: string
): Promise<UserAccount | null> {
  const normalizedEmail = normalizeEmail(email);

  if (!isValidEmail(normalizedEmail)) {
    return null;
  }

  // Keep the reviewer account separate
  // from public registrations
  if (normalizedEmail === getReviewerEmail()) {
    return getReviewerAccount();
  }

  return getRedis().get<UserAccount>(
    userKey(normalizedEmail)
  );
}

// Registration result
export type CreateUserResult =
  | {
      success: true;
      user: PublicUser;
    }
  | {
      success: false;
      error: string;
    };

// Register a new user
export async function createUser(
  name: string,
  email: string,
  password: string
): Promise<CreateUserResult> {
  const normalizedName = name.trim();
  const normalizedEmail = normalizeEmail(email);

  if (
    normalizedName.length < 2 ||
    normalizedName.length > 80
  ) {
    return {
      success: false,
      error: "Please enter a valid name.",
    };
  }

  if (!isValidEmail(normalizedEmail)) {
    return {
      success: false,
      error: "Please enter a valid email address.",
    };
  }

  if (!isValidPassword(password)) {
    return {
      success: false,
      error:
        "Password must contain 8 to 128 characters.",
    };
  }

  // Prevent registration of the reserved reviewer
  if (normalizedEmail === getReviewerEmail()) {
    return {
      success: false,
      error: "Unable to register this account.",
    };
  }

  const account: UserAccount = {
    id: randomUUID(),
    name: normalizedName,
    email: normalizedEmail,
    passwordHash: await hashPassword(password),

    // Never accept these permissions from the client
    role: "user",
    liveAccess: false,

    createdAt: new Date().toISOString(),
  };

  // Atomic registration prevents duplicate accounts,
  // including simultaneous signup requests
  const result = await getRedis().set(
    userKey(normalizedEmail),
    account,
    { nx: true }
  );

  if (result !== "OK") {
    return {
      success: false,
      error: "Unable to register this account.",
    };
  }

  return {
    success: true,
    user: toPublicUser(account),
  };
}

// Remove sensitive information before returning
// account data to the frontend
export function toPublicUser(
  account: UserAccount
): PublicUser {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    liveAccess: account.liveAccess,
    createdAt: account.createdAt,
  };
}
