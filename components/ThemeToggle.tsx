
"use client";

import { useTheme } from "./ThemeProvider";

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const isDark = theme === "dark";

  const baseClassName = `
    inline-flex h-8 w-9
    items-center justify-center
    rounded-full
    transition-colors duration-200
    focus-visible:outline-2
    focus-visible:outline-offset-2
    focus-visible:outline-accent
  `;

  const activeClassName =
    "bg-accent text-accent-foreground shadow-sm";

  const inactiveClassName =
    "text-muted hover:bg-surface-hover hover:text-foreground";

  return (
    <div
      role="group"
      aria-label="Appearance theme"
      className="
        inline-flex shrink-0 items-center gap-1
        rounded-full border border-border
        bg-surface p-1
      "
    >

      {/* Light Mode */}
      <button
        type="button"
        onClick={() => setTheme("light")}
        title="Light mode"
        aria-label="Light mode"
        aria-pressed={!isDark}
        className={`${baseClassName} ${
          !isDark ? activeClassName : inactiveClassName
        }`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.42 1.42" />
          <path d="m17.65 17.65 1.42 1.42" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m4.93 19.07 1.42-1.42" />
          <path d="m17.65 6.35 1.42-1.42" />
        </svg>
      </button>

      {/* Dark Mode */}
      <button
        type="button"
        onClick={() => setTheme("dark")}
        title="Dark mode"
        aria-label="Dark mode"
        aria-pressed={isDark}
        className={`${baseClassName} ${
          isDark ? activeClassName : inactiveClassName
        }`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472
            c.405-.022.617.46.402.803
            a6.5 6.5 0 0 0 8.268 8.268
            c.344-.215.825-.004.803.401" />
        </svg>
      </button>

    </div>
  );
}
