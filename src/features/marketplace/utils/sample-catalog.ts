import type { CreateOfferInput } from "../schemas/marketplace.schema";
import { combinations, labelOf, type OptionDef } from "./variant-options";

// Made-up shops and products for local development (`pnpm marketplace:seed`).
// Plain data and pure helpers; scripts/marketplace-seed.ts writes them to a
// local database through the Marketplace services.

export type SampleKind =
  | "apparel"
  | "shoes"
  | "storage"
  | "color"
  | "volume"
  | "format"
  | "size"
  | "none";
export type SampleProduct = [
  name: string,
  category: string,
  priceMinor: number,
  kind: SampleKind,
  details: Record<string, string>,
];
export type SampleShop = {
  name: string;
  city: string;
  zip: string;
  products: SampleProduct[];
};

export const SAMPLE_CATEGORIES: [string, string][] = [
  ["clothing", "Clothing"],
  ["shoes", "Shoes"],
  ["electronics", "Electronics"],
  ["home-kitchen", "Home & Kitchen"],
  ["books-stationery", "Books & Stationery"],
  ["sports-outdoors", "Sports & Outdoors"],
  ["beauty-personal-care", "Beauty & Personal Care"],
  ["toys-games", "Toys & Games"],
];

const OPTIONS: Record<SampleKind, OptionDef[]> = {
  apparel: [
    { name: "Size", values: ["S", "M", "L", "XL"] },
    { name: "Color", values: ["Black", "Blue", "Beige"] },
  ],
  shoes: [
    { name: "Size (EU)", values: ["38", "39", "40", "41", "42", "43"] },
    { name: "Color", values: ["Black", "White"] },
  ],
  storage: [
    { name: "Storage", values: ["128 GB", "256 GB", "512 GB"] },
    { name: "Color", values: ["Black", "Silver"] },
  ],
  color: [{ name: "Color", values: ["Green", "Grey", "Red"] }],
  volume: [{ name: "Volume", values: ["50 ml", "100 ml", "250 ml"] }],
  format: [{ name: "Format", values: ["Paperback", "Hardcover"] }],
  size: [{ name: "Size", values: ["Small", "Medium", "Large"] }],
  none: [],
};
// Options whose later values cost more, e.g. 512 GB or 250 ml.
const PRICE_STEP: Partial<Record<SampleKind, number>> = {
  storage: 0.2,
  volume: 0.45,
  format: 0.4,
  size: 0.25,
};

