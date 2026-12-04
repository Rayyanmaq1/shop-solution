"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  passwordMaxLength,
  passwordMinLength,
  signUpWithEmail,
  type FieldErrors,
} from "@/features/admin-identity";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function capitalizeName(value: string): string {
  return value
    .trim()
    .replace(
      /(^|[\s-])(\S)/g,
      (_, sep: string, ch: string) => `${sep}${ch.toLocaleUpperCase()}`,
    );
}

type FieldName =
  "firstName" | "lastName" | "email" | "password" | "confirmPassword";

interface FormValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const INITIAL_VALUES: FormValues = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  confirmPassword: "",
};

const baseInputClass =
  "block w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2";
const normalInputClass = `${baseInputClass} border-slate-300 focus:border-[var(--color-primary)] focus:ring-[var(--color-primary)]/20`;
const errorInputClass = `${baseInputClass} border-red-500 focus:border-red-500 focus:ring-red-500/20`;

function validateField(field: FieldName, values: FormValues): string | null {
  switch (field) {
    case "firstName":
      return values.firstName.trim() ? null : "Please enter your first name.";
    case "lastName":
      return values.lastName.trim() ? null : "Please enter your last name.";
    case "email": {
      const email = values.email.trim();
      if (!email) return "Please enter your email address.";
      return EMAIL_REGEX.test(email)
        ? null
        : "Please enter a valid email address.";
    }
    case "password":
      if (!values.password) return "Please enter a password.";
      return values.password.length >= passwordMinLength &&
        values.password.length <= passwordMaxLength
        ? null
        : `Password must be ${passwordMinLength} to ${passwordMaxLength} characters.`;
    case "confirmPassword":
      if (!values.confirmPassword) return "Please confirm your password.";
      return values.confirmPassword === values.password
        ? null
        : "Passwords do not match.";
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

export default function RegisterForm({ next }: { next: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>(
    {},
  );
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const getFieldError = (field: FieldName): string | null => {
    if (
      field === "confirmPassword" &&
      values.confirmPassword.length > 0 &&
      values.confirmPassword !== values.password
    ) {
      return "Passwords do not match.";
    }
    const localError = touched[field] ? validateField(field, values) : null;
    if (localError) return localError;
    if (field === "email" || field === "password") {
      return serverFieldErrors[field] ?? null;
    }
    return null;
  };

  const handleChange = (field: FieldName, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  const handleBlur = (field: FieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    if (field === "firstName" || field === "lastName") {
      setValues((prev) => ({ ...prev, [field]: capitalizeName(prev[field]) }));
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const allTouched: Record<FieldName, boolean> = {
      firstName: true,
      lastName: true,
      email: true,
      password: true,
      confirmPassword: true,
    };
    setTouched(allTouched);
    setServerFieldErrors({});
    setFormError(null);

    const fields: FieldName[] = [
      "firstName",
      "lastName",
      "email",
      "password",
      "confirmPassword",
    ];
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
      const outcome = await signUpWithEmail(
        {
          name: `${capitalizeName(values.firstName)} ${capitalizeName(values.lastName)}`,
          email: values.email.trim(),
          password: values.password,
        },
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
        if (outcome.fieldErrors.name) setFormError(outcome.fieldErrors.name);
        return;
      }
      setFormError(outcome.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const firstNameError = getFieldError("firstName");
  const lastNameError = getFieldError("lastName");
  const emailError = getFieldError("email");
  const passwordError = getFieldError("password");
  const confirmPasswordError = getFieldError("confirmPassword");

  const passwordLengthMet =
    values.password.length >= passwordMinLength &&
    values.password.length <= passwordMaxLength;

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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            className="mb-1.5 block text-sm font-medium text-slate-700"
            htmlFor="firstName"
          >
            First name{" "}
            <span aria-hidden="true" className="text-red-500">
              *
            </span>
          </label>
          <input
            aria-describedby={firstNameError ? "firstName-error" : undefined}
            aria-invalid={Boolean(firstNameError)}
            autoComplete="given-name"
            className={firstNameError ? errorInputClass : normalInputClass}
            id="firstName"
            name="firstName"
            placeholder="Jane"
            required
            type="text"
            value={values.firstName}
            onBlur={() => handleBlur("firstName")}
            onChange={(e) => handleChange("firstName", e.target.value)}
          />
          {firstNameError && (
            <p
              id="firstName-error"
              className="mt-1.5 text-xs font-medium text-red-600"
              aria-live="polite"
            >
              {firstNameError}
            </p>
          )}
        </div>

        <div>
          <label
            className="mb-1.5 block text-sm font-medium text-slate-700"
            htmlFor="lastName"
          >
            Last name{" "}
            <span aria-hidden="true" className="text-red-500">
              *
            </span>
          </label>
          <input
            aria-describedby={lastNameError ? "lastName-error" : undefined}
            aria-invalid={Boolean(lastNameError)}
            autoComplete="family-name"
            className={lastNameError ? errorInputClass : normalInputClass}
            id="lastName"
            name="lastName"
            placeholder="Doe"
            required
            type="text"
            value={values.lastName}
            onBlur={() => handleBlur("lastName")}
            onChange={(e) => handleChange("lastName", e.target.value)}
          />
          {lastNameError && (
            <p
              id="lastName-error"
              className="mt-1.5 text-xs font-medium text-red-600"
              aria-live="polite"
            >
              {lastNameError}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          className="mb-1.5 block text-sm font-medium text-slate-700"
          htmlFor="email"
        >
          Email address{" "}
          <span aria-hidden="true" className="text-red-500">
            *
          </span>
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
          onChange={(e) => handleChange("email", e.target.value)}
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
        <label
          className="mb-1.5 block text-sm font-medium text-slate-700"
          htmlFor="password"
        >
          Password{" "}
          <span aria-hidden="true" className="text-red-500">
            *
          </span>
        </label>
        <div className="relative">
          <input
            aria-describedby={
              passwordError ? "password-error password-rules" : "password-rules"
            }
            aria-invalid={Boolean(passwordError)}
            autoComplete="new-password"
            className={`${passwordError ? errorInputClass : normalInputClass} pr-10`}
            id="password"
            maxLength={passwordMaxLength}
            minLength={passwordMinLength}
            name="password"
            placeholder="Create a strong password"
            required
            type={showPassword ? "text" : "password"}
            value={values.password}
            onBlur={() => handleBlur("password")}
            onChange={(e) => handleChange("password", e.target.value)}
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
        <p
          id="password-rules"
          className={`mt-1.5 flex items-center gap-1.5 text-xs transition-colors ${
            passwordLengthMet
              ? "font-medium text-emerald-600"
              : "text-slate-500"
          }`}
        >
          <span aria-hidden="true">{passwordLengthMet ? "✓" : "•"}</span>
          <span>
            {passwordMinLength} to {passwordMaxLength} characters
          </span>
        </p>
      </div>

      <div>
        <label
          className="mb-1.5 block text-sm font-medium text-slate-700"
          htmlFor="confirmPassword"
        >
          Confirm password{" "}
          <span aria-hidden="true" className="text-red-500">
            *
          </span>
        </label>
        <div className="relative">
          <input
            aria-describedby={
              confirmPasswordError ? "confirmPassword-error" : undefined
            }
            aria-invalid={Boolean(confirmPasswordError)}
            autoComplete="new-password"
            className={`${confirmPasswordError ? errorInputClass : normalInputClass} pr-10`}
            id="confirmPassword"
            maxLength={passwordMaxLength}
            minLength={passwordMinLength}
            name="confirmPassword"
            placeholder="Re-enter your password"
            required
            type={showConfirmPassword ? "text" : "password"}
            value={values.confirmPassword}
            onBlur={() => handleBlur("confirmPassword")}
            onChange={(e) => handleChange("confirmPassword", e.target.value)}
          />
          <button
            type="button"
            aria-label={
              showConfirmPassword
                ? "Hide password confirmation"
                : "Show password confirmation"
            }
            aria-pressed={showConfirmPassword}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 transition hover:text-slate-600"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
          >
            <EyeIcon visible={showConfirmPassword} />
          </button>
        </div>
        {confirmPasswordError && (
          <p
            id="confirmPassword-error"
            className="mt-1.5 text-xs font-medium text-red-600"
            aria-live="polite"
          >
            {confirmPasswordError}
          </p>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        By creating an account, you agree to our{" "}
        <Link
          className="font-medium text-[var(--color-primary)] hover:underline"
          href="#"
        >
          Terms &amp; Conditions
        </Link>{" "}
        and acknowledge our{" "}
        <Link
          className="font-medium text-[var(--color-primary)] hover:underline"
          href="#"
        >
          Privacy Policy
        </Link>
        .
      </p>

      <button
        type="submit"
        disabled={isSubmitting}
        className="block w-full rounded-lg bg-[var(--color-primary)] px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      >
        {isSubmitting ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
