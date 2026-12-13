# Whim — Go with the moment

[![CI](https://github.com/MuditGupta07/Whim/actions/workflows/ci.yml/badge.svg)](https://github.com/MuditGupta07/Whim/actions/workflows/ci.yml)
[![Live Frontend](https://img.shields.io/badge/Frontend-Vercel-000000?logo=vercel)](https://whim-gules.vercel.app)
[![Live Backend](https://img.shields.io/badge/Backend-Render-46E3B7?logo=render&logoColor=black)](https://whim-api.onrender.com/docs)

**Whim** is a full-stack Event Ticket Booking System built with **FastAPI**, **SQLAlchemy 2.0**, and a **React + Tailwind CSS** Single-Page Application (**AFTERHOURS** theme). It enforces JWT authentication, role-based access control (`user` vs `admin`), atomic SQL seat reservations, and immutable booking price snapshots—verified by **193 automated tests** (125 backend, 68 frontend).

---

### Live Deployment & Sandbox Demo

| Service | URL | Notes |
| :--- | :--- | :--- |
| **Frontend (Vercel)** | [https://whim-gules.vercel.app](https://whim-gules.vercel.app) | React + Vite SPA with `vercel.json` SPA routing |
| **Backend API (Render)** | [https://whim-api.onrender.com](https://whim-api.onrender.com) | FastAPI (`uvicorn --factory`) — free tier may take ~30–50s on first cold start |
| **Swagger / OpenAPI Docs** | [https://whim-api.onrender.com/docs](https://whim-api.onrender.com/docs) | Interactive API explorer |
| **Health Check** | [https://whim-api.onrender.com/api/health](https://whim-api.onrender.com/api/health) | Returns `{"status": "ok"}` |

> **Sandbox Admin Credentials (Evaluation Only):**
> - **Email:** `admin@whim.local`
> - **Password:** `admin@whim07`
>
> **Testing as a Standard User:** Click **Create an account** on the login page (`/register`) to register any new account—public registration always creates a `user` role. Sign in to browse upcoming drops, search/filter events, book tickets, and cancel bookings.
>
> **Render Free-Tier Persistence Note:** The live backend runs on file-backed SQLite (`sqlite:///./whim.db`) on Render's ephemeral container disk. After an idle spin-down or redeploy, the database resets to fresh tables and automatically re-seeds the Admin account above from environment variables.

---

### Features by Role

#### Attendee (`user`)
- **Account & Auth:** Register a new account and sign in with JWT-backed sessions.
- **Discover Events:** Browse all upcoming events with live seat counts, formatted prices (`₹` / `Free`), and deterministic category artwork.
- **Search & Filter:** Filter by event name, venue, category, date range, price range, and upcoming-only toggle (debounced with `AbortController`).
- **Book Tickets:** Select ticket quantity (`1..seats_available`) with exact integer-paise subtotal calculation and live `409` seat-conflict recovery. Book buttons are disabled for sold-out or past events.
- **My Bookings & Cancellation:** View personal ticket history with immutable price snapshots locked at booking time, and cancel confirmed upcoming bookings to return seats immediately.

#### Administrator (`admin`)
- **Admin Studio (`/admin`):** View all events including past and sold-out events (`?include_past=true`) with live summary metrics.
- **Event CRUD:** Create new events, edit event details (without overwriting concurrent seat counts), and delete events (safely blocked with `409` if booking history exists).
- **Capacity Management:** Atomically top up available seats on any event via `POST /api/events/:id/add-seats`.

---

## Screenshots

### Authentication & Event Discovery
| Login Screen | Upcoming Events Dashboard |
| :---: | :---: |
| ![Login Page](docs/screenshots/login%20page.png) | ![Events Dashboard](docs/screenshots/home%20page.png) |

### Search, Booking & Ticket Wallet
| Multi-Filter Search Bar | Ticket Booking Modal |
| :---: | :---: |
| ![Search and Filters](docs/screenshots/search%20bar.png) | ![Ticket Booking Modal](docs/screenshots/ticket%20booking.png) |

| My Bookings (Immutable Price Snapshots) | Admin Studio Dashboard |
| :---: | :---: |
| ![My Bookings](docs/screenshots/bookings%20page.png) | ![Admin Studio](docs/screenshots/admin%20page.png) |

### Admin Event Management
| Create Event Modal | Add Seats (Capacity Boost) |
| :---: | :---: |
| ![Create Event](docs/screenshots/creating%20event.png) | ![Add Seats](docs/screenshots/adding%20seats.png) |

---

## Tech Stack and Why

### Backend
| Technology | Rationale |
| :--- | :--- |
| **FastAPI** | Native Pydantic v2 validation, automatic OpenAPI docs (`/docs`), and built-in Dependency Injection (`Depends`) for clean SOLID boundaries and deterministic test overrides. |
| **SQLAlchemy 2.0 (Sync)** | Parameterized SQL (SQLi-safe), clean Repository abstraction, and sync `def` routes that avoid async SQLite/greenlet pitfalls while staying portable across SQL dialects. |
| **SQLite (File-Backed)** | Zero setup friction for local reviewers, fast isolated `tmp_path` test runs, and 100% dialect parity with the verified 125-test suite. Never uses `:memory:`. |
| **PyJWT + `bcrypt`** | Actively maintained, compatible with Python 3.12+, and avoids deprecated `passlib`/`python-jose`. Configurable `BCRYPT_ROUNDS` (12 prod, 4 tests). |
| **`pytest`, `pytest-cov`, `httpx2`, `ruff`** | Fast Red-Green-Refactor loop (~7.5s full suite), zero-warning Starlette `TestClient`, coverage reporting, and CI-portable linting. |

### Frontend
| Technology | Rationale |
| :--- | :--- |
| **React + Vite (JavaScript)** | Fast HMR and build pipeline tailored for a 5-view SPA under an assessment deadline, keeping modules clean and testable. |
| **Tailwind CSS + `lucide-react`** | Rapid, consistent implementation of the **AFTERHOURS** dark theme (`Space Grotesk` + `Inter`) with crisp inline icons. |
| **React Router + React Context** | Pragmatic route guarding (`ProtectedRoute`, `AdminRoute`) and auth state (`AuthContext`) without unnecessary Redux boilerplate. |
| **Vitest + React Testing Library + ESLint** | Native to Vite; verifies real user-facing behavior (disabled states, role gating, `409` conflict recovery, integer-paise subtotals). |

---

## Architecture

### Backend Layered Design (`Router → Service → Repository`)

```text
HTTP Request (JWT Bearer)
       │
       ▼
┌─────────────────────────────────────────┐
│  API Layer (app/api/)                   │  Thin FastAPI routers, HTTPBearer auth,
│  routes_auth, routes_events,            │  require_admin guard, Pydantic schemas
│  routes_bookings, deps                  │
└──────────────────┬──────────────────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Service Layer (app/services/)          │  Domain rules, injected UTC clock,
│  auth_service, event_service,           │  overflow guards, transaction boundaries
│  booking_service                        │
└──────────────────┬──────────────────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Repository Layer (app/repositories/)   │  Pure SQLAlchemy 2.0 queries, escaped
│  user_repo, event_repo, booking_repo    │  LIKE filters, atomic SQL UPDATEs
└──────────────────┬──────────────────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Database Layer (app/db/)               │  ORM models, CHECK/UNIQUE/RESTRICT
│  models, database, money                │  constraints, SQLite WAL + FK PRAGMAs
└─────────────────────────────────────────┘
```

### Database Schema (3 Tables)
- **`users`** (`1`) ────< (`Many`) **`bookings`**
- **`events`** (`1`) ────< (`Many`) **`bookings`**

| Table | Key Columns & Constraints |
| :--- | :--- |
| **`users`** | `id` (PK), `name`, `email` (`UNIQUE`, lowercased), `password_hash` (`bcrypt`), `role` (`CHECK IN ('user','admin')`), `created_at` (UTC) |
| **`events`** | `id` (PK), `event_code` (`UNIQUE`), `name`, `venue`, `category` (indexed), `event_time` (UTC, indexed), `ticket_price_paise` (`CHECK >= 0`, indexed), `seats_available` (`CHECK >= 0`), `created_at` (UTC) |
| **`bookings`** | `id` (PK), `user_id` (`FK ON DELETE RESTRICT`, indexed), `event_id` (`FK ON DELETE RESTRICT`, indexed), `tickets` (`CHECK >= 1`), `unit_price_paise` (`CHECK >= 0`), `total_price_paise` (`CHECK >= 0`), `booked_at` (UTC), `status` (`CHECK IN ('confirmed','cancelled')`) |

### Repository Structure

```text
Whim/
├── .github/workflows/ci.yml      # Parallel Ubuntu CI (backend pytest/ruff + frontend lint/test/build)
├── backend/
│   ├── app/
│   │   ├── api/                  # deps.py, routes_auth.py, routes_events.py, routes_bookings.py
│   │   ├── core/                 # config.py, clock.py, security.py, exceptions.py
│   │   ├── db/                   # database.py, models.py, money.py
│   │   ├── repositories/         # user_repo.py, event_repo.py, booking_repo.py
│   │   ├── schemas/              # auth.py, event.py, booking.py
│   │   ├── services/             # auth_service.py, event_service.py, booking_service.py
│   │   └── main.py               # create_app() factory, lifespan seeder, /api/health
│   ├── tests/                    # 125 pytest tests (DB, API slices, hardening, concurrency)
│   ├── .env.example              # Safe environment variable template
│   ├── pyproject.toml            # pytest + ruff configuration
│   ├── requirements.txt          # Pinned runtime dependencies
│   └── requirements-dev.txt      # Pinned test & lint dependencies
├── frontend/
│   ├── src/
│   │   ├── components/           # Navbar, MobileNav, HeroSection, SearchFilterBar, EventCard, Modals...
│   │   ├── context/              # AuthContext.jsx
│   │   ├── lib/                  # api.js, format.js, categoryArt.js
│   │   └── pages/                # LoginPage, RegisterPage, EventsPage, MyBookingsPage, AdminDashboardPage
│   ├── .env.example              # VITE_API_BASE_URL template
│   ├── vercel.json               # SPA fallback rewrite (/(.*) -> /index.html)
│   └── package.json
├── contexts/                     # Architecture, spec, tech stack, TDD rules, and build log
├── docs/screenshots/             # UI screenshots embedded in this README
└── prompts/                      # Raw, unedited AI session exports & public share links
```

### API Endpoints

| Method | Path | Access | Success | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | `200` | Service health check |
| `POST` | `/api/auth/register` | Public | `201` | Register a new `user` account |
| `POST` | `/api/auth/login` | Public | `200` | Authenticate and return JWT `access_token` |
| `GET` | `/api/auth/me` | User | `200` | Return current authenticated user profile |
| `POST` | `/api/events` | Admin | `201` | Create a new event |
| `GET` | `/api/events` | User | `200` | List upcoming events (`?include_past=true` optional) |
| `GET` | `/api/events/search` | User | `200` | Filter by `name`, `venue`, `category`, `start_date`, `end_date`, `min_price`, `max_price`, `upcoming_only` |
| `PUT` | `/api/events/{id}` | Admin | `200` | Update event details (`seats_available` forbidden) |
| `DELETE` | `/api/events/{id}` | Admin | `204` | Delete event (`409` if any bookings exist) |
| `POST` | `/api/events/{id}/add-seats` | Admin | `200` | Atomically add seats (`{"seats": 50}`) |
| `POST` | `/api/events/{id}/book` | User | `201` | Atomically book tickets (`{"tickets": 2}`) |
| `GET` | `/api/bookings/me` | User | `200` | List logged-in user's bookings |
| `POST` | `/api/bookings/{id}/cancel` | Owner | `200` | Cancel own upcoming booking & return seats |

---

## Local Setup

### Prerequisites
- **Python 3.12+** (tested on Python 3.12)
- **Node.js 20+** (tested on Node 20 LTS / Node 22)
- **Git**

### 1. Clone the Repository
```bash
git clone https://github.com/MuditGupta07/Whim.git
cd Whim
```

### 2. Backend Setup (`backend/`)
```bash
cd backend
python -m venv .venv

# Activate virtual environment:
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements-dev.txt
cp .env.example .env
```

> **CRITICAL CAVEAT — Replace Placeholder Secrets Before Starting:**
> `backend/app/core/config.py` deliberately **rejects** the placeholder `JWT_SECRET` and `ADMIN_PASSWORD` values from `.env.example` at startup. If you run the server without editing `.env`, startup will fail fast with a `ValueError`.
>
> Generate a strong `JWT_SECRET` with:
> ```bash
> python -c "import secrets; print(secrets.token_hex(32))"
> ```
> Open `backend/.env` and replace both `JWT_SECRET` and `ADMIN_PASSWORD` with your own values (no quotes or trailing spaces).

Start the FastAPI server (the `--factory` flag is required because `create_app()` has no module-level side effect):
```bash
uvicorn app.main:create_app --factory --reload --env-file .env
```
- Backend API: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

**Admin Seeding & User Registration:**
- On startup, the backend creates the SQLite tables (`backend/whim.db`) and idempotently seeds the initial Admin account using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`.
- Public registration (`POST /api/auth/register` or `/register` in the UI) always creates a standard `user` account.

### 3. Frontend Setup (`frontend/`)
Open a second terminal from the repository root:
```bash
cd frontend
npm ci
cp .env.example .env
```
Ensure `frontend/.env` points to your local backend:
```env
VITE_API_BASE_URL=http://localhost:8000
```
Start the Vite dev server:
```bash
npm run dev
```
Open **`http://localhost:5173`** in your browser.

### Environment Variables Reference

| Variable | Scope | Required | Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Backend | No | `sqlite:///./whim.db` | SQLAlchemy database connection URL |
| `JWT_SECRET` | Backend | **Yes** | *(none)* | HS256 signing key (placeholder rejected) |
| `JWT_ALGORITHM` | Backend | No | `HS256` | Whitelisted to `HS256` only |
| `JWT_EXPIRE_MINUTES` | Backend | No | `60` | JWT access token lifetime in minutes |
| `ADMIN_NAME` | Backend | No | `Whim Admin` | Seeded admin display name |
| `ADMIN_EMAIL` | Backend | No | `admin@whim.local` | Seeded admin login email (lowercased) |
| `ADMIN_PASSWORD` | Backend | **Yes** | *(none)* | Seeded admin password (placeholder rejected) |
| `BCRYPT_ROUNDS` | Backend | No | `12` | Password hashing cost (`4..14`; `4` in tests) |
| `CORS_ORIGINS` | Backend | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `VITE_API_BASE_URL` | Frontend | No | `http://localhost:8000` | Backend API base URL (trailing slash stripped) |

---

## Test Report

**Verified on:** December 13, 2026

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Backend Tests & Coverage** | `pytest --cov=app` (in `backend/`) | **125 passed**, `0` warnings, **97% coverage** (813 statements) |
| **Backend Linter** | `ruff check .` (in `backend/`) | **All checks passed** (`0` issues) |
| **Frontend Tests** | `npm test` (in `frontend/`) | **68 passed** across **12 test files** |
| **Frontend Linter** | `npm run lint` (in `frontend/`) | **0 errors, 0 warnings** |
| **Frontend Build** | `npm run build` (in `frontend/`) | **Clean production bundle** (`dist/`) |

### Commands to Reproduce
```bash
# Backend (from backend/ with .venv active)
pytest --cov=app
ruff check .

# Frontend (from frontend/)
npm test
npm run lint
npm run build
```

### What the Test Suites Cover
- **Database Layer:** Minor-unit `Decimal` ↔ `paise` math (rejecting `float`, `bool`, negatives, sub-paise), SQLite `WAL`/`foreign_keys` PRAGMAs on disk files, `UNIQUE`/`CHECK`/`ON DELETE RESTRICT` enforcement.
- **Auth & RBAC:** Registration, duplicate email rejection, `bcrypt` 72-byte bounds, JWT `401` vs Admin `403`, injected-clock token expiration.
- **Events & Search:** Unique `event_code` on `POST` and `PUT`, `PUT` rejecting `seats_available` (`422`), SQL `LIKE` wildcard escaping (`%`, `_`, `\`), inverted date/price range rejection (`400`).
- **Bookings & Concurrency:** Strict integer ticket validation, immutable price snapshots after event price edits, owner-only cancel (`403` even for Admins), 32-bit total-price overflow guard (`422`), and barrier-synchronized `ThreadPoolExecutor` tests proving zero oversell (`1×201, 4×409, 0×500`) and zero double-cancel seat inflation (`1×200, 4×409, 0×500`).
- **Frontend SPA:** Auth flows, route guards, debounced search & filter clearing, disabled `Sold Out`/`Ended` buttons, integer-paise subtotal math, `409` live seat recovery, and Admin CRUD/add-seats/delete-conflict flows.

---

## How the Business Rules Are Enforced

| Business Rule | Enforcement Mechanism |
| :--- | :--- |
| **Unique Event Code** | Database `UNIQUE` constraint on `events.event_code` + service-layer check returning `409 Conflict` on both `POST` and `PUT` (allowing self-update). |
| **Ticket Count Validation** | Pydantic `StrictInt` + explicit `bool` rejection; must be `>= 1`, `<= 1_000_000`, and `<= seats_available`. Invalid requests return `422` or `409` with zero seat mutation. |
| **No Past Events** | Injected UTC clock (`utc_now()`) rejects booking or cancelling when `event_time <= now` (`400`), keeping tests 100% deterministic. |
| **Immutable Booking Snapshot** | `unit_price_paise` and `total_price_paise` are written at booking time; subsequent `PUT /api/events/:id` price edits never alter existing bookings. |
| **Cancellation Rules** | Owner-only (`booking.user_id == current_user.id`, else `403`), pre-start only (`event_time > now`), atomic `WHERE status = 'confirmed'` prevents double-cancel (`409`), and seats return in the same DB transaction. |
| **Atomic Seat Updates** | Booking executes `UPDATE events SET seats_available = seats_available - :n WHERE id = :id AND seats_available >= :n`. Unlike read-then-write, the database evaluates and decrements availability in one atomic operation, preventing overselling under concurrent requests. |

---

## Design Decisions and Trade-offs

1. **Money Stored as Integer `paise` + `Decimal` API Boundary:** Eliminates IEEE-754 floating-point drift in SQL and JSON; the frontend mirrors this by computing booking modal subtotals in integer paise.
2. **No In-Memory Database:** Local development, CI, and `pytest` all use real file-backed SQLite databases (`tmp_path` in tests with explicit `engine.dispose()` for clean Windows file-handle release).
3. **`ON DELETE RESTRICT` on Events with Bookings:** Deleting an event that has *any* booking history (even if all bookings are cancelled) returns `409 Conflict` to preserve audit history. Soft-delete (`deleted_at`) was intentionally deferred as a kata scope cut.
4. **`PUT /api/events/:id` Forbids `seats_available`:** Caught during an audit—allowing a full-form `PUT` to overwrite `seats_available` can clobber concurrent bookings. `EventUpdate` uses `extra="forbid"` and omits `seats_available`; capacity increases go exclusively through atomic `POST /api/events/:id/add-seats`.
5. **32-Bit Total Price Cap (`<= 2_147_483_647` paise / ~₹21.47M):** Enforced in `booking_service.py` (`422`) so extreme ticket/price combinations cannot trigger a 32-bit `INTEGER` overflow on PostgreSQL.
6. **JWT Stored in `localStorage`:** Chosen for simplicity across a separate-origin Vercel + Render SPA (`allow_credentials=False`). Trade-off: `localStorage` is accessible to JavaScript (XSS risk) compared to `HttpOnly` cookies, which would require CSRF protection and same-site cookie configuration.
7. **SQLite on Render Free Tier:** Deployed with file-backed SQLite for zero-code-change parity with the 125-test suite. Trade-off: Render's free container filesystem is ephemeral across restarts; moving to managed PostgreSQL (e.g., Supabase or Neon) requires adding `psycopg[binary]`, setting `DATABASE_URL`, and running the test suite against Postgres.

---

## Assumptions and Known Limitations

### Assumptions
- **Timezone Handling:** All timestamps are stored and serialized in UTC (`Z`); naive inbound datetimes are treated as UTC. Admin `datetime-local` inputs convert explicitly between local browser time and UTC ISO strings.
- **Event Start Boundary:** An event is considered started at its exact start time (`event_time <= now` cannot be booked or cancelled).
- **Strict Owner-Only Cancel:** Admins cannot cancel another user's booking (`403`).
- **`GET /api/events?include_past=true`:** Intentionally available to any authenticated user (used by Admin Studio and optional past-event views).
- **UI Categories:** `Music`, `Comedy`, `Arts & Culture`, `Food & Drink`, `Sports`, and `Workshops` (with deterministic fallback artwork for any custom category string).

### Known Limitations
- **No Pagination:** Event and booking lists return full result sets.
- **No Rate Limiting or Account Lockout:** Auth endpoints do not enforce IP throttling.
- **No Token Refresh or Revocation:** Stateless JWTs expire after `JWT_EXPIRE_MINUTES` (default 60).
- **Price Read-to-Book Window:** If an admin edits an event's price between a user opening the booking modal and clicking Confirm, the booking locks in the server's current price at commit time.
- **SQLite-Only Concurrency Verification:** Multi-thread concurrency tests were verified against file-backed SQLite (WAL mode), not PostgreSQL.
- **Client-Side Button States:** Disabled `Ended` / `Cancel` states in the UI use the browser clock for responsiveness; the FastAPI server remains the source of truth.

---

## TDD Process

Development followed a **Red → Green → Refactor** workflow across three sequential parts (**Part 1: Database → Part 2: Backend API → Part 3: Frontend SPA**), with atomic `test:` (RED) commits followed by `feat:` (GREEN) commits and `Co-authored-by:` trailers on every AI-assisted commit.

**Candid Process Notes:**
- **Slice Granularity:** Part 2 and Part 3 were built in focused feature slices (5 backend slices, 4 frontend slices) rather than single-endpoint micro-commits.
- **Post-Implementation Hardening:** An independent audit after Part 2 surfaced real edge cases (`PUT` seat overwrite, default credentials, `LIKE` wildcards, 32-bit overflow, `ruff` first-party import config), which were resolved in dedicated hardening commits.
- **Intermediate Red Commits:** Three intermediate commits during the backend hardening sprint (`919f6dc`, `3a7dd6e`, `ba79c79`) were pushed with failing tests before `dbfe0ce` wired `bcrypt_rounds` and updated test fixtures.
- **Concurrency Verification:** Multi-thread overbooking and double-cancel tests (Slice 2.5) were added after the atomic SQL implementation as verification tests.

---

## My AI Usage

### Tools Used
- **Google Antigravity:** Primary pair-programming agent inside the workspace for executing one-task-at-a-time TDD slices, running `pytest`/`ruff`/`vitest`/`eslint`, and verifying builds.
- **Google Gemini:** Architecture partner for the 3-part roadmap, `contexts/` specifications, debugging, GitHub Actions CI, deployment configuration, and final documentation.
- **ChatGPT:** Frontend visual direction and UX brainstorming (shaping the **AFTERHOURS** design system).
- **Claude:** Independent evaluator-style code review and live-clone audit of the backend repository.

### How AI Was Used
1. **Planning & Guardrails:** Authored `contexts/` documents defining the 3-table schema, API contracts, and strict one-task-at-a-time TDD rules before writing production code.
2. **Guided TDD Execution:** Generated failing test suites first, verified exact RED failures, then implemented minimal code to reach GREEN—keeping every commit scoped and attributed via `Co-authored-by:` trailers.
3. **Independent Audit:** Ran an evaluator-style review with Claude that caught concrete bugs: stale `PUT` overwriting `seats_available`, default secret fallbacks in `config.py`, unescaped SQL `LIKE` wildcards, 32-bit integer overflow risk, `ruff` import-sorting parity on fresh clones, and the 3 intermediate red commits.

### What I Changed or Rejected from AI Output
- **Rejected weakening a failing test in Slice 3.4:** When `AdminDashboardPage.test.jsx` failed with `Found multiple elements with the text: /Sold Out/i` (because the event title `"Sold Out Warehouse Rave"` matched an unanchored regex), instead of altering production labels or deleting the assertion, I anchored the status-badge regexes (`/^Sold Out$/i`, `/^Upcoming$/i`, `/^Past$|^Ended$/i`) to make the test stricter.
- **Rejected switching to managed Postgres at the last minute:** Kept file-backed SQLite on Render rather than introducing an untested PostgreSQL driver/dialect swap right before submission, documenting the ephemeral-disk trade-off honestly instead.
- **Replaced Windows `.url` shortcuts in `prompts/`:** Converted browser shortcuts into a cross-platform `prompts/share_links.md` while keeping all raw `.jsonl` session exports completely unedited.

### Reflection
AI dramatically accelerated boilerplate, test scaffolding, and UI iteration, but it did **not** replace engineering judgment. The biggest lesson was that **fresh-clone verification and adversarial review catch what local "it works" runs hide**—especially around concurrency, timezone conversions (`IST` ↔ `UTC`), and environment-variable fail-fast behavior.

### Raw Session Evidence
All unedited AI transcripts (`.jsonl`) and public share links (`share_links.md`) are stored in the root-level [`prompts/`](prompts/) directory.

---

## Engineering Docs, CI and Deployment

### Context & Engineering Documents
- [`contexts/project_specification.md`](contexts/project_specification.md) — Assessment requirements summary and completion tracker.
- [`contexts/architecture_and_decisions_log.md`](contexts/architecture_and_decisions_log.md) — Database schema, backend contracts, frontend architecture, and deployment notes.
- [`contexts/tech_stack_and_engineering_approach.md`](contexts/tech_stack_and_engineering_approach.md) — Technology rationales and core engineering principles.
- [`contexts/project_journey_and_build_log.md`](contexts/project_journey_and_build_log.md) — Chronological build log of every slice, bug caught, and fix applied.
- [`contexts/ai_workflow_tdd_kata_rules.md`](contexts/ai_workflow_tdd_kata_rules.md) — Strict TDD, scope, and Git attribution rules used with Antigravity.

### Continuous Integration (GitHub Actions)
[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs two parallel jobs on `ubuntu-latest` for every push and pull request to `main`:
- **`backend`:** Installs `backend/requirements-dev.txt`, runs `ruff check .`, and runs `pytest` (125 tests).
- **`frontend`:** Runs `npm ci`, `npm run lint`, `npm test` (68 tests), and `npm run build`.

### Live Deployment Configuration
- **Backend (Render):** Root Directory `backend`, Build `pip install -r requirements.txt`, Start `uvicorn app.main:create_app --factory --host 0.0.0.0 --port $PORT`, Health Check `/api/health`, `CORS_ORIGINS=https://whim-gules.vercel.app,http://localhost:5173`.
- **Frontend (Vercel):** Root Directory `frontend`, Build `npm run build`, Output `dist`, Environment Variable `VITE_API_BASE_URL=https://whim-api.onrender.com`, SPA fallback rewrite in [`frontend/vercel.json`](frontend/vercel.json) so direct refreshes on `/events`, `/bookings`, and `/admin` never return `404`.