export const SAMPLE_SHOPS: SampleShop[] = [
  {
    name: "Nordlicht Apparel",
    city: "Hamburg",
    zip: "20095",
    products: [
      [
        "Organic Cotton T-Shirt",
        "clothing",
        2490,
        "apparel",
        { Material: "Organic cotton", Fit: "Regular" },
      ],
      [
        "Linen Summer Shirt",
        "clothing",
        4990,
        "apparel",
        { Material: "Linen", Fit: "Relaxed" },
      ],
      [
        "Merino Crew Sweater",
        "clothing",
        8990,
        "apparel",
        { Material: "Merino wool", "Care instructions": "Hand wash" },
      ],
      [
        "Fleece Zip Hoodie",
        "clothing",
        5990,
        "apparel",
        { Material: "Recycled polyester", Fit: "Regular" },
      ],
      [
        "Slim Chino Trousers",
        "clothing",
        5490,
        "apparel",
        { Material: "Cotton twill", Fit: "Slim" },
      ],
      [
        "Waterproof Rain Jacket",
        "clothing",
        11990,
        "apparel",
        { Material: "Nylon", Fit: "Regular" },
      ],
      ["Ribbed Beanie", "clothing", 1990, "color", { Material: "Wool blend" }],
      ["Canvas Tote Bag", "clothing", 1490, "color", { Material: "Canvas" }],
    ],
  },
  {
    name: "Atelier Morgenrot",
    city: "Leipzig",
    zip: "04109",
    products: [
      [
        "Wrap Midi Dress",
        "clothing",
        7990,
        "apparel",
        { Material: "Viscose", Fit: "Regular" },
      ],
      [
        "Pleated Skirt",
        "clothing",
        5490,
        "apparel",
        { Material: "Recycled polyester" },
      ],
      [
        "Silk-Touch Blouse",
        "clothing",
        4790,
        "apparel",
        { Material: "Viscose satin" },
      ],
      [
        "Wide-Leg Trousers",
        "clothing",
        6490,
        "apparel",
        { Material: "Tencel", Fit: "Wide" },
      ],
      [
        "Knitted Cardigan",
        "clothing",
        6990,
        "apparel",
        { Material: "Cotton blend" },
      ],
      [
        "Wool Coat",
        "clothing",
        18990,
        "apparel",
        { Material: "Wool blend", Fit: "Regular" },
      ],
      ["Patterned Scarf", "clothing", 2990, "color", { Material: "Modal" }],
      ["Leather Belt", "clothing", 3490, "size", { Material: "Leather" }],
    ],
  },
  {
    name: "Sohle & Schritt",
    city: "Nuremberg",
    zip: "90402",
    products: [
      [
        "Everyday Leather Sneaker",
        "shoes",
        8990,
        "shoes",
        { "Upper material": "Leather", Sole: "Rubber" },
      ],
      [
        "Lightweight Running Shoe",
        "shoes",
        10990,
        "shoes",
        { "Upper material": "Mesh", Sole: "EVA foam" },
      ],
      [
        "Suede Chelsea Boot",
        "shoes",
        13990,
        "shoes",
        { "Upper material": "Suede", Sole: "Rubber" },
      ],
      [
        "Waterproof Hiking Boot",
        "shoes",
        15990,
        "shoes",
        { "Upper material": "Nubuck", Sole: "Lugged rubber" },
      ],
      [
        "Canvas Slip-On",
        "shoes",
        4490,
        "shoes",
        { "Upper material": "Canvas", Sole: "Rubber" },
      ],
      [
        "Cork Footbed Sandal",
        "shoes",
        5990,
        "shoes",
        { "Upper material": "Leather", Sole: "Cork" },
      ],
      [
        "Felt House Slipper",
        "shoes",
        3490,
        "shoes",
        { "Upper material": "Wool felt", Sole: "Felt" },
      ],
      [
        "Classic Derby Shoe",
        "shoes",
        12990,
        "shoes",
        { "Upper material": "Leather", Sole: "Leather" },
      ],
    ],
  },
  {
    name: "Pixelwerk Electronics",
    city: "Munich",
    zip: "80331",
    products: [
      [
        "PW-10 Smartphone",
        "electronics",
        49900,
        "storage",
        { Model: "PW-10", Warranty: "2 years", Connectivity: "5G" },
      ],
      [
        "PW Tab 11 Tablet",
        "electronics",
        37900,
        "storage",
        { Model: "Tab 11", Warranty: "2 years" },
      ],
      [
        "Portable SSD Drive",
        "electronics",
        7990,
        "storage",
        { Connectivity: "USB-C", Warranty: "3 years" },
      ],
      [
        "Mechanical Keyboard",
        "electronics",
        8990,
        "color",
        { Connectivity: "USB-C, Bluetooth" },
      ],
      [
        "Ergonomic Wireless Mouse",
        "electronics",
        3990,
        "color",
        { Connectivity: "Bluetooth" },
      ],
      [
        "27-Inch Office Monitor",
        "electronics",
        22900,
        "none",
        { Connectivity: "HDMI, USB-C", Warranty: "3 years" },
      ],
      [
        "65 W USB-C Charger",
        "electronics",
        3490,
        "none",
        { Connectivity: "USB-C" },
      ],
      [
        "Full HD Webcam",
        "electronics",
        5490,
        "none",
        { Connectivity: "USB-A" },
      ],
    ],
  },
  {
    name: "Klangraum Audio",
    city: "Cologne",
    zip: "50667",
    products: [
      [
        "Noise-Cancelling Headphones",
        "electronics",
        17900,
        "color",
        { Connectivity: "Bluetooth", Warranty: "2 years" },
      ],
      [
        "True Wireless Earbuds",
        "electronics",
        8990,
        "color",
        { Connectivity: "Bluetooth" },
      ],
      [
        "Portable Bluetooth Speaker",
        "electronics",
        6990,
        "color",
        { Connectivity: "Bluetooth" },
      ],
      [
        "Compact Soundbar",
        "electronics",
        14900,
        "none",
        { Connectivity: "HDMI, Bluetooth" },
      ],
      [
        "Bookshelf Speaker Pair",
        "electronics",
        19900,
        "none",
        { Connectivity: "Speaker cable" },
      ],
      [
        "Belt-Drive Turntable",
        "electronics",
        22900,
        "none",
        { Connectivity: "RCA" },
      ],
      [
        "USB Podcast Microphone",
        "electronics",
        9990,
        "none",
        { Connectivity: "USB-C" },
      ],
      [
        "DAB+ Kitchen Radio",
        "electronics",
        7490,
        "color",
        { Connectivity: "DAB+, FM" },
      ],
    ],
  },
  {
    name: "Küchenglück",
    city: "Freiburg",
    zip: "79098",
    products: [
      [
        "Stoneware Dinner Plate",
        "home-kitchen",
        1690,
        "size",
        { Material: "Stoneware", "Dishwasher safe": "Yes" },
      ],
      [
        "Cast Iron Casserole",
        "home-kitchen",
        8990,
        "size",
        { Material: "Cast iron", "Dishwasher safe": "No" },
      ],
      [
        "Chef's Knife 20 cm",
        "home-kitchen",
        6490,
        "none",
        { Material: "Stainless steel", "Dishwasher safe": "No" },
      ],
      [
        "Oak Cutting Board",
        "home-kitchen",
        3490,
        "size",
        { Material: "Oak", "Dishwasher safe": "No" },
      ],
      [
        "Pour-Over Coffee Set",
        "home-kitchen",
        3990,
        "none",
        { Material: "Glass", Capacity: "600 ml" },
      ],
      [
        "Glass Storage Jar",
        "home-kitchen",
        990,
        "size",
        { Material: "Glass", "Dishwasher safe": "Yes" },
      ],
      [
        "Enamel Kettle",
        "home-kitchen",
        4490,
        "color",
        { Material: "Enamelled steel", Capacity: "1.8 l" },
      ],
      [
        "Linen Tea Towel Set",
        "home-kitchen",
        1890,
        "color",
        { Material: "Linen" },
      ],
    ],
  },
  {
    name: "Wohnfein Interiors",
    city: "Dresden",
    zip: "01067",
    products: [
      [
        "Dimmable Table Lamp",
        "home-kitchen",
        5990,
        "color",
        { Material: "Powder-coated steel" },
      ],
      [
        "Wool Throw Blanket",
        "home-kitchen",
        7990,
        "color",
        { Material: "Wool" },
      ],
      [
        "Velvet Cushion Cover",
        "home-kitchen",
        1990,
        "color",
        { Material: "Cotton velvet" },
      ],
      [
        "Ceramic Flower Vase",
        "home-kitchen",
        2990,
        "size",
        { Material: "Ceramic" },
      ],
      [
        "Round Wall Mirror",
        "home-kitchen",
        8990,
        "size",
        { Material: "Glass, metal frame" },
      ],
      [
        "Woven Storage Basket",
        "home-kitchen",
        2490,
        "size",
        { Material: "Seagrass" },
      ],
      ["Soy Wax Candle", "home-kitchen", 1690, "none", { Material: "Soy wax" }],
      [
        "Silent Wall Clock",
        "home-kitchen",
        3490,
        "none",
        { Material: "Beech wood" },
      ],
    ],
  },
  {
    name: "Buchhandlung Lesezeit",
    city: "Heidelberg",
    zip: "69117",
    products: [
      [
        "The Quiet Harbour (Novel)",
        "books-stationery",
        1290,
        "format",
        { Author: "Mara Lindqvist", Language: "English", Pages: "312" },
      ],
      [
        "Letters from the Alps (Novel)",
        "books-stationery",
        1390,
        "format",
        { Author: "Jonas Feldner", Language: "English", Pages: "288" },
      ],
      [
        "Weeknight Vegetarian (Cookbook)",
        "books-stationery",
        1990,
        "format",
        { Author: "Selin Aydan", Language: "English", Pages: "224" },
      ],
      [
        "Foundations of Data Modelling",
        "books-stationery",
        3490,
        "format",
        { Author: "R. T. Okafor", Language: "English", Pages: "456" },
      ],
      [
        "Dotted Notebook A5",
        "books-stationery",
        1190,
        "color",
        { Pages: "192" },
      ],
      [
        "Weekly Desk Planner",
        "books-stationery",
        1490,
        "none",
        { Language: "English" },
      ],
      [
        "Brass Fountain Pen",
        "books-stationery",
        3990,
        "none",
        { Material: "Brass" },
      ],
      [
        "Watercolour Set, 24 Pans",
        "books-stationery",
        2790,
        "none",
        { Contents: "24 pans, 1 brush" },
      ],
    ],
  },
  {
    name: "Gipfelstürmer Outdoor",
    city: "Garmisch",
    zip: "82467",
    products: [
      [
        "Ultralight Two-Person Tent",
        "sports-outdoors",
        24900,
        "color",
        { Sport: "Trekking", Material: "Ripstop nylon" },
      ],
      [
        "35 L Trekking Backpack",
        "sports-outdoors",
        11990,
        "color",
        { Sport: "Hiking", Material: "Recycled nylon" },
      ],
      [
        "Three-Season Sleeping Bag",
        "sports-outdoors",
        12990,
        "size",
        { Sport: "Camping" },
      ],
      [
        "Folding Trekking Poles",
        "sports-outdoors",
        6990,
        "none",
        { Sport: "Hiking", Material: "Aluminium" },
      ],
      [
        "Insulated Steel Bottle",
        "sports-outdoors",
        2790,
        "color",
        { Material: "Stainless steel" },
      ],
      [
        "Rechargeable Headlamp",
        "sports-outdoors",
        3990,
        "none",
        { Sport: "Hiking" },
      ],
      [
        "Compact Camping Stove",
        "sports-outdoors",
        4990,
        "none",
        { Sport: "Camping" },
      ],
      [
        "Softshell Hiking Jacket",
        "sports-outdoors",
        9990,
        "apparel",
        { Sport: "Hiking", Material: "Softshell" },
      ],
    ],
  },
  {
    name: "Fit & Flow Studio",
    city: "Berlin",
    zip: "10115",
    products: [
      [
        "Natural Rubber Yoga Mat",
        "sports-outdoors",
        5990,
        "color",
        { Sport: "Yoga", Material: "Natural rubber" },
      ],
      [
        "Cork Yoga Block",
        "sports-outdoors",
        1490,
        "none",
        { Sport: "Yoga", Material: "Cork" },
      ],
      [
        "Resistance Band Set",
        "sports-outdoors",
        1990,
        "none",
        { Sport: "Fitness", Material: "Latex" },
      ],
      [
        "Adjustable Dumbbell",
        "sports-outdoors",
        12990,
        "none",
        { Sport: "Strength training" },
      ],
      [
        "Foam Massage Roller",
        "sports-outdoors",
        2490,
        "color",
        { Sport: "Recovery" },
      ],
      [
        "Speed Skipping Rope",
        "sports-outdoors",
        1290,
        "color",
        { Sport: "Cardio" },
      ],
      [
        "High-Waist Training Leggings",
        "sports-outdoors",
        4490,
        "apparel",
        { Sport: "Fitness" },
      ],
      [
        "Breathable Training Top",
        "sports-outdoors",
        2990,
        "apparel",
        { Sport: "Fitness" },
      ],
    ],
  },
  {
    name: "Kräuterhof Naturkosmetik",
    city: "Bamberg",
    zip: "96047",
    products: [
      [
        "Aloe Face Cream",
        "beauty-personal-care",
        1690,
        "volume",
        { "Skin type": "All skin types" },
      ],
      [
        "Rosehip Facial Oil",
        "beauty-personal-care",
        1990,
        "volume",
        { "Skin type": "Dry" },
      ],
      [
        "Gentle Cleansing Gel",
        "beauty-personal-care",
        1190,
        "volume",
        { "Skin type": "Sensitive" },
      ],
      [
        "Lavender Body Lotion",
        "beauty-personal-care",
        1290,
        "volume",
        { "Skin type": "Normal" },
      ],
      [
        "Oat Milk Shampoo",
        "beauty-personal-care",
        990,
        "volume",
        { Ingredients: "Oat extract, aloe" },
      ],
      [
        "Olive Oil Hand Soap",
        "beauty-personal-care",
        690,
        "none",
        { Ingredients: "Olive oil" },
      ],
      [
        "Bamboo Toothbrush Set",
        "beauty-personal-care",
        890,
        "none",
        { Material: "Bamboo" },
      ],
      [
        "Natural Bristle Hairbrush",
        "beauty-personal-care",
        2290,
        "none",
        { Material: "Beech wood" },
      ],
    ],
  },
  {
    name: "Spielkiste Holzspielzeug",
    city: "Erfurt",
    zip: "99084",
    products: [
      [
        "Wooden Building Blocks",
        "toys-games",
        3490,
        "none",
        { "Age range": "2+" },
      ],
      [
        "Pull-Along Wooden Duck",
        "toys-games",
        1990,
        "color",
        { "Age range": "1+" },
      ],
      [
        "500-Piece Forest Puzzle",
        "toys-games",
        1490,
        "none",
        { "Age range": "10+" },
      ],
      [
        "Harvest Valley Board Game",
        "toys-games",
        3290,
        "none",
        { "Age range": "8+", "Number of players": "2-4" },
      ],
      [
        "Animal Memory Game",
        "toys-games",
        1290,
        "none",
        { "Age range": "4+", "Number of players": "2-6" },
      ],
      ["Plush Fox", "toys-games", 2190, "size", { "Age range": "0+" }],
      ["Wooden Train Set", "toys-games", 4990, "none", { "Age range": "3+" }],
      [
        "Marble Run Starter Kit",
        "toys-games",
        3990,
        "none",
        { "Age range": "5+" },
      ],
    ],
  },
];

