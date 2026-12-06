"use client";
import { useEffect, useRef, useState } from "react";
import { UploadButton } from "@/shared/components/uploadthing";
import {
  MAX_PRODUCT_UPLOADS,
  MAX_PRODUCT_UPLOAD_BYTES,
} from "../schemas/marketplace.schema";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import type {
  Category,
  ListingImage,
  Offer,
  UploadedImage,
} from "../types/marketplace";
import { api, errorText } from "../utils/api-client";
import { parsePriceMinor, parseStock, priceText } from "../utils/money";
import {
  changedFields,
  createBody,
  type OfferDraft,
} from "../utils/offer-changes";
import { presetFor } from "../utils/category-presets";
import {
  ImagePicker,
  itemKey,
  Notice,
  SelectField,
  TextField,
  type ImageItem,
} from "./form-parts";
import {
  DetailsEditor,
  attributesFrom,
  detailsOf,
  detailsProblem,
  withPreset,
  type DetailRow,
} from "./details-editor";
import {
  VariantEditor,
  variantProblem,
  variantStateOf,
  variantsOf,
  type VariantRow,
  type VariantState,
} from "./variant-editor";

const MEASURE_FIELDS = [
  ["lengthCm", "Length (cm)"],
  ["widthCm", "Width (cm)"],
  ["heightCm", "Height (cm)"],
  ["weightGrams", "Weight (g)"],
] as const;
type MeasureKey = (typeof MEASURE_FIELDS)[number][0];

const imagesOf = (images: ListingImage[]): ImageItem[] =>
  images.map((image) => ({
    key: itemKey(),
    imageKey: image.imageKey,
    previewUrl: image.imageUrl,
  }));

/** Shared catalog categories; null while loading, a string on failure. */
function useCategories() {
  const [categories, setCategories] = useState<Category[] | string | null>(
    null,
  );
  useEffect(() => {
    let live = true;
    api<Category[]>("GET", "/categories").then((result) => {
      if (live) setCategories(result.ok ? result.data : errorText(result));
    });
    return () => {
      live = false;
    };
  }, []);
  return categories;
}

/** A field the form can point at. Variants and details explain themselves in the text. */
type FieldName =
  "name" | "category" | "images" | "price" | "stock" | MeasureKey;
type Problem = { field?: FieldName; message: string };

export type ProductSaved = { offer: Offer; message: string };

/**
 * New product (`offer` absent) or edit. Validates, uploads new images, then
 * sends createOffer or an updateOffer with only the changed fields.
 */
