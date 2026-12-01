import "server-only";
import { handleDiscoveryRequest } from "@/features/search-recommendations/server";
import type { ProductCardData } from "@/features/storefront/components/ProductCard";

type SearchItem = {
  productId: string;
  offerId: string;
  name: string;
  category: string;
  imageUrls: string[];
  priceMinor: number;
  availability: "in_stock" | "out_of_stock";
};

/** Public catalog search. Empty q browses active offers. */
export async function searchCatalog(
  query: string,
): Promise<
  | { status: "ok"; items: (ProductCardData & { offerId: string })[] }
  | { status: "error" }
> {
  const params = new URLSearchParams({ q: query, pageSize: "24" });
  const response = await handleDiscoveryRequest(
    "search",
    new Request(`http://localhost/api/v1/search?${params}`),
  );
  if (!response.ok) return { status: "error" };
  const body = (await response.json()) as { data?: { items?: SearchItem[] } };
  const items = body.data?.items;
  if (!Array.isArray(items)) return { status: "error" };
  return {
    status: "ok",
    items: items.map((item) => ({
      offerId: item.offerId,
      productId: item.productId,
      name: item.name,
      category: item.category,
      price: item.priceMinor / 100,
      images: item.imageUrls,
      inStock: item.availability === "in_stock",
    })),
  };
}
