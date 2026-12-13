# Project Journey & Complete Engineering Build Log

> **Purpose of This File:** A chronological, plain-language record of how **Whim** was designed, built, debugged, verified, and deployed across all three parts (**Part 1: Database** → **Part 2: Backend API** → **Part 3: Frontend SPA, CI & Deployment**). It preserves every step, architectural decision, issue caught, fix applied, and subtle safeguard for `README.md` (`My AI Usage`) and technical interviews.

---

## Master Roadmap & Status Overview

| Part | Scope | Status | Key Deliverables |
| :--- | :--- | :--- | :--- |
| **Part 1** | **Database Layer** | **Completed & Verified** | `backend/` scaffold, `money.py`, `database.py`, `models.py`, 3 test suites (`pytest` + `ruff` clean) |
| **Part 2** | **Backend REST API & Business Logic** | **Completed & Verified** | Layered FastAPI (`Router → Service → Repository`), UTC clock injection, fail-fast config, JWT Auth & RBAC, Events CRUD + escaped Search, Atomic Bookings/Cancel/Add-Seats, Multi-thread Concurrency & 32-bit overflow guards (`125` tests, `97%` coverage, `0` warnings, `ruff` clean) |
| **Part 3** | **Frontend SPA, CI & Live Deployment** | **Completed & Verified** | **AFTERHOURS — Electric Playground** React + Vite + Tailwind SPA (4 TDD slices, `68` Vitest/RTL tests across 12 suites, `0` ESLint errors, clean production build), GitHub Actions CI (green), live Render + Vercel deployment |

---

## Part 1: Database Layer — Complete Step-by-Step Record

### Step 0 — Repository Initialization & Context Guardrails
- **Commit:** `chore: initialize Whim repository with README and project contexts`
- **What we did:** Created a brand-new Git repository after receiving the assessment prompt, added a starter `.gitignore`, `README.md`, an empty `prompts/` folder, and the 4 initial `contexts/` files.

### Step 1 — Backend Project Scaffold & Quality Tooling
- **Commit:** `chore(db): add python gitignore rules and backend scaffold`
- **What we did:** Configured `.gitignore`, `backend/requirements.txt`, `backend/pyproject.toml` (`pytest` + `ruff`), `backend/.env.example`, and `backend/.venv`.

### Step 2 — Git Attribution Cleanup (`noreply@google.com`)
- **What we did:** Replaced `@users.noreply.github.com` trailers with `Google Antigravity <noreply@google.com>` and `Google Gemini <noreply@google.com>` via interactive rebase so GitHub would not link unrelated personal accounts.

### Step 3 — Minor-Unit Money Conversion (`app/db/money.py` + `tests/test_money.py`)
- **Commits:** RED (`test(db):`) → GREEN (`feat(db):`) → REFACTOR (`style(db):`).
- **What we did:** Built exact `Decimal` ↔ integer `paise` conversion (`to_minor_units` / `from_minor_units`), explicitly rejecting `float`, `bool`, `str`, `None`, negatives, `NaN`/`Infinity`, and sub-paise fractions.

### Step 4 — File-Backed SQLite Engine & Session Lifecycle (`app/db/database.py` + `tests/test_database.py`)
- **Commits:** RED (`test(db):`) → GREEN (`feat(db):`).
- **What we did:** Built `Base`, `create_db_engine`, `create_session_factory`, and rollback-safe `get_db` with SQLite-only `PRAGMA foreign_keys = ON`, `WAL`, and `busy_timeout = 5000` (and `pool_pre_ping=True` for PostgreSQL). Verified on real `tmp_path` disk files with `engine.dispose()`.

### Step 5 — SQLAlchemy 2.0 ORM Models, Constraints & Indexes (`app/db/models.py` + `tests/test_models.py`)
- **Commits:** RED (`test(db):`) → GREEN (`feat(db):`).
- **What we did:** Implemented `User`, `Event`, and `Booking` with `UNIQUE`, `CHECK`, `ON DELETE RESTRICT`, UTC defaults, and 5 explicit query indexes.

### Step 6 — Context Documentation Synchronization
- **Commit:** `docs(contexts): record Part 1 database completion and engineering decisions`

---

## Part 2: Backend REST API & Business Logic — Complete Step-by-Step Record

