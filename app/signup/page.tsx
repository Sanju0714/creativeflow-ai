
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import ThemeToggle from "@/components/ThemeToggle";

export default function SignupPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const [password, setPassword] =
    useState("");

  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [isLoading, setIsLoading] =
    useState(false);

  const [error, setError] = useState("");

  // Handle account registration
  async function handleSignup(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (isLoading) {
      return;
    }

    setError("");

    const normalizedName = name.trim();
    const normalizedEmail =
      email.trim().toLowerCase();

    // Validate name
    if (
      normalizedName.length < 2 ||
      normalizedName.length > 80
    ) {
      setError(
        "Please enter a valid full name."
      );
      return;
    }

    // Validate email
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

    // Validate password length
    if (
      password.length < 8 ||
      password.length > 128
    ) {
      setError(
        "Password must contain 8 to 128 characters."
      );
      return;
    }

    // Confirm passwords match
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(
        "/api/auth/signup",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            name: normalizedName,
            email: normalizedEmail,
            password,
            confirmPassword,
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
            : "Unable to create your account. Please try again."
        );

        return;
      }

      // Clear sensitive form fields
      setPassword("");
      setConfirmPassword("");

      // Redirect to login after registration
      router.replace("/login?registered=1");

    } catch {
      setError(
        "Unable to connect to the server. Please try again."
      );

    } finally {
      setIsLoading(false);
    }
  }

  // Shared input styling
  const inputClassName =
    "w-full rounded-lg border border-border " +
    "bg-background px-3 py-2.5 text-sm " +
    "text-foreground outline-none transition-colors " +
    "placeholder:text-muted " +
    "focus:border-accent " +
    "focus:ring-1 focus:ring-accent " +
    "disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <main
      className="
        h-dvh overflow-y-auto
        bg-background text-foreground
      "
    >
      {/* Theme switcher */}
      <div
        className="
          flex justify-end px-4 pt-4
          sm:px-6
        "
      >
        <ThemeToggle />
      </div>

      {/* Registration workspace */}
      <div
        className="
          flex min-h-[calc(100dvh-64px)]
          items-center justify-center
          px-4 py-6
        "
      >
        <div
          className="
            w-full max-w-[400px]
            rounded-2xl border border-border
            bg-surface p-6 shadow-sm
            sm:p-8
          "
        >
          {/* Branding */}
          <div
            className="
              mb-6 flex flex-col
              items-center text-center
            "
          >
            <div
              className="
                mb-4 flex h-11 w-11
                items-center justify-center
                rounded-xl bg-accent
                text-accent-foreground
              "
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3 14.5 9.5 21 12 14.5 14.5 12 21 9.5 14.5 3 12 9.5 9.5 12 3Z" />
                <path d="M19 2v4M17 4h4" />
              </svg>
            </div>

            <h1
              className="
                text-xl font-semibold
                tracking-tight
              "
            >
              Create your account
            </h1>

            <p
              className="
                mt-2 text-sm text-muted
              "
            >
              Start creating with CreativeFlow AI.
            </p>
          </div>

          {/* Registration form */}
          <form
            onSubmit={handleSignup}
            className="space-y-4"
          >
            {/* Full name */}
            <div>
              <label
                htmlFor="name"
                className="
                  mb-1.5 block text-sm
                  font-medium
                "
              >
                Full name
              </label>

              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Enter your full name"
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                minLength={2}
                maxLength={80}
                required
                disabled={isLoading}
                className={inputClassName}
              />
            </div>

            {/* Email address */}
            <div>
              <label
                htmlFor="email"
                className="
                  mb-1.5 block text-sm
                  font-medium
                "
              >
                Email address
              </label>

              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                maxLength={254}
                required
                disabled={isLoading}
                className={inputClassName}
              />
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="
                  mb-1.5 block text-sm
                  font-medium
                "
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
                  autoComplete="new-password"
                  placeholder="Create a password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  minLength={8}
                  maxLength={128}
                  required
                  disabled={isLoading}
                  aria-describedby="password-help"
                  className={
                    inputClassName + " pr-16"
                  }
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
                  className="
                    absolute right-3 top-1/2
                    -translate-y-1/2
                    text-xs font-medium
                    text-muted hover:text-foreground
                  "
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              <p
                id="password-help"
                className="
                  mt-1.5 text-xs text-muted
                "
              >
                At least 8 characters.
              </p>
            </div>

            {/* Confirm password */}
            <div>
              <label
                htmlFor="confirmPassword"
                className="
                  mb-1.5 block text-sm
                  font-medium
                "
              >
                Confirm password
              </label>

              <div className="relative">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={
                    showConfirmPassword
                      ? "text"
                      : "password"
                  }
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(
                      event.target.value
                    )
                  }
                  minLength={8}
                  maxLength={128}
                  required
                  disabled={isLoading}
                  className={
                    inputClassName + " pr-16"
                  }
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(
                      (previous) => !previous
                    )
                  }
                  disabled={isLoading}
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirmation password"
                      : "Show confirmation password"
                  }
                  className="
                    absolute right-3 top-1/2
                    -translate-y-1/2
                    text-xs font-medium
                    text-muted hover:text-foreground
                  "
                >
                  {showConfirmPassword
                    ? "Hide"
                    : "Show"}
                </button>
              </div>
            </div>

            {/* Registration error */}
            {error && (
              <div
                role="alert"
                className="
                  rounded-lg border
                  border-red-500/30
                  bg-red-500/10
                  px-3 py-2.5
                  text-sm text-red-700
                  dark:text-red-300
                "
              >
                {error}
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              disabled={isLoading}
              className="
                flex w-full items-center
                justify-center gap-2
                rounded-lg bg-accent
                px-4 py-2.5
                text-sm font-medium
                text-accent-foreground
                transition-colors
                hover:bg-accent-hover
                disabled:cursor-not-allowed
                disabled:opacity-60
              "
            >
              {isLoading && (
                <span
                  aria-hidden="true"
                  className="
                    h-4 w-4 animate-spin
                    rounded-full border-2
                    border-current
                    border-t-transparent
                  "
                />
              )}

              {isLoading
                ? "Creating account..."
                : "Create Account"}
            </button>
          </form>

          {/* Login navigation */}
          <p
            className="
              mt-5 text-center
              text-sm text-muted
            "
          >
            Already have an account?{" "}
            <Link
              href="/login"
              className="
                font-medium text-accent-light
                hover:underline
              "
            >
              Sign in
            </Link>
          </p>

          {/* Guest navigation */}
          <div
            className="
              mt-5 border-t
              border-border pt-4
            "
          >
            <Link
              href="/"
              className="
                block rounded-lg
                border border-border
                px-4 py-2.5
                text-center text-sm
                font-medium text-foreground
                transition-colors
                hover:bg-surface-hover
              "
            >
              Continue as Guest
            </Link>
          </div>

          {/* Account information */}
          <p
            className="
              mt-4 text-center
              text-[11px] leading-relaxed
              text-muted
            "
          >
            New accounts start in Demo Mode.
            Live AI access requires authorization.
          </p>
        </div>
      </div>
    </main>
  );
}
