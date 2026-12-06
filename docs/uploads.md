# Uploads

New files go through [UploadThing](https://uploadthing.com). The shared route is `image` at `/api/uploadthing`. It accepts up to four images, 8 MB each, and only a signed-in Better Auth user can upload.

The Marketplace creation form uploads product photos through this route. See the [Marketplace guide](../src/features/marketplace/README.md#run-locally) for how product photos and existing local images are handled.

## Setup

1. Create an app at [uploadthing.com](https://uploadthing.com) and copy its token.
2. Put the token in `.env`. Do not commit it.

```dotenv
UPLOADTHING_TOKEN="paste-your-token-here"
```

Without the token, the upload page returns an error from UploadThing. The rest of the app still runs.

## Use it

The button and dropzone are typed to this app's file router:

```tsx
"use client";

import { UploadButton } from "@/shared/components/uploadthing";

export function ProductPhotos() {
  return (
    <UploadButton
      endpoint="image"
      onClientUploadComplete={(files) => {
        const url = files[0]?.serverData.url;
        // Save `url` with your server action. The file itself stays on UploadThing.
      }}
      onUploadError={(error) => {
        console.error(error.message);
      }}
    />
  );
}
```

`onClientUploadComplete` receives `serverData.url` and `serverData.uploadedBy`. Save `serverData.url` on the row that owns the file. For a product photo that is `OfferImage.url` in `prisma/schema.prisma`. The action that writes the row imports `db` from `@/server/db`. Older listing images may still have only `storageKey`.

`UploadDropzone` is the same component with a drop area. Both are exported from `@/shared/components/uploadthing`.

The app loads the UploadThing stylesheet in Tailwind's `components` layer so responsive app utilities take precedence.

## Add a route

Add another key next to `image` in `src/app/api/uploadthing/core.ts` when a feature needs a different limit or a tighter check, such as "this user is a member of this seller". Keep the signed-in check. Name the key after the file, for example `productImage`, and use that name as the `endpoint` prop.
