# Smart City Service Request Platform

A platform where citizens report municipal problems (electricity, roads,
traffic, waste...) and staff track them through to resolution. Built on
three databases used for what they're each good at:

| Database | Role |
|---|---|
| **MongoDB** | Source of truth — citizens, admins, service requests |
| **Redis** | Cache layer for hot read endpoints (`/citizens`, `/requests`) |
| **Neo4j** | Relationship queries — department workload, area hotspots, "who else nearby reported this" |

## What changed from the original version

The earlier version had the three databases largely disconnected. This
pass fixes that plus adds real authentication and a redesigned frontend:

- **Neo4j is now synced live.** `services/graphSync.js` is called from
  every route that creates/updates/deletes a citizen or request, right
  after the MongoDB write succeeds. `mongoToGraph.js` still exists but is
  now just a manual backfill/rebuild tool (`npm run sync-graph`), not the
  only way data ever reached the graph.
- **Neo4j is actually queried**, not just written to. See
  `routes/graphRoutes.js` and the "Graph Insights" section on the
  Analytics page: department workload, area/category hotspots, and
  related-reporters lookups — traversals MongoDB aggregation can't do
  cleanly.
- **Real authentication.** Passwords are hashed with bcrypt, sessions are
  JWTs. Admin accounts are seeded server-side (`seed.js`), not a hardcoded
  `admin/admin123` check that lived in the frontend before. Citizen
  identity for a submitted request now comes from their verified JWT, not
  a free-text name field.
- **Redis hardened.** Cache calls are wrapped so a Redis outage no longer
  crashes a request — it just falls through to MongoDB. Citizens cache now
  has a TTL like requests already did.
- **Config moved to `.env`** (`.env.example` provided) — no more
  hardcoded connection strings or the Neo4j password sitting in a `.js`
  file.
- **`docker-compose.yml`** now includes Neo4j (it only had Mongo + Redis
  before).
- **Frontend rebuilt**: shared logic lives in `public/js/app.js` (it was
  an empty file before) instead of being duplicated inline across every
  HTML page. New visual identity, a citizen-facing request history view,
  and status now updates via a dropdown instead of a single "Resolve"
  button.

## Project structure

```
config/          mongodb.js, redis.js, neo4j.js — connection setup
middleware/      auth.js — JWT verification + role guards
models/          Citizen, Admin, ServiceRequest (Mongoose schemas)
services/        graphSync.js — keeps Neo4j in sync with MongoDB writes
routes/          authRoutes, citizenRoutes, serviceRequestRoutes, graphRoutes
public/          static frontend (html/css/js)
seed.js          demo data + seeds the admin account from .env
mongoToGraph.js  manual full rebuild of the Neo4j graph from MongoDB
```

## Setup

### 1. Start the databases

```bash
docker-compose up -d
```

This starts MongoDB (`27017`), Redis (`6379`), and Neo4j (`7687` bolt,
`7474` browser UI).

> If you change `NEO4J_AUTH` in `docker-compose.yml`, update
> `NEO4J_PASSWORD` in `.env` to match.

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set real values for `JWT_SECRET`, `NEO4J_PASSWORD`,
`SEED_ADMIN_USERNAME`, and `SEED_ADMIN_PASSWORD`.

### 3. Install dependencies

```bash
npm install
```

### 4. Seed demo data (optional but recommended)

```bash
npm run seed
```

This creates the admin account from your `.env`, plus 100 demo citizens
(login with any `citizen1@example.com` ... `citizen100@example.com`,
password `password123`) each with one service request.

### 5. Sync the graph database

```bash
npm run sync-graph
```

Rebuilds Neo4j from what's currently in MongoDB. Only needed once after
seeding, or if Neo4j was offline for a while and drifted out of sync —
normal usage keeps it live automatically.

### 6. Run the server

```bash
npm start          # plain
npm run dev         # auto-restarts on file changes
```

Visit `http://localhost:3000`.

## Login

- **Citizens**: register at `/register.html`, or use a seeded demo
  account (see step 4 above).
- **Staff**: use the `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` you set
  in `.env`, on the "Municipal Staff" tab of the login page.

## API overview

| Method | Route | Access |
|---|---|---|
| POST | `/auth/register` | Public — citizen signup |
| POST | `/auth/login` | Public — citizen login |
| POST | `/auth/admin/login` | Public — staff login |
| GET | `/citizens` | Admin |
| PUT/DELETE | `/citizens/:id` | Admin |
| POST | `/requests/add` | Citizen |
| GET | `/requests/my` | Citizen (own requests only) |
| GET | `/requests` | Admin |
| PUT | `/requests/update/:id` | Admin |
| DELETE | `/requests/delete/:id` | Admin |
| GET | `/requests/analytics/*` | Admin — MongoDB aggregations |
| GET | `/graph/department-load` | Admin — Neo4j |
| GET | `/graph/area-hotspots` | Admin — Neo4j |
| GET | `/graph/related-reporters/:requestId` | Admin — Neo4j |

## Notes / next steps worth considering

- Currently there's no password-reset flow or email verification.
- JWTs are stored in `localStorage` for simplicity; an httpOnly cookie
  would be more resistant to XSS if you productionize this further.
- Rate limiting on `/auth/*` would be worth adding before any public
  deployment.
