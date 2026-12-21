
"use client";

import { useState } from "react";
import type { FormEvent } from "react";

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
    <main className="min-h-dvh overflow-y-auto bg-[#09090b] text-[#fafafa]">

      {/* Application branding */}
      <header className="flex items-center gap-3 px-6 py-6 sm:px-10">

        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-600">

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

        <div>
          <h1 className="text-lg font-semibold">
            CreativeFlow AI
          </h1>

          <p className="text-xs text-zinc-400">
            AI Creative Workspace
          </p>
        </div>

      </header>

      {/* Login section */}
      <section className="flex min-h-[calc(100dvh-100px)] flex-col items-center justify-center px-4 py-8">

        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#18181b] p-6 shadow-xl sm:p-8">

          {/* Welcome section */}
          <div className="mb-8 text-center">

            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-950 text-cyan-400">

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

            <h2 className="text-2xl font-semibold">
              Welcome back
            </h2>

            <p className="mt-2 text-sm text-zinc-400">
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
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-4 py-3 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 disabled:opacity-50"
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
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] py-3 pl-4 pr-16 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 disabled:opacity-50"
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-zinc-400 hover:text-cyan-400"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>

              </div>

            </div>

            {/* Error message */}
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >

              {isLoading && (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                />
              )}

              {isLoading ? "Signing in..." : "Sign in"}

            </button>

          </form>

          <div className="mt-6 border-t border-zinc-800 pt-5 text-center">

            <p className="text-xs text-zinc-400">
              Secure evaluator access
            </p>

            <p className="mt-1 text-xs text-zinc-500">
              Authorized users only
            </p>

          </div>

        </div>

        {/* Footer */}
        <p className="mt-6 text-xs text-zinc-500">
          Powered by fal Agent SDK
        </p>

      </section>

    </main>
  );
}
