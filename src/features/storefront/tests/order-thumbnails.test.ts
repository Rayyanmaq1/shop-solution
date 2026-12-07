import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getOffer: vi.fn() }));

vi.mock("@/features/marketplace/server", () => ({
  getOffer: mocks.getOffer,
}));

import { getOrderThumbnails } from "../server/actions/get-order-thumbnails";
import { catalogThumbnailUrl } from "../utils/catalog-thumbnail";

const KEY = `mkt_seller1_${"a".repeat(32)}`;
const OTHER_KEY = `mkt_seller1_${"b".repeat(32)}`;
const url = (key: string) => `/api/v1/marketplace/images/${key}`;

describe("catalog thumbnail URL", () => {
  it("keeps Marketplace image URLs and prefers published copies", () => {
    expect(catalogThumbnailUrl(url(KEY), {})).toBe(url(KEY));
    expect(
      catalogThumbnailUrl(url(KEY), { [KEY]: "/marketplace-images/a.jpg" }),
    ).toBe("/marketplace-images/a.jpg");
  });

  it("rejects anything that is not a Marketplace listing image", () => {
    expect(catalogThumbnailUrl("https://evil.example/x.jpg", {})).toBeNull();
    expect(catalogThumbnailUrl("/api/v1/marketplace/images/", {})).toBeNull();
    expect(catalogThumbnailUrl(`${url(KEY)}/../x`, {})).toBeNull();
    expect(catalogThumbnailUrl(`${url(KEY)}%zz`, {})).toBeNull();
  });
});

describe("getOrderThumbnails", () => {
  const offer = {
    images: [{ imageUrl: url(OTHER_KEY) }],
    items: [
      { offerItemId: "item-own", images: [{ imageUrl: url(KEY) }] },
      { offerItemId: "item-inherits", images: [{ imageUrl: url(OTHER_KEY) }] },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the purchased item's image, falling back to the offer's", async () => {
    mocks.getOffer.mockResolvedValue(offer);

    const thumbnails = await getOrderThumbnails([
      { offerId: "o1", offerItemId: "item-own" },
      { offerId: "o1", offerItemId: "item-inherits" },
      { offerId: "o1", offerItemId: "item-retired" },
    ]);

    expect(mocks.getOffer).toHaveBeenCalledTimes(1);
    expect(thumbnails.get("item-own")).toBe(url(KEY));
    expect(thumbnails.get("item-inherits")).toBe(url(OTHER_KEY));
    expect(thumbnails.get("item-retired")).toBe(url(OTHER_KEY));
  });

  it("leaves lines without a public listing to the placeholder", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getOffer.mockImplementation(async (offerId: string) => {
      if (offerId === "gone") throw new Error("OFFER_NOT_FOUND");
      return { images: [], items: [{ offerItemId: "plain", images: [] }] };
    });

    const thumbnails = await getOrderThumbnails([
      { offerId: "gone", offerItemId: "a" },
      { offerId: "no-image", offerItemId: "plain" },
    ]);

    expect(thumbnails.size).toBe(0);
  });

  it("reads nothing when there are no lines", async () => {
    expect((await getOrderThumbnails([])).size).toBe(0);
    expect(mocks.getOffer).not.toHaveBeenCalled();
  });
});