export function ProductForm({
  sellerId,
  offer,
  submitLabel,
  onSaved,
  onCancel,
  secondaryAction,
}: {
  sellerId: string;
  offer?: Offer;
  submitLabel: string;
  onSaved: (saved: ProductSaved) => void;
  onCancel?: () => void;
  secondaryAction?: React.ReactNode;
}) {
  const categories = useCategories();
  const base = offer && !offer.hasVariations ? offer.items[0] : undefined;
  const [name, setName] = useState(offer?.name ?? "");
  const [description, setDescription] = useState(offer?.description ?? "");
  const [category, setCategory] = useState<string>(offer?.categorySlug ?? "");
  const preset = presetFor(category);
  const [details, setDetails] = useState<DetailRow[]>(() =>
    detailsOf(offer?.attributes ?? {}, presetFor(offer?.categorySlug ?? "")),
  );
  const [images, setImages] = useState<ImageItem[]>(
    offer ? imagesOf(offer.images) : [],
  );
  const [price, setPrice] = useState(base ? priceText(base.priceMinor) : "");
  const [stock, setStock] = useState(base ? String(base.stock) : "");
  const [measures, setMeasures] = useState<Record<MeasureKey, string>>(
    () =>
      Object.fromEntries(
        MEASURE_FIELDS.map(([key]) => [
          key,
          offer?.[key] != null ? String(offer[key]) : "",
        ]),
      ) as Record<MeasureKey, string>,
  );
  const [variationsOn, setVariationsOn] = useState(
    offer?.hasVariations ?? false,
  );
  const [variants, setVariants] = useState<VariantState>(() =>
    variantStateOf(offer, imagesOf),
  );
  const [error, setErrorText] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<FieldName | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const setError = (message: string | null, field: FieldName | null = null) => {
    setErrorText(message);
    setInvalidField(field);
  };
  /** The message under a field, without the "Error:" of the summary. */
  const errorOf = (field: FieldName) =>
    invalidField === field ? error?.replace(/^Error: /, "") : undefined;

  // Bring the field with the problem into view.
  useEffect(() => {
    if (!invalidField) return;
    const field = form.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    field?.focus({ preventScroll: true });
    // Centred, so the save bar never covers the field or its message.
    field?.parentElement?.scrollIntoView({ block: "center" });
  }, [invalidField, error]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadAttempt, setUploadAttempt] = useState(0);

  function finishUpload() {
    setUploading(false);
    setUploadAttempt((attempt) => attempt + 1);
  }

  function chooseCategory(slug: string) {
    setCategory(slug);
    // Category presets: suggest its details and, before any are set, its options.
    setDetails((rows) => withPreset(rows, presetFor(slug)));
  }

  function toggleVariations(on: boolean) {
    setVariationsOn(on);
    if (on && variants.options.length === 0)
      setVariants({
        ...variants,
        options: preset.options.slice(0, 1).map((o) => ({
          key: itemKey(),
          name: o.name,
          values: "",
        })),
      });
  }

  function validate(): Problem | null {
    if (name.trim().length < 2)
      return {
        field: "name",
        message: "Error: Please enter a product name (at least 2 characters).",
      };
    if (!category)
      return { field: "category", message: "Error: Please choose a category." };
    if (images.length === 0 && (!offer || offer.images.length > 0))
      return {
        field: "images",
        message: "Error: Please add at least one product image.",
      };
    if (variationsOn) {
      const problem = variantProblem(variants);
      if (problem) return { message: problem };
      for (const { label, row } of variantsOf(variants)) {
        if (!row.included) continue;
        const price = parsePriceMinor(row.price);
        if (price === null || price === 0)
          return {
            message: `Error: Please enter a price like 24.90 for ${label}.`,
          };
        if (parseStock(row.stock) === null)
          return {
            message: `Error: Stock must be a whole number, 0 or more, for ${label}.`,
          };
      }
    } else {
      if (parsePriceMinor(price) === null || parsePriceMinor(price) === 0)
        return {
          field: "price",
          message: "Error: Please enter a price like 24.90.",
        };
      if (parseStock(stock) === null)
        return {
          field: "stock",
          message: "Error: Stock must be a whole number, 0 or more.",
        };
    }
    const detailIssue = detailsProblem(details);
    if (detailIssue) return { message: detailIssue };
    for (const [key, label] of MEASURE_FIELDS) {
      const text = measures[key].trim().replace(",", ".");
      if (text && !(Number(text) > 0))
        return {
          field: key,
          message: `Error: ${label} must be a positive number.`,
        };
    }
    return null;
  }

  /** Uploads images that have no ID yet and stores the IDs, so a retry does not upload twice. */
  async function upload(items: ImageItem[]): Promise<ImageItem[] | string> {
    const done: ImageItem[] = [];
    for (const item of items) {
      if (item.imageKey || !item.file) {
        done.push(item);
        continue;
      }
      const result = await api<UploadedImage>(
        "POST",
        `/sellers/${sellerId}/images`,
        item.file,
      );
      if (!result.ok) return errorText(result);
      done.push({ ...item, imageKey: result.data.imageKey });
    }
    return done;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || uploading) return;
    setStatus(null);
    const invalid = validate();
    if (invalid) return setError(invalid.message, invalid.field ?? null);
    setError(null);
    setBusy(true);
    try {
      setStatus("Uploading images …");
      const mainImages = await upload(images);
      if (typeof mainImages === "string") return setError(mainImages);
      setImages(mainImages);
      const chosen: (ReturnType<typeof variantsOf>[number] & {
        row: VariantRow;
      })[] = [];
      if (variationsOn) {
        const rows = { ...variants.rows };
        for (const variant of variantsOf(variants)) {
          if (!variant.row.included) continue;
          const rowImages = await upload(variant.row.images);
          if (typeof rowImages === "string") return setError(rowImages);
          rows[variant.key] = { ...variant.row, images: rowImages };
          chosen.push({ ...variant, row: rows[variant.key] });
        }
        setVariants({ ...variants, rows });
      }
      const measure = (key: MeasureKey) => {
        const text = measures[key].trim().replace(",", ".");
        return text ? Number(text) : null;
      };
      const draft: OfferDraft = {
        name: name.trim(),
        description: description.trim(),
        categorySlug: category,
        attributes: attributesFrom(details),
        imageKeys: offer ? mainImages.map((item) => item.imageKey!) : [],
        priceMinor: variationsOn ? null : parsePriceMinor(price),
        stock: variationsOn ? null : parseStock(stock),
        variations: chosen.map(({ label, options, row }) => ({
          offerItemId: row.offerItemId,
          label,
          options,
          priceMinor: parsePriceMinor(row.price)!,
          stock: parseStock(row.stock)!,
          imageKeys: row.images.map((item) => item.imageKey!),
        })),
        lengthCm: measure("lengthCm"),
        widthCm: measure("widthCm"),
        heightCm: measure("heightCm"),
        weightGrams: measure("weightGrams"),
      };
      setStatus("Saving …");
      if (!offer) {
        const result = await api<Offer>("POST", `/sellers/${sellerId}/offers`, {
          ...createBody(draft),
          uploadedPhotos: mainImages.map((item) => item.uploadedPhoto),
        });
        if (!result.ok) return setError(errorText(result));
        setStatus(null);
        return onSaved({
          offer: result.data,
          message: "Submitted for review.",
        });
      }
      const changes = changedFields(offer, draft);
      if (Object.keys(changes).length === 0)
        return setStatus("Nothing changed.");
      const result = await api<Offer>(
        "PATCH",
        `/offers/${offer.offerId}`,
        changes,
      );
      if (!result.ok) return setError(errorText(result));
      setStatus(null);
      const backInReview =
        offer.status === "active" && result.data.status === "pending";
      onSaved({
        offer: result.data,
        message: backInReview
          ? "Saved. The product is in review again because its details changed."
          : "Saved.",
      });
    } finally {
      setBusy(false);
      setStatus((current) =>
        current === "Uploading images …" || current === "Saving …"
          ? null
          : current,
      );
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      <fieldset disabled={busy} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Basic information</h2>
            </CardTitle>
            {offer && (
              <p className="text-xs text-muted-foreground">
                Product ID {offer.productId}
              </p>
            )}
          </CardHeader>
          <CardContent className="grid gap-4">
            <TextField
              label="Product name"
              error={errorOf("name")}
              value={name}
              onChange={setName}
              maxLength={80}
            />
            <TextField
              label="Description"
              hint="Up to 1000 characters."
              multiline
              maxLength={1000}
              value={description}
              onChange={setDescription}
            />
            <SelectField
              label="Category"
              error={errorOf("category")}
              hint={
                typeof categories === "string"
                  ? categories
                  : categories?.length === 0
                    ? "The shared catalog has no categories yet. Ask the catalog owners (Admin & Identity) to add them."
                    : "Categories come from the shared shop catalog."
              }
              value={category}
              onChange={chooseCategory}
              disabled={!Array.isArray(categories)}
              options={[
                {
                  value: "",
                  label:
                    categories === null
                      ? "Loading categories …"
                      : "Choose a category",
                },
                ...(Array.isArray(categories) ? categories : []).map((c) => ({
                  value: c.slug,
                  label: c.name,
                })),
                // Keep a current category that is no longer listed selectable.
                ...(offer &&
                Array.isArray(categories) &&
                !categories.some((c) => c.slug === offer.categorySlug)
                  ? [{ value: offer.categorySlug, label: offer.categorySlug }]
                  : []),
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <ImagePicker
              label="Product images"
              error={errorOf("images")}
              hint={
                offer
                  ? "1 to 10 JPG, PNG or WEBP images, up to 5 MB each. The first image is the main image."
                  : "Add 1 to 4 images, up to 8 MB each. The first image is the main image."
              }
              uploadControl={
                offer ? undefined : (
                  <>
                    {images.length < MAX_PRODUCT_UPLOADS && (
                      <UploadButton
                        key={uploadAttempt}
                        endpoint="image"
                        disabled={busy}
                        appearance={{
                          container: "items-start",
                          button:
                            "h-11 w-auto px-4 font-medium data-[state=ready]:bg-primary data-[state=readying]:bg-muted data-[state=readying]:text-muted-foreground data-[state=uploading]:bg-primary data-[state=uploading]:after:bg-primary-hover focus-within:ring-ring",
                          allowedContent: "hidden",
                        }}
                        content={{
                          button: ({ ready, isUploading }) =>
                            isUploading
                              ? "Cancel upload"
                              : ready
                                ? "Choose images"
                                : "Loading upload?",
                        }}
                        onBeforeUploadBegin={(files) => {
                          setUploading(true);
                          setError(null);
                          const room = MAX_PRODUCT_UPLOADS - images.length;
                          const validFiles = files.filter(
                            (file) =>
                              file.size > 0 &&
                              file.size <= MAX_PRODUCT_UPLOAD_BYTES &&
                              file.type.startsWith("image/"),
                          );
                          const selected = validFiles.slice(0, room);
                          setUploadError(
                            selected.length < files.length
                              ? "Some files were skipped. Choose images up to 8 MB each, with up to 4 images total."
                              : null,
                          );
                          return selected;
                        }}
                        onUploadProgress={(progress) =>
                          setUploadStatus(
                            progress === 100
                              ? "Finishing upload?"
                              : `Uploading images? ${progress}%`,
                          )
                        }
                        onClientUploadComplete={(files) => {
                          setImages((current) => [
                            ...current,
                            ...files.map(({ serverData }) => ({
                              key: itemKey(),
                              previewUrl: serverData.url,
                              uploadedPhoto: {
                                url: serverData.url,
                                mediaType: serverData.mediaType,
                                byteSize: serverData.byteSize,
                                proof: serverData.proof,
                              },
                            })),
                          ]);
                          setUploadStatus(
                            files.length
                              ? `Uploaded ${files.length} ${files.length === 1 ? "image" : "images"}.`
                              : null,
                          );
                          finishUpload();
                        }}
                        onUploadError={(error) => {
                          setUploadError(`Upload failed. ${error.message}`);
                          setUploadStatus(null);
                          finishUpload();
                        }}
                        onUploadAborted={() => {
                          setUploadStatus("Upload canceled.");
                          finishUpload();
                        }}
                      />
                    )}
                    <Notice error={uploadError} status={uploadStatus} />
                  </>
                )
              }
              images={images}
              onChange={setImages}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Price and stock</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={variationsOn}
                onChange={(event) => toggleVariations(event.target.checked)}
              />
              This product comes in different options, such as sizes or colors
            </label>
            {!variationsOn ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Price incl. VAT (€)"
                  error={errorOf("price")}
                  hint="For example 24.90."
                  inputMode="decimal"
                  value={price}
                  onChange={setPrice}
                />
                <TextField
                  label="Stock"
                  error={errorOf("stock")}
                  hint="How many you can sell."
                  inputMode="numeric"
                  value={stock}
                  onChange={setStock}
                />
              </div>
            ) : (
              <VariantEditor
                state={variants}
                onChange={setVariants}
                preset={preset}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Product details</h2>
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {category
                ? "Suggested for this category. Fill in what applies; all optional."
                : "Choose a category to see suggested details."}
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <DetailsEditor rows={details} onChange={setDetails} />
            <div className="grid gap-4 sm:grid-cols-4">
              {MEASURE_FIELDS.map(([key, label]) => (
                <TextField
                  key={key}
                  label={label}
                  error={errorOf(key)}
                  hint="Optional."
                  inputMode="decimal"
                  value={measures[key]}
                  onChange={(value) =>
                    setMeasures((current) => ({ ...current, [key]: value }))
                  }
                />
              ))}
            </div>
          </CardContent>
        </Card>
      </fieldset>
      {/* Stays visible, so saving and its messages are never off screen. */}
      <div className="sticky bottom-0 z-10 -mx-5 space-y-2 border-t border-border-emphasis bg-card px-5 py-3 sm:mx-0 sm:rounded-t-xl sm:border-x">
        <Notice
          error={invalidField ? "Error: Please check the marked field." : error}
          status={status}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            className="min-h-11"
            disabled={busy || uploading}
          >
            {submitLabel}
          </Button>
          {secondaryAction}
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={onCancel}
              disabled={busy || uploading}
            >
              Cancel
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