### Pre-Part 2 Architecture Audit & Contract Lock-In
- **Commit:** `docs(contexts): finalize Part 2 backend architecture and 5-slice TDD plan`
- **What we did:** Locked down the 5-slice `Router → Service → Repository` design and 9 edge cases (`HTTPBearer` `401` vs `403`, `bcrypt` 72-byte limit, `event_code` uppercase & self-update, price-snapshot immutability, atomic double-cancel SQL guard, Admin blocked from cancelling others' bookings, search range validation, `ensure_utc` + `<= now` boundary, `Decimal`/`StrictInt` + `bool` guards).

### Slice 2.1 — Core Utilities, Security, UTC Clock & App Startup
- **Commits:** `chore(api):` deps → RED (`test(api):`) → GREEN (`feat(api):`) → `chore(api):` swap `httpx` to `httpx2` to eliminate `StarletteDeprecationWarning`.
- **What we did:** Implemented `app/core/{config,clock,security,exceptions}.py` and `app/main.py` (`create_app()` factory, CORS, global `AppError` handler, `/api/health`, lifespan table creation + idempotent Admin seeder + `engine.dispose()`).

### Slice 2.2 — Authentication, JWT Guards & Admin RBAC
- **Commits:** RED (`test(api):`) → GREEN (`feat(api):`).
- **What we did:** Implemented `schemas/auth.py`, `repositories/user_repo.py`, `services/auth_service.py`, `api/deps.py`, and `api/routes_auth.py` (`/register`, `/login`, `/me`, `get_current_user` `401`, `require_admin` `403`).

### Slice 2.3 — Events CRUD, Upcoming Listing & Multi-Filter Search
- **Commits:** RED (`test(api):`) → GREEN (`feat(api):`) → `fix(api):` align JWT `exp`/`iat` checks with injected UTC clock.
- **What we did:** Implemented `schemas/event.py`, `repositories/event_repo.py`, `services/event_service.py`, and `api/routes_events.py` (`POST`, `GET`, `GET /search`, `PUT`, `DELETE`).

### Slice 2.4 — Atomic Bookings, Add-Seats, My Bookings, Owner-Only Cancel & Restricted Delete
- **Commits:** RED (`test(api):`) → GREEN (`feat(api):`).
- **What we did:** Implemented `schemas/booking.py`, `repositories/booking_repo.py`, atomic `atomic_decrement_seats`/`atomic_increment_seats`/`atomic_mark_cancelled`, `services/booking_service.py`, `add_seats`, and `api/routes_bookings.py`.

### Slice 2.5 — Multi-Thread Concurrency Verification & Coverage Gate
- **Commit:** `test(api): add multi-thread concurrency tests for booking and double-cancel`
- **What we did:** Added barrier-synchronized `ThreadPoolExecutor` tests on disk SQLite proving zero oversell (`1×201, 4×409, 0×500`; `5×201, 5×409, 0×500`) and zero double-cancel seat inflation (`1×200, 4×409, 0×500`).

### Post-Audit Backend Hardening Sprint (Live-Clone Audit Fixes)
- **What was caught & fixed:**
  1. **Ruff CI Parity (`style(api):`):** Added `known-first-party = ["app"]` under `[tool.ruff.lint.isort]` in `pyproject.toml` so `ruff check .` passes on fresh clones and CI.
  2. **Stale `PUT` Seat Overwrite (`test(api):` → `fix(api):` → `refactor(api):`):** Removed `seats_available` from `EventUpdate` (`extra="forbid"`) and extracted `EventBase`, ensuring Admin edits never overwrite concurrent bookings.
  3. **Fail-Fast Secrets & Algorithm Whitelist:** Removed hardcoded default `JWT_SECRET`/`ADMIN_PASSWORD` from `config.py`, whitelisted `JWT_ALGORITHM` to `{"HS256"}`, added `IntegrityError` handling in the startup Admin seeder, set `allow_credentials=False`, and removed module-level `app = create_app()`.
  4. **SQL `LIKE` Wildcard Escaping:** Added `_escape_like()` in `event_repo.py` so literal `%` and `_` in `name`/`venue` searches never act as wildcards.
  5. **Numeric Upper Bounds & Fast Test Runtime:** Capped `ticket_price <= 10_000_000.00` and `seats`/`tickets <= 1_000_000`; added configurable `BCRYPT_ROUNDS` (12 prod / 4 tests via `tests/conftest.py`), cutting full-suite runtime from **51.7s to 7.5s**.
  6. **Dependency Split (`chore(api):`):** Split pinned runtime dependencies (`backend/requirements.txt`) from dev/test dependencies (`backend/requirements-dev.txt`).
  7. **32-Bit Total-Price Overflow Guard (Final Backend RED/GREEN Pair):** Guarded `unit_price_paise * tickets <= 2_147_483_647` in `booking_service.py` (`422`) so large bookings never trigger a PostgreSQL 32-bit `INTEGER` `500` error.
- **Process Transparency Notes (included in `README.md`):**
  - Part 2 was tested at slice granularity rather than endpoint granularity; concurrency tests in Slice 2.5 were verification tests.
  - Commits `8ba3f20` and `cd7a624` retained Git editor template comments due to `--cleanup=verbatim` with an interactive editor; switched to `-m` paragraphs + `git log -1 --format=%B` verification going forward.
  - Commits `919f6dc`, `3a7dd6e`, and `ba79c79` were temporarily red before `dbfe0ce` wired `bcrypt_rounds` and updated test credentials.

---

## Part 3: Frontend SPA, CI & Live Deployment — Complete Step-by-Step Record

### Slice 3.1 — Frontend Scaffold, AFTERHOURS Theme, Utils, API Client & Auth Flow
- **Commits:** Scaffold → RED (`test(ui):`) → GREEN (`feat(ui):`).
- **What we did:** Initialized Vite + React + Tailwind (`AFTERHOURS` theme tokens, Space Grotesk + Inter fonts) + Vitest/RTL + ESLint; built `WhimLogo` SVG + `favicon.svg`, `lib/api.js` (Bearer token, `ApiError`, `204`, `AbortSignal`, scoped `401` logout), `lib/format.js`, `AuthContext.jsx`, `ProtectedRoute`/`AdminRoute`, `LoginPage.jsx`, and `RegisterPage.jsx`.

### Slice 3.2 — Navigation, Editorial Hero, Search/Filter & Events Discovery
- **Commits:** RED (`test(ui):`) → GREEN (`feat(ui):`).
- **What we did:** Built `Navbar`, `MobileNav`, `HeroSection`, `SearchFilterBar`, `EventCard` (deterministic `categoryArt.js`, stacked date pills, disabled `Sold Out`/`Ended` states), `EventSkeleton`, and `EventsPage` (debounced search with `AbortController`, instant category pills, focus/visibility refetch).

### Slice 3.3 — Booking Modal & My Bookings / Cancellation
- **Commits:** RED (`test(ui):`) → GREEN (`feat(ui):`).
- **What we did:** Built `BookingModal` (stepper bounds `1..seats_available`, integer-paise subtotal with zero float drift, `409` stale-seat conflict recovery, `400`/`422` inline alerts, ticket confirmation state) and `MyBookingsPage` (immutable backend price snapshots, inline owner-only cancel without `window.confirm`, hidden cancel on past/cancelled tickets).

### Slice 3.4 — AFTERHOURS Admin Studio (CRUD & Seat Top-Ups)
- **Commits:** RED (`test(ui):`) → GREEN (`feat(ui):`).
- **What we did:** Built `AdminEventModal` (Create `POST` vs Edit `PUT` strictly omitting `seats_available`, UTC ↔ `datetime-local` conversion), `AddSeatsModal` (client-side positive-integer guard + `POST /add-seats`), and `AdminDashboardPage` (`GET /api/events?include_past=true`, metric cards, inline delete confirmation with `409` booking-history conflict handling), wired into `App.jsx`.
- **Issue Caught & Fixed (Slice 3.4B):** During GREEN verification (67/68 passing), `AdminDashboardPage.test.jsx` failed with `Found multiple elements with the text: /Sold Out/i` because the fixture event title `"Sold Out Warehouse Rave"` matched the unanchored regex alongside the `"Sold Out"` status badge. Anchored the status-badge regex assertions (`/^Upcoming$/i`, `/^Sold Out$/i`, `/^Past$|^Ended$/i`) to make the test stricter without modifying production code, bringing the suite to **68/68 passing** across 12 files with `0` ESLint errors and a clean `vite build`.

### Live Local Integration Check, CI/CD & Production Deployment
- **Local Admin Seeding Debugging:** Verified that idempotent startup seeding skips updating an existing admin row in `backend/whim.db` when `ADMIN_PASSWORD` is changed in `.env`; resetting the local SQLite file cleanly re-seeded credentials.
- **GitHub Actions CI (`ci:`):** Added `.github/workflows/ci.yml` running parallel `backend` (`ruff` + `pytest`) and `frontend` (`eslint` + `vitest` + `vite build`) jobs on `ubuntu-latest`; confirmed green runs on GitHub.
- **Vercel SPA Rewrite (`chore(deploy):`):** Added `frontend/vercel.json` (`/(.*) -> /index.html`) so direct navigation and `F5` refreshes on `/events`, `/bookings`, and `/admin` never return `404`.
- **Live Deployment Verified:**
  - **Frontend (Vercel):** `https://whim-gules.vercel.app`
  - **Backend (Render):** `https://whim-api.onrender.com` (health check `/api/health`, Swagger `/docs`, `CORS_ORIGINS` configured for the live Vercel origin).
  - **Database Decision for Free-Tier Deploy:** Kept file-backed SQLite on Render for zero-change parity with the 125-test suite and documented the ephemeral-disk trade-off vs. managed PostgreSQL (Supabase/Neon) transparently.