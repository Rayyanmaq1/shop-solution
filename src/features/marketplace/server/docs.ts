import "server-only";

import { stringify } from "yaml";
import { createMarketplaceOpenApi } from "../api/openapi";

type Env = Record<string, string | undefined>;

/** The site address shown in the docs: Vercel's own address when deployed, else localhost. */
export function docsOrigin(env: Env = process.env): string {
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return "http://localhost:3000";
}

// Both files come from the document that tests/contract.test.ts compares with
// api/openapi.yaml. Here the server address is complete, so Postman and client
// generators work without editing it.
export const docsContract = (origin = docsOrigin()) => {
  const document = createMarketplaceOpenApi();
  return {
    ...document,
    servers: document.servers.map((server) => ({
      ...server,
      url: origin + server.url,
    })),
  };
};

export const openApiYamlResponse = () =>
  new Response(stringify(docsContract()), {
    headers: {
      "Content-Type": "application/yaml; charset=utf-8",
      "Content-Disposition": 'inline; filename="marketplace.openapi.yaml"',
    },
  });

export const openApiJsonResponse = () =>
  Response.json(docsContract(), {
    headers: {
      "Content-Disposition": 'attachment; filename="marketplace.openapi.json"',
    },
  });
