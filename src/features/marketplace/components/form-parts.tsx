"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  type UploadedPhoto,
} from "../schemas/marketplace.schema";

/** A problem with one field, shown under it. */
function FieldError({ id, error }: { id: string; error?: string }) {
  return error ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {error}
    </p>
  ) : null;
}

/** A labelled input with an optional hint linked through aria-describedby. */
export function TextField({
  label,
  hint,
  error,
  value,
  onChange,
  multiline = false,
  ...input
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const described = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby":
      [error && `${id}-error`, hintId].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...described}
          disabled={input.disabled}
          maxLength={input.maxLength}
          rows={4}
          className="flex w-full aria-invalid:border-destructive rounded-md border border-input bg-card px-3 py-2 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
        />
      ) : (
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...described}
          {...input}
          className="h-11 bg-card aria-invalid:border-destructive"
        />
      )}
      <FieldError id={`${id}-error`} error={error} />
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  label,
  hint,
  error,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [error && `${id}-error`, hint && `${id}-hint`]
            .filter(Boolean)
            .join(" ") || undefined
        }
        onChange={(event) => onChange(event.target.value)}
        className="flex h-11 w-full rounded-md border border-input bg-card px-3 aria-invalid:border-destructive text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldError id={`${id}-error`} error={error} />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Messages: failures with role="alert", progress and success with role="status". */
export function Notice({
  error,
  status,
}: {
  error?: string | null;
  status?: string | null;
}) {
  return (
    <>
      <div role="alert" className="text-sm font-medium text-destructive">
        {error}
      </div>
      <div
        role="status"
        aria-live="polite"
        className="text-sm text-muted-foreground"
      >
        {status}
      </div>
    </>
  );
}

export type ImageItem = {
  key: string;
  imageKey?: string;
  file?: File;
  uploadedPhoto?: UploadedPhoto;
  previewUrl: string;
};

export const ACCEPTED_IMAGES = ["image/jpeg", "image/png", "image/webp"];

let counter = 0;
export const itemKey = () => `item-${++counter}`;

/** Why a picked file cannot be used, or null. */
export function fileProblem(file: {
  name: string;
  type: string;
  size: number;
}) {
  if (!ACCEPTED_IMAGES.includes(file.type))
    return `${file.name} is not a JPG, PNG or WEBP image.`;
  if (file.size > MAX_IMAGE_BYTES) return `${file.name} is larger than 5 MB.`;
  return null;
}

/** Pick, preview, reorder and remove up to `max` images. The first is the main image. */
export function ImagePicker({
  label,
  hint,
  error,
  images,
  onChange,
  max = MAX_IMAGES,
  disabled,
  uploadControl,
}: {
  label: string;
  hint: string;
  error?: string;
  images: ImageItem[];
  onChange: (images: ImageItem[]) => void;
  max?: number;
  uploadControl?: React.ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  const created = useRef(new Set<string>());
  const [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => {
    const urls = created.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const add = (files: FileList | null) => {
    if (!files) return;
    const picked = [...files];
    const usable = picked.filter((file) => fileProblem(file) === null);
    const room = max - images.length;
    const problems = picked
      .map(fileProblem)
      .filter((problem) => problem !== null);
    if (usable.length > room)
      problems.push(
        `You can add up to ${max} images, so ${usable.length - room} ${usable.length - room === 1 ? "was" : "were"} left out.`,
      );
    setSkipped(problems);
    const added = usable.slice(0, room).map((file) => {
      const previewUrl = URL.createObjectURL(file);
      created.current.add(previewUrl);
      return { key: itemKey(), file, previewUrl };
    });
    onChange([...images, ...added]);
  };
  const move = (index: number, by: number) => {
    const next = [...images];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
  };

  return (
    <fieldset
      className="space-y-3"
      disabled={disabled}
      tabIndex={uploadControl ? -1 : undefined}
      aria-invalid={uploadControl && error ? true : undefined}
      aria-describedby={
        uploadControl ? `${id}-hint${error ? ` ${id}-error` : ""}` : undefined
      }
    >
      <legend className="text-sm font-medium">{label}</legend>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
      {images.length > 0 && (
        <ol
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          aria-label={`${label}, in order`}
        >
          {images.map((image, index) => (
            <li
              key={image.key}
              className="overflow-hidden rounded-md border bg-card"
            >
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- previews of local files and private images */}
                <img
                  src={image.previewUrl}
                  alt={`${label} ${index + 1}${index === 0 ? " (main image)" : ""}`}
                  className="aspect-square w-full object-cover"
                />
                {index === 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 left-2 rounded-full bg-card px-2 py-0.5 text-xs font-medium shadow-sm"
                  >
                    Main
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 rounded-none px-0"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`Move image ${index + 1} earlier`}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 rounded-none px-0"
                  disabled={index === images.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`Move image ${index + 1} later`}
                >
                  <ArrowRight aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 rounded-none px-0"
                  onClick={() => {
                    setSkipped([]);
                    onChange(images.filter((item) => item.key !== image.key));
                  }}
                  aria-label={`Remove image ${index + 1}`}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {uploadControl ??
        (images.length < max && (
          <div>
            <input
              id={id}
              type="file"
              multiple
              accept={ACCEPTED_IMAGES.join(",")}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${error ? `${id}-error ` : ""}${id}-hint`}
              onChange={(event) => {
                add(event.target.files);
                event.target.value = "";
              }}
              className="peer sr-only"
            />
            <Label
              htmlFor={id}
              className="flex min-h-20 cursor-pointer flex-wrap items-center justify-center gap-2 rounded-md border border-dashed border-input bg-card px-4 py-3 text-center text-link peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-aria-invalid:border-destructive hover:bg-accent"
            >
              <ImagePlus aria-hidden="true" className="size-5" />
              {images.length === 0 ? "Choose images" : "Add more images"}
              <span className="sr-only"> for {label}</span>
              <span className="font-normal text-muted-foreground tabular-nums">
                {images.length} of {max}
              </span>
            </Label>
          </div>
        ))}
      <FieldError id={`${id}-error`} error={error} />
      {skipped.length > 0 && (
        <ul
          role="alert"
          className="space-y-1 text-sm font-medium text-destructive"
        >
          {skipped.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
