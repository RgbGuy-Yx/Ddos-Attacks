# Live DDoS Attack Map

A 3D globe showing global DDoS attack shares from [Cloudflare Radar](https://radar.cloudflare.com/).
Radar returns aggregated percentages, not individual attack events.

## Status

Phase 1 is in progress. The scaffold, Radar client, probe script, geo lookup, `/api/health` and the
web page are in place. `GET /api/snapshot` and its normalizer are **not built yet**: they will be
written from real responses captured by the probe script. Until then the web page shows an error
state.

## Requirements

- Node.js 20.12 or newer
- pnpm 10
- Docker (optional, for the Redis service that Phase 2 will use)

## Cloudflare API token

1. Sign in to the Cloudflare dashboard and open **My Profile > API Tokens**.
2. Select **Create Token**, then **Create Custom Token**.
3. Add the permission **Account > Radar > Read**.
4. Create the token and copy it. It is shown only once.

## Setup

```sh
pnpm install
cp apps/api/.env.example apps/api/.env       # then set CLOUDFLARE_API_TOKEN
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @ddos/api probe                # saves apps/api/fixtures/*.json
pnpm dev                                     # web on :3000, api on :3001
```

The API exits at startup if `CLOUDFLARE_API_TOKEN` is missing.

## Environment variables

| App | Variable               | Default                 | Purpose                              |
| --- | ---------------------- | ----------------------- | ------------------------------------ |
| api | `CLOUDFLARE_API_TOKEN` | required                | Radar access. Server-side only.      |
| api | `PORT`                 | `3001`                  | API port                             |
| api | `WEB_ORIGIN`           | `http://localhost:3000` | Origin allowed by CORS               |
| web | `NEXT_PUBLIC_API_URL`  | `http://localhost:3001` | API base URL, visible to the browser |

## Scripts

`pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format`

## Project structure

```
apps/api         NestJS: config, Radar client, geo lookup, probe script
apps/web         Next.js, Tailwind, shadcn-style components, react-globe.gl
packages/shared  TypeScript types shared by both apps
```

Country centroids are generated from the `world-countries` dataset with
`node apps/api/scripts/build-centroids.cjs`.

Redis is defined in `docker-compose.yml` but unused in Phase 1 (`docker compose up -d`).
