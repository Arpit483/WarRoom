# WarRoom: Real-time Incident Collaboration

When an incident hits, response work often gets scattered across chat threads, documents, and task trackers, making it hard to keep a shared picture of what is happening. WarRoom gives responders a dedicated incident room with a live action board, an event timeline, and member presence, so teams can coordinate investigation and mitigation from one place.

**Live demo:** [war-room-orcin.vercel.app](https://war-room-orcin.vercel.app) | **API:** [health endpoint](https://warroom-fh8g.onrender.com/api/health)  
**Demo login:** `demo1@warroom.dev` / `Demo@1234` (open a second window as `demo2@warroom.dev`)  
> The backend is on a free tier; the first request may take up to a minute.

## Features

- JWT-backed registration and login with bcrypt password hashing.
- Create incidents with severity, environment, and status; invite existing users by email.
- Three-column task board: investigating, mitigating, and resolved.
- Optimistic task moves with version conflict handling and rollback.
- Append-only event timeline for incident, membership, and task actions.
- Live room notifications and per-user presence across multiple browser tabs.
- Reconnect replay for recent timeline events.
- Owner controls for incident status and member management.

## Tech stack

| Area | Technologies |
| --- | --- |
| Backend | Node.js ES modules, Express, Mongoose, MongoDB, Socket.io, JWT, bcryptjs, Zod |
| Frontend | React, Vite, React Router, Zustand, socket.io-client, plain CSS |
| Tests | Jest, Supertest, socket.io-client, mongodb-memory-server |
| Database | MongoDB Atlas in production; local MongoDB for development |

## Architecture

REST is the only write path. The API authenticates and validates commands, persists the domain change, then appends an `Event` and emits Socket.io notifications; sockets cannot modify application data. The main MongoDB collections are `users`, `incidents`, `tasks`, and `events`.

```text
client/                         server/
  src/pages/                      src/config/
  src/components/                 src/controllers/
  src/store/                      src/middleware/
  src/services/                   src/models/
  src/hooks/                      src/routes/
                                  src/scripts/
                                  src/sockets/
                                  src/utils/

React client ── REST commands ──> Express ──> MongoDB
      ▲                              │
      └──── Socket.io events ────────┘
```

## Realtime design

- REST is the single source of truth for writes; Socket.io broadcasts only after successful persistence.
- Tasks carry a `version`. Updates include the current version; stale writes receive `409` with the latest task.
- The client moves tasks optimistically, adopts canonical server updates, and rolls back or reconciles on failure.
- Presence tracks a user’s active sockets per incident, so a user remains online until their last tab disconnects.
- Reconnecting clients join with `afterEventId` and receive newer timeline events, oldest first, capped at 200.

## API and socket events

All `/api/incidents` endpoints require `Authorization: Bearer <JWT>`. Incident members can read and manage tasks; incident owners can edit incident details and manage membership.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register and receive a JWT |
| `POST` | `/api/auth/login` | Log in and receive a JWT |
| `GET` | `/api/auth/me` | Get the authenticated user |
| `GET` | `/api/health` | Report process uptime and MongoDB state |
| `POST` | `/api/incidents` | Create an incident |
| `GET` | `/api/incidents` | List incidents for the current user |
| `GET` | `/api/incidents/:id` | Read an incident |
| `PATCH` | `/api/incidents/:id` | Owner updates title, severity, environment, or status |
| `POST` | `/api/incidents/:id/members` | Owner adds an existing user by email |
| `DELETE` | `/api/incidents/:id/members/:userId` | Owner removes a member |
| `GET` | `/api/incidents/:id/tasks` | List active tasks |
| `POST` | `/api/incidents/:id/tasks` | Create a task |
| `PATCH` | `/api/incidents/:id/tasks/:taskId` | Update a task with `{ "version": 1, ...changes }` |
| `DELETE` | `/api/incidents/:id/tasks/:taskId` | Archive a task |
| `GET` | `/api/incidents/:id/events?cursor=&limit=` | Read timeline events newest first |

| Direction | Socket event | Payload / acknowledgement |
| --- | --- | --- |
| Client → server | `incident:join` | `{ incidentId, afterEventId? }`; ack `{ ok, onlineMembers, missedEvents }` or `{ ok: false, error }` |
| Client → server | `incident:leave` | `{ incidentId }`; ack `{ ok: true }` |
| Server → room | `task:created` | `{ task }` |
| Server → room | `task:updated` | `{ task }` |
| Server → room | `task:archived` | `{ taskId, version }` |
| Server → room | `event:created` | `{ event }` |
| Server → room | `presence:changed` | `{ userId, online }` |

Socket connections authenticate with the JWT passed in `socket.handshake.auth.token`. Clients must join an incident room before receiving its broadcasts.

## Setup and installation

Prerequisites: Node.js (ES modules support), npm, and MongoDB (local or Atlas).

```sh
git clone <repository-url>
cd WarRoom
```

Create `server/.env` from `server/.env.example` and set `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL`. Create `client/.env` from `client/.env.example`; set `VITE_API_URL` to the backend API base URL (for local development, `http://localhost:5000/api`) and `VITE_SOCKET_URL` to the backend origin (`http://localhost:5000`). Keep secrets out of source control.

Install dependencies separately in both projects:

```sh
cd server
npm install
cd ../client
npm install
```

For Atlas, use the connection string from your Atlas cluster and allow the server's IP address in Atlas Network Access. The local development URI in the example is `mongodb://127.0.0.1:27017/warroom`.

## Running the app

Start the backend and frontend in separate terminals:

```sh
cd server
npm run dev
```

```sh
cd client
npm run dev
```

The Vite development server prints the local client URL. To create or refresh demo data in the configured database:

```sh
cd server
npm run seed
```

The seed command preserves existing records by default. `npm run seed -- --reset` removes the seeded demo incident and users before recreating them.

## Testing

Run backend tests from `server/`:

```sh
npm test
```

Jest tests cover auth registration/login and validation, health reporting, rate limits, incident membership, task version conflicts and archival, event creation, and Socket.io authentication, presence, room broadcasts, removal, and replay. Socket and API integration tests use `mongodb-memory-server`; its MongoDB binary may need to be downloaded on first run.

Build-check the client from `client/`:

```sh
npm run build
```

## Known limitations

- Presence is held in memory on a single server instance; multiple instances require a shared Socket.io adapter and presence coordination (for example, Redis).
- Domain changes and their event documents are not transactional, so an event write may fail after the primary write succeeds.
- Socket reconnect replay is capped at 200 events; older history is available through the paginated REST timeline.
- The hosted backend may have free-tier cold starts. Atlas Network Access must allow the demo server's IP.
- The board uses buttons rather than drag-and-drop.
- Members are added by email for existing users; there are no invite tokens or invitation emails.
- Only owner and member roles are supported.
- There are no idempotency keys or per-incident event sequence numbers.

## AI development experience (Code0)

I used Code0 inside VS Code for planning, implementation, debugging, and testing. I reviewed every generated file, ran the tests, and verified behavior manually before committing.

### Design review and scope control

**What I asked:** Review my WarRoom plan and propose schemas, endpoints, and socket events.  
**How Code0 helped:** It proposed a fuller design with transactions, invite tokens, idempotency keys, and sequence numbers.  
**What I verified myself:** I judged what fit the 72-hour limit and deliberately cut transactions, invites, idempotency keys, and extra roles; these are listed under Known limitations.  
**Outcome:** A smaller design with a single REST write path.

### Backend scaffold

**What I asked:** Set up Express, MongoDB connection, central error handler, health route, and a Socket.io placeholder.  
**How Code0 helped:** It generated the structure and files from an approved plan.  
**What I verified myself:** I ran `npm test`, hit `/api/health`, and broke the Mongo URI on purpose to confirm the server logs the failure and does not start.  
**Outcome:** A testable app/server split.

### Task version-conflict handling

**What I asked:** Implement task updates that apply only when the client's version matches, returning 409 with the latest task otherwise; and auto-unassign tasks when a member is removed, bumping versions.  
**How Code0 helped:** It wrote the atomic `findOneAndUpdate` filter with `$inc` version and the related tests.  
**What I verified myself:** I tested a stale version returns 409 with the latest task, and checked conflicts in two browser windows.  
**Outcome:** Safe concurrent edits with client rollback.

### Socket.io layer and presence

**What I asked:** JWT handshake auth, membership-checked room join, broadcasts after successful REST writes, per-user presence, and replay with `afterEventId`.  
**How Code0 helped:** It generated the handlers, presence tracking, and `socket.io-client` tests.  
**What I verified myself:** I tested non-members are rejected, two sockets keep a user online until the last disconnects, and removed members stop receiving events.  
**Outcome:** Live sync with reconnect catch-up.

### Production debugging

**What I asked:** Help diagnose deployment failures.  
**How Code0 helped:** It pointed to causes for the SRV DNS lookup failure, CORS origin mismatch, SPA 404 on Vercel, and the `express-rate-limit` X-Forwarded-For warning.  
**What I verified myself:** I confirmed each with `nslookup`, request header checks, and Render logs before changing settings; I set `trust proxy` to 1.  
**Outcome:** Working deployment on Vercel, Render, and Atlas.
