import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/server/db";
import type { Offer, SellerStatus } from "../../types/marketplace";
import {
  createOfferSchema,
  sellerIdSchema,
} from "../../schemas/marketplace.schema";
import { requirePermission, type Actor } from "../access";
import { forbidden, invalid } from "../errors";
import { lower, offerInclude, toOffer } from "../repositories/mappers";
import { imageMetaFor } from "../services/images";
import {
  categoryId,
  imageInUse,
  measurementColumns,
  saveItem,
  syncImages,
} from "../services/offers";
import {
  assertDistinctImages,
  assertSellerCanChange,
  planNewItems,
} from "../services/rules";
import { ownSeller } from "../services/sellers";
import { isVerifiedProductPhoto } from "../upload-proof";

/**
 * Lists a new product: a draft `Product` with its variants, the shop's
 * pending `Offer`, one `OfferItem` and stock balance per variant, and images.
 */
export async function createOffer(
  actor: Actor | null,
  sellerId: string,
  rawInput: unknown,
): Promise<Offer> {
  const user = requirePermission(actor, "marketplace:sell");
  const seller = await ownSeller(user, sellerIdSchema.parse(sellerId));
  assertSellerCanChange(lower<SellerStatus>(seller.status));
  const parsed = createOfferSchema.safeParse(rawInput);
  if (!parsed.success)
    throw invalid(
      "Check the listing details.",
      parsed.error.flatten().fieldErrors,
    );
  const input = parsed.data;
  const items = planNewItems(input);

  assertDistinctImages(input.imageKeys, items);
  const meta = await imageMetaFor(sellerId, [
    ...input.imageKeys,
    ...items.flatMap((item) => item.imageKeys),
  ]);
  const photoKeys = (input.uploadedPhotos ?? []).map((photo) => {
    if (!isVerifiedProductPhoto(user.userId, photo))
      throw forbidden("Upload the product photos again before submitting.");
    const key = `mkt_${sellerId}_${createHash("sha256").update(photo.url).digest("hex").slice(0, 32)}`;
    meta.set(key, photo);
    return key;
  });
  const imageKeys = input.uploadedPhotos ? photoKeys : input.imageKeys;
  assertDistinctImages(imageKeys, items);
  const measurements = measurementColumns(input);
  try {
    const offer = await db.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          categoryId: await categoryId(tx, input.categorySlug),
          name: input.name,
          description: input.description,
          attributes: input.attributes,
          status: "DRAFT",
        },
        select: { id: true },
      });
      const offer = await tx.offer.create({
        data: { productId: product.id, sellerId, status: "PENDING" },
        select: { id: true, productId: true },
      });
      const itemImages = [];
      for (const item of items)
        itemImages.push({
          offerItemId: await saveItem(tx, offer, item, measurements),
          imageKeys: item.imageKeys,
        });
      await syncImages(tx, offer.id, imageKeys, itemImages, meta);
      return tx.offer.findUniqueOrThrow({
        where: { id: offer.id },
        include: offerInclude,
      });
    });
    return toOffer(offer);
  } catch (error) {
    imageInUse(error);
  }
}
