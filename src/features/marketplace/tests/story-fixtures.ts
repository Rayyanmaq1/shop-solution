import type { CreateOfferInput } from "../schemas/marketplace.schema";

// Products of the demo story. Prices are VAT-inclusive cents and come from
// Accounting's story data (accounting/api/specs/story-week8/spec.md). The
// battery prices there are still a proposal. Stock and categories are ours.

type Listing = Omit<CreateOfferInput, "imageKeys" | "categorySlug">;

export const mouseM1: Listing = {
  name: "Wireless mouse M1",
  description: "Wireless mouse for the demo story.",
  attributes: {},
  priceMinor: 5990,
  stock: 10,
  variations: [],
};

export const batteries: Listing = {
  name: "AA battery",
  description: "Sold as a single battery or as a pack of 4.",
  attributes: {},
  variations: [
    {
      label: "Single",
      options: { Pack: "Single" },
      priceMinor: 150,
      stock: 20,
      imageKeys: [],
    },
    {
      label: "Pack of 4",
      options: { Pack: "Pack of 4" },
      priceMinor: 500,
      stock: 5,
      imageKeys: [],
    },
  ],
};
