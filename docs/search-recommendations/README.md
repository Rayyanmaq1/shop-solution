# Search & Recommendations: start here

Our team owns product search, filters, autocomplete and recommendations for the shop. Other teams use us through a small read-only HTTP API, and AI agents use the same API through an MCP server. The API reads the shared PostgreSQL catalog. Public search needs no login. Moderation search needs `offers:approve`.

## What's where

| You want to…                         | Go to                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------ |
| Call the API                         | [API-CONTRACT.md](API-CONTRACT.md) or the website at `/docs/search-recommendations`        |
| Read the machine-readable contract   | [openapi.yaml](openapi.yaml), served at `/docs/search-recommendations/openapi.yaml` too    |
| Connect an AI agent over MCP         | [tools/search-recommendations-mcp](../../tools/search-recommendations-mcp/README.md)       |
| Read or change the code              | [src/features/search-recommendations](../../src/features/search-recommendations/README.md) |
| Give your AI agent access            | `/docs/search-recommendations/use-with-ai` on the running site                             |
| Deploy the whole app to Vercel       | [exercises/session-5-mcp/DEPLOYMENT.md](exercises/session-5-mcp/DEPLOYMENT.md)             |
| See our session 5 exercise (MCP)     | [exercises/session-5-mcp](exercises/session-5-mcp/README.md)                               |
| See our session 4 exercise (context) | [exercises/session-4-context-package](exercises/session-4-context-package/README.md)       |

## The five operations

All are `GET` and answer `{ "data": … }` on success or `{ "error": { "code", "message" } }` on failure. Add `scope=moderation` to search only when the caller has `offers:approve`.

| Operation        | Path                                  | Example                          |
| ---------------- | ------------------------------------- | -------------------------------- |
| Search           | `/api/v1/search`                      | `?q=wireless&maxPriceMinor=2500` |
| Facets           | `/api/v1/search/facets`               | `?q=wireless`                    |
| Autocomplete     | `/api/v1/search/autocomplete`         | `?q=wire`                        |
| Similar products | `/api/v1/recommendations/similar`     | `?productId=prd_1`               |
| Also bought      | `/api/v1/recommendations/also-bought` | `?productId=prd_1`               |

Prices are euro cents (`2500` = €25). Live ids are the shared catalog ids returned by search. `category` is the category slug.

## Run it locally

```sh
pnpm install --frozen-lockfile
pnpm db:deploy
pnpm dev
curl "http://localhost:3000/api/v1/search?q=wireless"
```

`DATABASE_URL` points at local PostgreSQL or Neon. The search response is empty until an offer is public.

Open http://localhost:3000/docs/search-recommendations for the full reference, examples and a request explorer.

## Keep the contract in sync

`openapi.yaml` is generated from our Zod schemas. After changing a schema or an endpoint description, run `pnpm contract:export` and commit the result. CI runs `pnpm contract:check` and fails if the file is out of date.