/** Sign-in e-mail of a sample shop's owner (`example.test` never receives mail). */
export const sampleSellerEmail = (index: number) =>
  `seed-seller-${String(index + 1).padStart(2, "0")}@example.test`;

/** The createOffer input of one sample product. `stockOf` is called once per item. */
export function sampleOfferInput(
  shop: SampleShop,
  [name, categorySlug, price, kind, attributes]: SampleProduct,
  imageKeys: string[],
  stockOf: () => number,
): CreateOfferInput {
  const options = OPTIONS[kind];
  const names = options.map((option) => option.name);
  const step = PRICE_STEP[kind] ?? 0;
  const variations = combinations(options).map((combo) => {
    const level = options[0].values.indexOf(combo[names[0]]);
    return {
      label: labelOf(combo, names),
      options: combo,
      // Keep prices ending in 90 cents.
      priceMinor: Math.round((price * (1 + step * level)) / 100) * 100 - 10,
      stock: stockOf(),
      imageKeys: [],
    };
  });
  return {
    name,
    description: `${name} from ${shop.name}. Sample product for development and testing.`,
    categorySlug,
    attributes,
    imageKeys,
    variations,
    ...(variations.length ? {} : { priceMinor: price, stock: stockOf() }),
  };
}

/**
 * Whether a connection string points at this computer. `host` and `hostaddr`
 * parameters override the host in the address, so they are refused.
 */
export function isLocalDatabase(url: string | undefined): boolean {
  if (!url || !URL.canParse(url)) return false;
  const { hostname, searchParams } = new URL(url);
  if (searchParams.has("host") || searchParams.has("hostaddr")) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}
