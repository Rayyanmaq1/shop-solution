"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { signInWithEmail, type FieldErrors } from "@/features/admin-identity";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldName = "email" | "password";

interface FormValues {
  email: string;
  password: string;
  remember: boolean;
}

const INITIAL_VALUES: FormValues = {
  email: "",
  password: "",
  remember: false,
};

const baseInputClass =
  "block w-full rounded-lg border px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2";
const normalInputClass = `${baseInputClass} border-slate-300 focus:border-[var(--color-primary)] focus:ring-[var(--color-primary)]/20`;
const errorInputClass = `${baseInputClass} border-red-500 focus:border-red-500 focus:ring-red-500/20`;

function validateField(field: FieldName, values: FormValues): string | null {
  switch (field) {
    case "email": {
      const email = values.email.trim();
      if (!email) return "Please enter your email address.";
      return EMAIL_REGEX.test(email)
        ? null
        : "Please enter a valid email address.";
    }
    case "password":
      return values.password ? null : "Please enter your password.";
  }
}

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        aria-hidden="true"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
      />
    </svg>
  );
}

export default function LoginForm({ next }: { next: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>(
    {},
  );
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const getFieldError = (field: FieldName): string | null =>
    (touched[field] ? validateField(field, values) : null) ??
    serverFieldErrors[field] ??
    null;

  const handleBlur = (field: FieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setTouched({ email: true, password: true });
    setServerFieldErrors({});
    setFormError(null);

    const fields: FieldName[] = ["email", "password"];
    const firstInvalid = fields.find(
      (field) => validateField(field, values) !== null,
    );
    if (firstInvalid) {
      requestAnimationFrame(() => {
        formRef.current
          ?.querySelector<HTMLInputElement>(`#${firstInvalid}`)
          ?.focus();
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const outcome = await signInWithEmail(
        { email: values.email.trim(), password: values.password },
        next,
      );
      if (outcome.kind === "redirect") {
        // A full page load: the destination gets the new session, and
        // Storefront's global CSS does not stay active on other teams' pages.
        window.location.assign(outcome.to);
        return;
      }
      if (outcome.kind === "invalid") {
        setServerFieldErrors(outcome.fieldErrors);
        return;
      }
      setFormError(outcome.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const emailError = getFieldError("email");
  const passwordError = getFieldError("password");

  return (
    <form
      ref={formRef}
      className="space-y-5"
      noValidate
      onSubmit={handleSubmit}
    >
      {formError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
        >
          {formError}
        </p>
      )}
      <div>
        <label
          className="mb-2 block text-sm font-medium text-slate-700"
          htmlFor="email"
        >
          Email address
        </label>
        <input
          aria-describedby={emailError ? "email-error" : undefined}
          aria-invalid={Boolean(emailError)}
          autoComplete="email"
          className={emailError ? errorInputClass : normalInputClass}
          id="email"
          name="email"
          placeholder="you@example.com"
          required
          type="email"
          value={values.email}
          onBlur={() => handleBlur("email")}
          onChange={(e) =>
            setValues((prev) => ({ ...prev, email: e.target.value }))
          }
        />
        {emailError && (
          <p
            id="email-error"
            className="mt-1.5 text-xs font-medium text-red-600"
            aria-live="polite"
          >
            {emailError}
          </p>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <label
            className="block text-sm font-medium text-slate-700"
            htmlFor="password"
          >
            Password
          </label>
          <Link
            className="text-sm font-medium text-[var(--color-primary)] hover:underline"
            href="#"
          >
            Forgot Password?
          </Link>
        </div>
        <div className="relative">
          <input
            aria-describedby={passwordError ? "password-error" : undefined}
            aria-invalid={Boolean(passwordError)}
            autoComplete="current-password"
            className={`${passwordError ? errorInputClass : normalInputClass} pr-10`}
            id="password"
            name="password"
            placeholder="Enter your password"
            required
            type={showPassword ? "text" : "password"}
            value={values.password}
            onBlur={() => handleBlur("password")}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, password: e.target.value }))
            }
          />
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 transition hover:text-slate-600"
            onClick={() => setShowPassword((prev) => !prev)}
          >
            <EyeIcon visible={showPassword} />
          </button>
        </div>
        {passwordError && (
          <p
            id="password-error"
            className="mt-1.5 text-xs font-medium text-red-600"
            aria-live="polite"
          >
            {passwordError}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <input
          checked={values.remember}
          className="size-4 rounded border-slate-300 text-[var(--color-primary)] accent-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20"
          id="remember"
          name="remember"
          type="checkbox"
          onChange={(e) =>
            setValues((prev) => ({ ...prev, remember: e.target.checked }))
          }
        />
        <label
          className="select-none text-sm text-slate-700"
          htmlFor="remember"
        >
          Remember me
        </label>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="block w-full rounded-lg bg-[var(--color-primary)] px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      >
        {isSubmitting ? "Signing in…" : "Login"}
      </button>
    </form>
  );
}
