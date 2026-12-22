
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";

import ThemeToggle from "@/components/ThemeToggle";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [isLoading, setIsLoading] =
    useState(false);

  const [error, setError] = useState("");

  // Detect successful registration
  const [registered] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return (
      new URLSearchParams(
        window.location.search
      ).get("registered") === "1"
    );
  });

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (isLoading) return;

    setError("");

    const normalizedEmail =
      email.trim().toLowerCase();

    // Validate email and password
    if (!normalizedEmail || !password) {
      setError(
        "Please enter your email and password."
      );
      return;
    }

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail
      )
    ) {
      setError(
        "Please enter a valid email address."
      );
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(
        "/api/auth/login",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          credentials: "same-origin",

          body: JSON.stringify({
            email: normalizedEmail,
            password,
          }),
        }
      );

      const data = await response
        .json()
        .catch(() => null);

      if (!response.ok || !data?.success) {
        setError(
          typeof data?.error === "string"
            ? data.error
            : "Unable to sign in."
        );

        return;
      }

      // Clear sensitive form data
      setPassword("");

      // Open authenticated workspace
      window.location.replace("/");

    } catch {
      setError(
        "Unable to connect to the server. Please try again."
      );

    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="flex h-dvh flex-col overflow-y-auto bg-background text-foreground">

      {/* Application branding */}
      <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-4 sm:px-10 sm:py-5">

        <div className="flex min-w-0 items-center gap-3">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">

            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-6 w-6"
              aria-hidden="true"
            >
              <path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2z" />
            </svg>

          </div>

          <div className="min-w-0">

            <h1 className="text-base font-semibold tracking-tight sm:text-lg">
              CreativeFlow
              <span className="text-accent-light">
                {" "}AI
              </span>
            </h1>

            <p className="text-xs text-muted">
              AI Creative Workspace
            </p>

          </div>

        </div>

        {/* Light / Dark theme toggle */}
        <ThemeToggle />

      </header>

      {/* Authentication section */}
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-5">

        <div className="w-full max-w-[420px] rounded-2xl border border-border bg-surface p-6 shadow-xl shadow-black/5 dark:shadow-black/30 sm:p-7">

          {/* Welcome section */}
          <div className="mb-5 text-center">

            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent-light">

              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="h-6 w-6"
                aria-hidden="true"
              >
                <rect
                  x="5"
                  y="10"
                  width="14"
                  height="11"
                  rx="2"
                />

                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                <path d="M12 14v3" />

              </svg>

            </div>

            <h2 className="text-xl font-semibold tracking-tight">
              Welcome to CreativeFlow AI
            </h2>

            <p className="mt-2 text-sm text-muted">
              Sign in to your creative workspace
            </p>

          </div>

          {/* Sign in / Create account navigation */}
          <nav
            aria-label="Authentication options"
            className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1"
          >

            <span
              aria-current="page"
              className="rounded-md border border-border bg-surface px-3 py-2 text-center text-sm font-semibold text-foreground shadow-sm"
            >
              Sign in
            </span>

            <Link
              href="/signup"
              className="rounded-md px-3 py-2 text-center text-sm font-medium text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              Create account
            </Link>

          </nav>

          {/* Successful registration notification */}
          <div suppressHydrationWarning>
            {registered && (
              <div
                role="status"
                className="mb-4 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2.5 text-sm text-accent-light"
              >
                Account created successfully.
                Please sign in to continue.
              </div>
            )}
          </div>

          {/* Login form */}
          <form
            onSubmit={handleLogin}
            className="space-y-4"
          >

            {/* Email address */}
            <div>

              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium"
              >
                Email address
              </label>

              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                placeholder="Enter your email address"
                maxLength={254}
                required
                disabled={isLoading}
                className="w-full rounded-lg border border-border-light bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
              />

            </div>

            {/* Password */}
            <div>

              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium"
              >
                Password
              </label>

              <div className="relative">

                <input
                  id="password"
                  name="password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  maxLength={256}
                  required
                  disabled={isLoading}
                  className="w-full rounded-lg border border-border-light bg-background py-2.5 pl-3.5 pr-16 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(
                      (previous) => !previous
                    )
                  }
                  disabled={isLoading}
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted hover:text-accent-light"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>

              </div>

            </div>

            {/* Error message */}
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* Sign in button */}
            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-60"
            >

              {isLoading && (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-accent-foreground/30 border-t-accent-foreground"
                />
              )}

              {isLoading
                ? "Signing in..."
                : "Sign in"}

            </button>

          </form>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">

            <div className="h-px flex-1 bg-border" />

            <span className="text-xs text-muted">
              or
            </span>

            <div className="h-px flex-1 bg-border" />

          </div>

          {/* Guest access */}
          <Link
            href="/?guest=1"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-border-light bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-accent hover:bg-surface-hover"
          >

            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
            </svg>

            Continue as Guest

          </Link>

          {/* Guest information */}
          <p className="mt-3 text-center text-xs leading-relaxed text-muted">
            Explore CreativeFlow AI in Demo Mode
            without creating an account.
          </p>

        </div>

        {/* Footer */}
        <p className="mt-4 text-xs text-muted">
          Powered by fal Agent SDK
        </p>

      </section>

    </main>
  );
}
