
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import ThemeToggle from "@/components/ThemeToggle";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] =
    useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (isLoading) return;

    setError("");

    if (!username.trim() || !password) {
      setError("Please enter your login ID and password.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setError(
          data.error || "Unable to sign in."
        );
        return;
      }

      setPassword("");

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
      <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-6 sm:px-10">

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

      {/* Login section */}
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-8">

        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl shadow-black/5 dark:shadow-black/30 sm:p-8">

          {/* Welcome section */}
          <div className="mb-8 text-center">

            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent-light">

              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="h-7 w-7"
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

            <h2 className="text-2xl font-semibold tracking-tight">
              Welcome back
            </h2>

            <p className="mt-2 text-sm text-muted">
              Sign in to your creative workspace
            </p>

          </div>

          {/* Login form */}
          <form
            onSubmit={handleLogin}
            className="space-y-5"
          >

            {/* Login ID */}
            <div>

              <label
                htmlFor="username"
                className="mb-2 block text-sm font-medium"
              >
                Login ID
              </label>

              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(event) =>
                  setUsername(event.target.value)
                }
                placeholder="Enter your login ID"
                maxLength={128}
                required
                disabled={isLoading}
                className="w-full rounded-lg border border-border-light bg-background px-4 py-3 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
              />

            </div>

            {/* Password */}
            <div>

              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Password
              </label>

              <div className="relative">

                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  maxLength={256}
                  required
                  disabled={isLoading}
                  className="w-full rounded-lg border border-border-light bg-background py-3 pl-4 pr-16 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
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
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-60"
            >

              {isLoading && (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-accent-foreground/30 border-t-accent-foreground"
                />
              )}

              {isLoading ? "Signing in..." : "Sign in"}

            </button>

          </form>

          {/* Secure access information */}
          <div className="mt-6 border-t border-border pt-5 text-center">

            <p className="text-xs text-muted">
              Secure evaluator access
            </p>

            <p className="mt-1 text-xs text-muted">
              Authorized users only
            </p>

          </div>

        </div>

        {/* Footer */}
        <p className="mt-6 text-xs text-muted">
          Powered by fal Agent SDK
        </p>

      </section>

    </main>
  );
}
