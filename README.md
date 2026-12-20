# Live DDoS Attack Map

A 3D globe showing global DDoS attack shares from [Cloudflare Radar](https://radar.cloudflare.com/).
Radar returns aggregated percentages, not individual attack events.

## Status

Phases 1 to 3 are implemented. A background poller writes snapshots to Redis, the API serves them
from memory, and the browser receives a stream of synthetic attack events. The Radar responses have been checked against the real API.

## Requirements

- Node.js 22.12 or newer
- pnpm 10
- Redis 7. `pnpm dev` starts it with Docker, so Docker must be running.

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
pnpm dev                                     # Redis, web on :3000, api on :3001
```

The API exits at startup if `CLOUDFLARE_API_TOKEN` is missing.

`pnpm --filter @ddos/api probe` saves raw Radar responses to `apps/api/fixtures/`. Run it once to
confirm they match what the normalizer expects. If pair rows ever lack a country, those arcs are
skipped and the API logs `pair rows lack a country`.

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

## Redis

`docker compose up -d redis` starts it on `127.0.0.1:6379`. To use another server, set `REDIS_URL`
and run the two apps with `pnpm --filter @ddos/api dev` and `pnpm --filter @ddos/web dev`.

| Key                                 | Content                                         |
| ----------------------------------- | ----------------------------------------------- |
| `snapshot:{layer}:{range}:latest`   | Current snapshot (JSON)                         |
| `snapshot:{layer}:{range}:previous` | The one before it (JSON)                        |
| `snapshot:{layer}:{range}:hash`     | Hash of pairs and locations, to detect changes  |
| `poller:status`                     | Last run, success, error and failure count      |
| `poller:lock`                       | Held while a poll runs                          |
| `poller:cooldown`                   | Stops a second instance polling in one interval |

Layers are `l3` and `l7`; polled ranges are `1d` and `7d`. The pub/sub channel `snapshot.updated`
receives `{ layer, range, fetchedAt }` only when the data changes. Key names live in
`apps/api/src/redis/redis.keys.ts`.

The poller runs at startup if any `latest` key is missing, then every `POLL_INTERVAL_MS`.

## API

| Route                                 | Result                                                         |
| ------------------------------------- | -------------------------------------------------------------- |
| `GET /api/snapshot?layer=l3&range=1d` | Snapshot with `stale`. 503 `warming_up` before the first poll. |
| `GET /api/health`                     | Redis state, poller status and snapshot ages                   |
| `POST /api/admin/refresh`             | Starts a poll (202). Needs `Authorization: Bearer <token>`.    |

| `GET /api/stream?layer=l3` | Server-sent events, described below |

`range=1h` returns the `1d` snapshot. Admin refresh returns 404 when `ADMIN_TOKEN` is unset.

## How the stream works

Radar gives percentages, not events, so the API invents events that match them. The arcs are a
simulation.

- For each layer, a synthesizer picks origin and target pairs from the `1d` snapshot, in proportion
  to their share. If L7 has no pairs, it combines the top origins and targets.
- Gaps between events are random (a Poisson process averaging `EVENTS_PER_SEC`). Each end of an arc
  is moved by up to 1° so that arcs do not stack.
- When a snapshot changes, the old weights blend into the new ones over 30 seconds.
- Events are sent every 500 ms. They stay in memory and never pass through Redis.

| Message     | Data                                                                       |
| ----------- | -------------------------------------------------------------------------- |
| `hello`     | `{ layer }`, on connect                                                    |
| `attacks`   | Array of `AttackEvent`                                                     |
| `snapshot`  | `{ layer, range, fetchedAt }`: fetch the snapshot again (updated or stale) |
| `heartbeat` | Every 15 seconds                                                           |

The browser closes the stream while its tab is hidden. It assumes a single API instance.

Redis is read at startup, after a reconnect and when `snapshot.updated` arrives. Snapshot, stream and
health requests are answered from memory, so command usage does not grow with viewers. An idle
connection may still send its own keepalive or handshake commands.

## Trying it

```sh
curl "http://localhost:3001/api/snapshot?layer=l3&range=1d"
curl http://localhost:3001/api/health
docker compose exec redis redis-cli --scan --pattern "snapshot:*"
docker compose exec redis redis-cli SUBSCRIBE snapshot.updated
```

## Scripts

`pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format`

## Project structure

```
apps/api         NestJS: Radar client, poller, Redis, HTTP API, probe script
apps/web         Next.js, Tailwind, shadcn-style components, react-globe.gl
packages/shared  TypeScript types shared by both apps
```

Country centroids are generated from the `world-countries` dataset with
`node apps/api/scripts/build-centroids.cjs`.
