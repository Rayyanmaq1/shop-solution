import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { createMarketplaceOpenApi } from "../api/openapi";
import { DocsContent } from "../components/docs/docs-content";
import {
  createOfferExample,
  registerSellerExample,
  updatePriceExample,
} from "../components/docs/examples";
import { apiBase, docPages } from "../docs/navigation";
import {
  createOfferSchema,
  registerSellerSchema,
  updateOfferSchema,
} from "../schemas/marketplace.schema";
import {
  docsContract,
  docsOrigin,
  openApiJsonResponse,
  openApiYamlResponse,
} from "../server/docs";
import { SAMPLE_CATEGORIES, SAMPLE_SHOPS } from "../utils/sample-catalog";

// The /docs/marketplace site: every page has content, its examples are valid,
// and it only names operations that exist in the contract.

const CONTENT = "src/features/marketplace/components/docs/docs-content.tsx";
const contract = createMarketplaceOpenApi();

describe("Marketplace docs", () => {
  it.each(docPages.map((p) => [p.slug || "(overview)", p.slug]))(
    "page %s has content",
    (_label, slug) => {
      expect(DocsContent({ slug })).not.toBeNull();
    },
  );

  it("has unique pages, and an unknown page has no content", () => {
    expect(new Set(docPages.map((p) => p.slug)).size).toBe(docPages.length);
    expect(DocsContent({ slug: "nope" })).toBeNull();
  });

  it("every API page in the menu is an operation in the contract", () => {
    for (const page of docPages.filter((p) => p.path)) {
      expect(contract.paths).toHaveProperty([
        page.path!.replace(apiBase, ""),
        page.method!.toLowerCase(),
      ]);
      expect(page.summary, page.slug).toBeTruthy();
    }
  });

  it("every listed endpoint is in the contract, and links go to real pages", () => {
    const source = readFileSync(CONTENT, "utf8");
    const endpoints = [
      ...source.matchAll(/\["(GET|POST|PATCH)", "(\/[^"]*)"\]/g),
    ];
    expect(endpoints.length).toBeGreaterThan(15);
    for (const [, method, path] of endpoints)
      expect(contract.paths).toHaveProperty([
        path.split("?")[0],
        method.toLowerCase(),
      ]);
    const slugs = docPages.map((p) => p.slug);
    for (const [, slug] of source.matchAll(/<DocLink[^>]*slug="([^"]+)"/g))
      expect(slugs).toContain(slug);
  });

  it("lists only public reads as usable by an agent without sign-in", () => {
    const source = readFileSync(CONTENT, "utf8");
    const page = source
      .split('case "use-with-ai":')[1]
      .split('case "teams":')[0];
    const reads = [...page.matchAll(/\["([A-Z]+)", "(\/[^"]*)"\]/g)];
    expect(reads.length).toBeGreaterThan(0);
    for (const [, method, path] of reads) {
      expect(method).toBe("GET");
      const operations: Record<string, Record<string, unknown>> = JSON.parse(
        JSON.stringify(contract.paths),
      );
      const operation = operations[path].get as {
        security?: object[];
      };
      const security =
        operation.security ??
        (contract as { security?: object[] }).security ??
        [];
      expect(
        security.length === 0 ||
          security.some((option) => Object.keys(option).length === 0),
        path,
      ).toBe(true);
    }
  });

  it("lists every error code of the contract", () => {
    const source = readFileSync(CONTENT, "utf8");
    const codes = JSON.stringify(contract.paths).match(/`[A-Z]+_[A-Z_]+`/g);
    for (const code of new Set(codes))
      expect(source).toContain(code.replaceAll("`", ""));
  });

  it("shows request bodies the API accepts", () => {
    for (const [schema, example] of [
      [registerSellerSchema, registerSellerExample],
      [createOfferSchema, createOfferExample],
      [updateOfferSchema, updatePriceExample],
    ] as const)
      expect(schema.safeParse(example).error).toBeUndefined();
  });

  it("describes the sample data as it is", () => {
    const source = readFileSync(CONTENT, "utf8").replace(/\s+/g, " ");
    const products = SAMPLE_SHOPS.flatMap((shop) => shop.products).length;
    expect(source).toContain(
      `${SAMPLE_SHOPS.length} verified shops and ${products} approved products in ${SAMPLE_CATEGORIES.length} categories`,
    );
  });

  it("serves the contract with the complete server address", async () => {
    expect(docsContract("https://shop.example")).toEqual({
      ...contract,
      servers: [
        expect.objectContaining({ url: `https://shop.example${apiBase}` }),
      ],
    });
    const expected = JSON.parse(JSON.stringify(docsContract()));
    expect(await openApiJsonResponse().json()).toEqual(expected);
    const yaml = openApiYamlResponse();
    expect(yaml.headers.get("content-type")).toContain("application/yaml");
    expect(parse(await yaml.text())).toEqual(expected);
  });

  it("shows the deployed address on Vercel and localhost elsewhere", () => {
    expect(
      docsOrigin({
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: "shop.example",
      }),
    ).toBe("https://shop.example");
    expect(docsOrigin({ VERCEL_URL: "preview.example" })).toBe(
      "https://preview.example",
    );
    expect(docsOrigin({})).toBe("http://localhost:3000");
  });
});
