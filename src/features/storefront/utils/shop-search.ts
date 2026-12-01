import type { Product } from "@/features/storefront/types/product";

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

const tokens = (value: string) => normalize(value).match(/[\p{L}\p{N}]+/gu) ?? [];

/** Same term rule as Search: every term must appear in the name, category, seller, or description. */
export function shopSearch(products: readonly Product[], query: string): Product[] {
  const terms = [...new Set(tokens(query))];
  if (terms.length === 0) return [];
  return products.filter((product) => {
    const words = tokens(
      [
        product.name,
        product.category,
        product.sellerName,
        product.summary,
        product.description,
      ].join(" "),
    );
    return terms.every((term) => words.some((word) => word.includes(term)));
  });
}
