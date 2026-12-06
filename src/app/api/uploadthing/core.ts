import "server-only";
import { headers } from "next/headers";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { signProductPhoto } from "@/features/marketplace/server";
import { auth } from "@/server/auth";

const f = createUploadthing();

export const uploadRouter = {
  image: f({
    image: { maxFileSize: "8MB", maxFileCount: 4 },
  })
    .middleware(async () => {
      const session = await auth.api.getSession({ headers: await headers() });
      if (!session) {
        throw new UploadThingError("Sign in to upload a file.");
      }
      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const photo = {
        url: file.ufsUrl,
        mediaType: file.type,
        byteSize: file.size,
      };
      return {
        uploadedBy: metadata.userId,
        ...photo,
        proof: signProductPhoto(metadata.userId, photo),
      };
    }),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;
