# Live DDoS Attack Map

A 3D globe showing global DDoS attack shares from [Cloudflare Radar](https://radar.cloudflare.com/).
Radar returns aggregated percentages, not individual attack events, so the moving arcs are a
simulation built from those percentages.

## Features

- Live arcs and target pulses for L3 (network) and L7 (application) attacks.
- Top 5 origin and target countries, attack vectors (L3) or mitigation products (L7), and a 24-hour
  trend, for the last 1 or 7 days.
- Click a country on the globe or in the panel to show only the arcs to and from it.
- Hover an arc to see its origin, target and share.
- A collapsible side panel on desktop and a bottom sheet on mobile.
- Warming-up, loading, reconnecting, stale and empty states.
- The stream pauses while the tab is hidden.

## Architecture

```mermaid
flowchart LR
  R[Cloudflare Radar] -->|every 10 min| P[Poller]
  P -->|snapshots| U[(Upstash Redis)]
  U -->|startup and updates| M[In-memory cache]
  M --> S[Synthesizer]
  S -->|batches every 500 ms| E[SSE /api/stream]
  E --> G[Globe]
  M -->|/api/snapshot| G
```

## How the live stream works

- **Weighted sampling:** each layer has a synthesizer that picks origin and target pairs from the
  24-hour snapshot, in proportion to their share. If L7 has no pairs, it combines the top origins
  and targets.
- **Random timing:** gaps between events follow an exponential distribution (a Poisson process
  averaging `EVENTS_PER_SEC`). Each end of an arc is moved by up to 1° so arcs do not stack.
- **Cross-fade:** when a snapshot changes, the old weights blend into the new ones over 30 seconds.
- **Delivery:** events are sent every 500 ms. They stay in memory and never pass through Redis.

| Message     | Data                                                                       |
| ----------- | -------------------------------------------------------------------------- |
| `hello`     | `{ layer }`, on connect                                                    |
| `attacks`   | Array of `AttackEvent`                                                     |
| `snapshot`  | `{ layer, range, fetchedAt }`: fetch the snapshot again (updated or stale) |
| `heartbeat` | Every 15 seconds                                                           |

The app assumes a single API instance.

## Local setup

You need Node.js 22.12 or newer, pnpm 10, a Cloudflare API token and a Redis database (Upstash, or
a local one).

1. In the Cloudflare dashboard, open **My Profile > API Tokens** and create a custom token with the
   permission **Account > Radar > Read**.
2. Install and create the env files:

   ```sh
   pnpm install
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env.local
   ```

3. In `apps/api/.env`, set `CLOUDFLARE_API_TOKEN`, and set `REDIS_URL` to your Upstash connection
   string (`rediss://default:<password>@<host>:6379`). The REST URL and token are not used.
4. Run `pnpm dev` and open http://localhost:3000.

For a local Redis instead, run `pnpm redis` (needs Docker) and leave `REDIS_URL` at its default.

## Environment variables

| App | Variable               | Default                  | Purpose                                       |
| --- | ---------------------- | ------------------------ | --------------------------------------------- |
| api | `CLOUDFLARE_API_TOKEN` | required                 | Radar access. Server-side only.               |
| api | `PORT`                 | `3001`                   | API port                                      |
| api | `WEB_ORIGIN`           | `http://localhost:3000`  | Origin allowed by CORS                        |
| api | `REDIS_URL`            | `redis://localhost:6379` | Redis connection                              |
| api | `POLL_INTERVAL_MS`     | `600000`                 | Time between polls (at least 5000)            |
| api | `STALE_AFTER_MS`       | 2 x the interval         | Age after which a snapshot is stale           |
| api | `EVENTS_PER_SEC`       | `5`                      | Synthetic events per second and layer         |
| api | `ADMIN_TOKEN`          | unset                    | Enables admin refresh (16 characters or more) |
| web | `NEXT_PUBLIC_API_URL`  | `http://localhost:3001`  | API base URL, visible to the browser          |

## API

| Route                                 | Result                                                         |
| ------------------------------------- | -------------------------------------------------------------- |
| `GET /api/snapshot?layer=l3&range=1d` | Snapshot with `stale`. 503 `warming_up` before the first poll. |
| `GET /api/stream?layer=l3`            | Server-sent events, described above                            |
| `GET /api/health`                     | Redis state, poller status and snapshot ages                   |
| `POST /api/admin/refresh`             | Starts a poll (202). Needs `Authorization: Bearer <token>`.    |

`range=1h` returns the `1d` snapshot. Admin refresh returns 404 when `ADMIN_TOKEN` is unset.

## Redis

| Key                                 | Content                                         |
| ----------------------------------- | ----------------------------------------------- |
| `snapshot:{layer}:{range}:latest`   | Current snapshot, with vectors and trend        |
| `snapshot:{layer}:{range}:previous` | The one before it                               |
| `snapshot:{layer}:{range}:hash`     | Hash of the data, to detect changes             |
| `poller:status`                     | Last run, success, error and failure count      |
| `poller:lock`                       | Held while a poll runs                          |
| `poller:cooldown`                   | Stops a second instance polling in one interval |

Redis is read at startup, after a reconnect and when `snapshot.updated` arrives. Page requests are
answered from memory, so command usage does not grow with viewers.

## Scripts

`pnpm dev`, `pnpm redis`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format`

Tests use fixtures and mocks, with no Cloudflare or Redis calls. `pnpm --filter @ddos/api probe`
saves raw Radar responses to `apps/api/fixtures/`.

## Project structure

```
apps/api         NestJS: Radar client, poller, Redis, stream, HTTP API
apps/web         Next.js, Tailwind, Aceternity UI globe (three-globe), Recharts, Zustand
packages/shared  TypeScript types shared by both apps
```

`/globe-demo` is a standalone Aceternity UI globe with sample data. It is not part of the attack map.

The country files are generated with `node apps/api/scripts/build-centroids.cjs` and
`node apps/api/scripts/build-outlines.cjs`.

## Data attribution

Attack data: [Cloudflare Radar](https://radar.cloudflare.com/), licensed
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (non-commercial use). Country
outlines: [Natural Earth](https://www.naturalearthdata.com/) via
[world-atlas](https://github.com/topojson/world-atlas).
