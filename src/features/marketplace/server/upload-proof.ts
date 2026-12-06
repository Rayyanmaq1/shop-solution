import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { UploadedPhoto } from "../schemas/marketplace.schema";

export function signProductPhoto(
  userId: string,
  photo: Omit<UploadedPhoto, "proof">,
) {
  const secret = process.env.UPLOADTHING_TOKEN;
  if (!secret) throw new Error("UploadThing is unavailable.");
  return createHmac("sha256", secret)
    .update(
      JSON.stringify([
        "marketplace-product-photo",
        userId,
        photo.url,
        photo.mediaType,
        photo.byteSize,
      ]),
    )
    .digest("hex");
}

export function isVerifiedProductPhoto(userId: string, photo: UploadedPhoto) {
  if (!process.env.UPLOADTHING_TOKEN || !/^[a-f0-9]{64}$/.test(photo.proof))
    return false;
  return timingSafeEqual(
    Buffer.from(photo.proof, "hex"),
    Buffer.from(signProductPhoto(userId, photo), "hex"),
  );
}
