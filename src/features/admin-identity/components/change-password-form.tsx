"use client";

import { useActionState, useId, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  passwordMaxLength,
  passwordMinLength,
} from "../schemas/credentials.schema";
import { changePasswordAction } from "../server/actions/own-account";
import type { AccountActionState } from "../types/own-account";

const idle: AccountActionState = { status: "idle" };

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

interface ChangePasswordFieldsProps {
  id: string;
  state: AccountActionState;
  pending: boolean;
  onMismatchSubmit: () => void;
  mismatchErrorVisible: boolean;
}

function ChangePasswordFields({
  id,
  state,
  pending,
  onMismatchSubmit,
  mismatchErrorVisible,
}: ChangePasswordFieldsProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const currentError = fieldErrors?.currentPassword;
  const newError = fieldErrors?.newPassword;
  const showConfirmRequired = confirmTouched || mismatchErrorVisible;
  const mismatch =
    (showConfirmRequired || confirmPassword.length > 0) &&
    confirmPassword !== newPassword;
  const confirmError =
    showConfirmRequired && !confirmPassword
      ? "Please repeat your new password."
      : mismatch
        ? "Passwords do not match."
        : undefined;

  const lengthMet =
    newPassword.length >= passwordMinLength &&
    newPassword.length <= passwordMaxLength;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-current`}>Current password</Label>
        <div className="relative">
          <Input
            id={`${id}-current`}
            name="currentPassword"
            type={showCurrent ? "text" : "password"}
            autoComplete="current-password"
            required
            className="h-11 pr-10 sm:h-9"
            aria-invalid={currentError ? true : undefined}
            aria-describedby={currentError ? `${id}-current-error` : undefined}
          />
          <button
            type="button"
            aria-label={showCurrent ? "Hide value" : "Show value"}
            aria-pressed={showCurrent}
            onClick={() => setShowCurrent((prev) => !prev)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
          >
            <EyeIcon visible={showCurrent} />
          </button>
        </div>
        {currentError && (
          <p id={`${id}-current-error`} className="text-sm text-destructive">
            {currentError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-new`}>New password</Label>
        <div className="relative">
          <Input
            id={`${id}-new`}
            name="newPassword"
            type={showNew ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={passwordMinLength}
            maxLength={passwordMaxLength}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            className="h-11 pr-10 sm:h-9"
            aria-invalid={newError ? true : undefined}
            aria-describedby={`${id}-new-hint${newError ? ` ${id}-new-error` : ""}`}
          />
          <button
            type="button"
            aria-label={showNew ? "Hide value" : "Show value"}
            aria-pressed={showNew}
            onClick={() => setShowNew((prev) => !prev)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
          >
            <EyeIcon visible={showNew} />
          </button>
        </div>
        <p
          id={`${id}-new-hint`}
          className={`pt-0.5 text-xs ${
            lengthMet ? "font-medium text-emerald-700" : "text-muted-foreground"
          }`}
        >
          {lengthMet ? "✓" : "•"} {passwordMinLength} to {passwordMaxLength}{" "}
          characters
        </p>
        {newError && (
          <p id={`${id}-new-error`} className="text-sm text-destructive">
            {newError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-confirm`}>Repeat password</Label>
        <div className="relative">
          <Input
            id={`${id}-confirm`}
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            onBlur={() => setConfirmTouched(true)}
            className="h-11 pr-10 sm:h-9"
            aria-invalid={confirmError ? true : undefined}
            aria-describedby={confirmError ? `${id}-confirm-error` : undefined}
          />
          <button
            type="button"
            aria-label={showConfirm ? "Hide value" : "Show value"}
            aria-pressed={showConfirm}
            onClick={() => setShowConfirm((prev) => !prev)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
          >
            <EyeIcon visible={showConfirm} />
          </button>
        </div>
        {confirmError ? (
          <p id={`${id}-confirm-error`} className="text-sm text-destructive">
            {confirmError}
          </p>
        ) : (
          confirmPassword.length > 0 && (
            <p className="text-xs text-emerald-700">✓ Passwords match</p>
          )
        )}
      </div>

      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="revokeOtherSessions"
          defaultChecked
          className="size-4 accent-primary"
        />
        Sign out all other devices
      </label>

      <div className="flex flex-col gap-2">
        <Button
          type="submit"
          disabled={pending}
          onClick={(event) => {
            if (!confirmPassword || confirmPassword !== newPassword) {
              event.preventDefault();
              setConfirmTouched(true);
              onMismatchSubmit();
            }
          }}
          className="h-11 self-start sm:h-9"
        >
          {pending ? "Changing password…" : "Change password"}
        </Button>
        {state.status === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
        {state.status === "success" && (
          <p role="status" className="text-sm text-foreground">
            {state.message}
          </p>
        )}
      </div>
    </>
  );
}

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(
    changePasswordAction,
    idle,
  );
  const [mismatchErrorVisible, setMismatchErrorVisible] = useState(false);
  const id = useId();

  return (
    <form action={formAction} className="flex max-w-md flex-col gap-4">
      {/* Remount only the controlled fields on success so inputs reset while keeping status visible. */}
      <ChangePasswordFields
        key={state.status === "success" ? state.message : "form"}
        id={id}
        state={state}
        pending={pending}
        mismatchErrorVisible={mismatchErrorVisible}
        onMismatchSubmit={() => setMismatchErrorVisible(true)}
      />
    </form>
  );
}
