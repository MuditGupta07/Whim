# Architecture & Decisions Log

> **Project Status:** **Part 1 (Database Architecture)**, **Part 2 (Backend API Architecture)**, and **Part 3 (Frontend SPA, CI & Live Deployment)** are **Completed & Verified**.

---

## Part 1: Database Architecture (Completed & Verified)

### Implemented Modules & Test Suites
- `backend/app/db/money.py` — Exact `Decimal` ↔ integer `paise` conversion (`to_minor_units`, `from_minor_units`), verified by `backend/tests/test_money.py`.
- `backend/app/db/database.py` — SQLAlchemy 2.0 `Base`, `create_db_engine` (with SQLite `PRAGMA` hooks), `create_session_factory`, and rollback-safe `get_db`, verified by `backend/tests/test_database.py`.
- `backend/app/db/models.py` — `User`, `Event`, and `Booking` ORM models, constraints, relationships, and explicit indexes, verified by `backend/tests/test_models.py`.

---

### 1. Entity-Relationship Model (Exactly 3 Tables)
Derived directly from domain entities and relationships:
- **`users`** (1) ────< (Many) **`bookings`**
- **`events`** (1) ────< (Many) **`bookings`**

`bookings` resolves the Many-to-Many relationship between `users` and `events` and stores transaction-specific metadata (tickets, snapshotted price, booking time, status). `venue` and `category` remain attributes on `events` rather than separate tables (pragmatic normalization for search/display without unnecessary `JOIN` overhead).

---

### 2. Table Schemas, Constraints & Columns

#### Table: `users`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | `PRIMARY KEY`, auto-increment | Auto-indexed |
| `name` | `String` | `NOT NULL` | Display name |
| `email` | `String` | `UNIQUE`, `NOT NULL` | Auto-indexed; normalized to lowercase |
| `password_hash` | `String` | `NOT NULL` | Salted `bcrypt` hash (never plain text) |
| `role` | `String` | `NOT NULL`, default `'user'`, `CHECK (role IN ('user', 'admin'))` | Registration always creates `'user'` |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL` | Stored in UTC |

#### Table: `events`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | `PRIMARY KEY`, auto-increment | Auto-indexed |
| `event_code` | `String` | `UNIQUE`, `NOT NULL` | Auto-indexed; unique across `POST` and `PUT` |
| `name` | `String` | `NOT NULL` | Event title |
| `venue` | `String` | `NOT NULL` | Event location |
| `category` | `String` | `NOT NULL` | Indexed; e.g., Music, Comedy, Arts & Culture, Sports |
| `event_time` | `DateTime(timezone=True)` | `NOT NULL` | Indexed; stored in UTC |
| `ticket_price_paise` | `Integer` | `NOT NULL`, `CHECK (ticket_price_paise >= 0)` | Indexed; integer minor units (1 rupee = 100 paise) |
| `seats_available` | `Integer` | `NOT NULL`, `CHECK (seats_available >= 0)` | Decremented on book, incremented on add-seats/cancel (no `total_seats` column) |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL` | Stored in UTC |

#### Table: `bookings`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | `PRIMARY KEY`, auto-increment | Auto-indexed |
| `user_id` | `Integer` | `FOREIGN KEY (users.id) ON DELETE RESTRICT`, `NOT NULL` | Explicitly indexed |
| `event_id` | `Integer` | `FOREIGN KEY (events.id) ON DELETE RESTRICT`, `NOT NULL` | Explicitly indexed; protects booking history |
| `tickets` | `Integer` | `NOT NULL`, `CHECK (tickets >= 1)` | Whole number `>= 1` |
| `unit_price_paise` | `Integer` | `NOT NULL`, `CHECK (unit_price_paise >= 0)` | Snapshotted single-ticket price at booking time |
| `total_price_paise` | `Integer` | `NOT NULL`, `CHECK (total_price_paise >= 0)` | Snapshotted `unit_price_paise * tickets` at booking time (capped `<= 2_147_483_647` for 32-bit PostgreSQL `INTEGER` safety) |
| `booked_at` | `DateTime(timezone=True)` | `NOT NULL` | Stored in UTC |
| `status` | `String` | `NOT NULL`, default `'confirmed'`, `CHECK (status IN ('confirmed', 'cancelled'))` | Prevents double cancellation |

---

### 3. Finalized Database Decisions & Invariants
1. **Money Storage (`int` Minor Units + `Decimal` Conversion):** All prices stored as integer `paise`; API boundary uses exact `Decimal` strings via `app.db.money`.
2. **Indexing Strategy:** Automatic indexes on PKs/`email`/`event_code`; explicit indexes on `events.event_time`, `events.category`, `events.ticket_price_paise`, `bookings.user_id`, `bookings.event_id`.
3. **SQLite Engine Hooks:** Dialect-guarded `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`; PostgreSQL uses `pool_pre_ping=True`.
4. **No In-Memory Database:** Persistent `sqlite:///./whim.db` locally and in the live Render container; isolated `tmp_path` disk files in tests with `engine.dispose()`.
5. **Transactional Safety:** `ON DELETE RESTRICT` + atomic conditional SQL updates.

---

## Part 2: Backend API Architecture (Completed & Verified)

### 1. Layered Package Layout (`Router → Service → Repository`)
- `backend/app/main.py`: `create_app(database_url=None, clock=None) -> FastAPI` factory (run via `uvicorn app.main:create_app --factory`; no module-level `app = create_app()` side effect), `CORSMiddleware` (`allow_credentials=False`), global `AppError` handler, `GET /api/health`, and lifespan (`Base.metadata.create_all`, idempotent Admin seeder tolerating concurrent `IntegrityError`, and `engine.dispose()` on shutdown).
- `backend/app/core/`:
  - `config.py`: Fail-fast environment settings (`JWT_SECRET` and `ADMIN_PASSWORD` required and must not match `.env.example` placeholders; `JWT_ALGORITHM` strictly whitelisted to `{"HS256"}`; configurable `BCRYPT_ROUNDS` defaulting to `12` in prod and `4` in tests).
  - `clock.py`: Injectable UTC clock (`utc_now()`) and `ensure_utc(dt)` (normalizes timezone offsets to UTC; treats naive inbound datetimes as UTC; responses serialize with `Z`).
  - `security.py`: `bcrypt` hashing/verification (`8 <= utf8_bytes <= 72`) and `PyJWT` token creation/verification aligned with the injected UTC clock (`exp` and `sub` required, algorithm pinned).
  - `exceptions.py`: Uniform `{"detail": "<message>"}` JSON errors (`400`, `401`, `403`, `404`, `409`, `422`).
- `backend/app/schemas/`: Pydantic v2 contracts (`auth.py`, `event.py`, `booking.py`) with `EventBase` deduplication, `StrictInt`, explicit `bool` rejection, and upper bounds (`ticket_price <= 10_000_000.00`, `seats`/`tickets <= 1_000_000`).
- `backend/app/repositories/`: Pure SQLAlchemy 2.0 queries (`user_repo.py`, `event_repo.py` with `_escape_like` for `\`/`%`/`_`, `booking_repo.py`).
- `backend/app/services/`: Domain rules & atomic transactions (`auth_service.py`, `event_service.py`, `booking_service.py` including 32-bit `total_price_paise <= 2_147_483_647` overflow guard).
- `backend/app/api/`: `deps.py` (`HTTPBearer(auto_error=False)` → `401`, `require_admin` → `403`) and thin route modules (`routes_auth.py`, `routes_events.py`, `routes_bookings.py`).
- **Dependencies:** Split and pinned into `backend/requirements.txt` (runtime) and `backend/requirements-dev.txt` (`pytest`, `pytest-cov`, `httpx2`, `ruff`).

### 2. Key Hardened Backend Contracts
- **`PUT /api/events/{event_id}` (Admin):** `EventUpdate` omits `seats_available` and enforces `extra="forbid"` so concurrent bookings are never overwritten by stale edit forms; seat changes go exclusively through atomic `POST /api/events/{event_id}/add-seats`.
- **`GET /api/events`:** Returns upcoming events (`event_time > now`) ordered ascending; `?include_past=true` is intentionally available to authenticated users (used by Admin Dashboard and optional past-event views).
- **`GET /api/events/search`:** Escapes SQL `LIKE` wildcards (`%`, `_`, `\`) in `name`/`venue`, supports `category`, `start_date`/`end_date`, `min_price`/`max_price`, and `upcoming_only`; rejects inverted ranges with `400` and invalid prices with `422`.
- **`POST /api/events/{event_id}/book` & `POST /api/bookings/{booking_id}/cancel`:** Atomic conditional SQL `UPDATE`s inside single transactions; rejects `total_price_paise > 2_147_483_647` with `422`; strict owner-only cancel (`403` even for Admins).
- **Documented Scope Cuts (Kata Trade-offs):** No pagination, no IP rate limiting, naive inbound datetimes treated as UTC, and soft-delete deferred (`DELETE` with any booking history returns `409`).

---

## Part 3: Frontend SPA, CI & Deployment Architecture (Completed & Verified)

### 1. Visual Identity & Design System
- **Theme:** **AFTERHOURS — Electric Playground** (Gen Z lifestyle + editorial event discovery, mobile-first, dark foundation with restrained electric accents).
- **Signature Colour Palette (Tailwind Theme Tokens):**
  - `midnight`: `#101014` (primary canvas)
  - `graphite`: `#25252D` (elevated surfaces, cards, inputs, skeletons)
  - `lime`: `#C5FF4A` (signature brand accent, primary CTAs, active pills, price highlights)
  - `ultraviolet`: `#9B7BFF` (supporting accent for stage glows & category art)
  - `coral`: `#FF6B75` (supporting accent for low-seat urgency, errors, destructive actions)
  - `cloud`: `#F4F2ED` (primary high-contrast text)
- **Typography (Google Fonts with `display=swap`):**
  - Headings & numeric readouts (dates, prices, seat counts): **Space Grotesk**
  - Body & UI copy: **Inter**
- **Brand Mark:** Crisp inline SVG `WhimLogo` component (Electric Lime orbital `W` + 4-point sparkle + `W | WHIM` lockup) and matching `public/favicon.svg`.
- **Category Editorial Art System (Zero Broken External Images):** Because the `events` table has no `image_url` column, `EventCard` renders a deterministic dark stage-light gradient + geometric SVG artwork per category (`Music`, `Comedy`, `Arts & Culture`, `Food & Drink`, `Sports`, `Workshops`, plus default fallback) with subtle hover zoom, stacked date pill (`SAT 26 APR`), venue, Electric Lime price (`₹499.50` / `Free`), and live availability badge (`Only X left` in Coral Pop, `Sold Out`, or `Ended`).

### 2. Implemented Directory Layout (`frontend/`)
```text
frontend/
├── index.html                  # Space Grotesk + Inter fonts, favicon.svg, Midnight background
├── vercel.json                 # SPA fallback rewrite (/(.*) -> /index.html) for client-side routes
├── .env.example                # VITE_API_BASE_URL=http://localhost:8000
└── src/
    ├── lib/
    │   ├── api.js              # Fetch wrapper (VITE_API_BASE_URL, Bearer token, ApiError, 204, AbortSignal)
    │   ├── format.js           # formatPrice, formatEventDateParts, formatDateTime, toUtcIso, toLocalDateTimeInput, calcSubtotalPaise, isEventPast
    │   └── categoryArt.js      # Deterministic category gradients, icons & accent metadata
    ├── context/
    │   └── AuthContext.jsx     # localStorage JWT, /api/auth/me hydration, login/register/logout, isAdmin
    ├── components/
    │   ├── WhimLogo.jsx        # Inline SVG orbital W + sparkle + WHIM lockup
    │   ├── Navbar.jsx          # Desktop top bar: Discover, My Bookings, Admin (admin-only), User pill, Logout
    │   ├── MobileNav.jsx       # Mobile bottom tab bar: Discover, Bookings, Admin (admin-only), Logout
    │   ├── ProtectedRoute.jsx  # Auth guard (-> /login) and AdminRoute (-> /events)
    │   ├── HeroSection.jsx     # "No plans? No problem." editorial hero + integrated search input + CategoryPills
    │   ├── SearchFilterBar.jsx # Expandable venue, date range, price range, upcoming_only + inline range validation
    │   ├── EventCard.jsx       # Category art header, date pill, metadata, seats badge, Book button (disabled if past/sold out)
    │   ├── EventSkeleton.jsx   # Graphite shimmer loading placeholder cards
    │   ├── BookingModal.jsx    # Stepper (1..seats_available), integer-paise subtotal, POST /book, 409 live recovery, ticket confirmation
    │   ├── AdminEventModal.jsx # Create/Edit event modal (UTC <-> datetime-local; omits seats_available on PUT)
    │   └── AddSeatsModal.jsx   # Admin quick add-seats modal (POST /add-seats)
    └── pages/
        ├── LoginPage.jsx
        ├── RegisterPage.jsx
        ├── EventsPage.jsx          # Hero + Search/Filter + EventGrid + BookingModal
        ├── MyBookingsPage.jsx      # Ticket-stub booking cards with immutable snapshot prices + inline owner cancel
        └── AdminDashboardPage.jsx  # Include-past table + Create / Edit / Add Seats / Inline Delete (409-safe)
```

### 3. Route Map & Navigation Discipline
- **100% Real-Backend Navigation (Zero Dead Buttons):** No unbacked `For You` or `Saved` tabs.
- Routes: `/login`, `/register`, `/events` (protected, default post-login), `/bookings` (protected), `/admin` (admin-only), `*` → `/events` (or `/login` when unauthenticated).

### 4. Verified Frontend Engineering & Performance Rules
1. **UTC ↔ `datetime-local` Conversion:** All Admin form inputs convert via `toUtcIso()` on submit and `toLocalDateTimeInput()` on edit so local timezones (e.g. IST) never shift event times.
2. **Auth `401` Handling:** `api.js` clears stored auth state and triggers logout **only** when an authenticated request returns `401`—never on `POST /api/auth/login` (which renders an inline credential error).
3. **Zero Float Drift:** `BookingModal` computes subtotal previews using integer paise (`Math.round(Number(price) * 100) * tickets`) formatted to `₹X.XX`; `MyBookingsPage` renders the backend's immutable `unit_price`/`total_price` strings directly.
4. **Real-Time Responsiveness:** Search inputs debounce (`300ms`) with `AbortController` to cancel stale requests; category pills fire immediately; `EventsPage` silently refetches on tab `focus`/`visibilitychange` and after booking/cancel; `409` seat conflicts in `BookingModal` show an inline Coral Pop banner and refresh live seat counts automatically.
5. **Explicit Disabled States & Inline Errors:** Past (`event_time <= now`) and sold-out (`seats_available === 0`) events render disabled **"Ended"** / **"Sold Out"** buttons; cancelled or started bookings hide/disable **"Cancel"**; all `400`/`403`/`409`/`422` errors and delete/cancel confirmations render inline (zero browser `alert()` or `window.confirm()`).
6. **Admin Edit Contract:** `AdminEventModal` includes `seats_available` on **Create** (`POST`), omits it on **Edit** (`PUT`), and routes seat increases exclusively through `AddSeatsModal` (`POST /add-seats`).

### 5. CI/CD & Live Deployment Architecture
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Parallel `ubuntu-latest` jobs on `push`/`pull_request` to `main`:
  - `backend`: Python setup, pip cache, `requirements-dev.txt`, `ruff check .`, and `pytest` (125 tests).
  - `frontend`: Node 20, npm cache, `npm ci`, `npm run lint`, `npm test` (68 tests across 12 suites), and `npm run build`.
- **Live Hosting:**
  - **Frontend (Vercel):** `https://whim-gules.vercel.app` (Root Directory: `frontend`, `VITE_API_BASE_URL=https://whim-api.onrender.com`, SPA fallback via `frontend/vercel.json`).
  - **Backend (Render):** `https://whim-api.onrender.com` (Root Directory: `backend`, `uvicorn app.main:create_app --factory --host 0.0.0.0 --port $PORT`, health check `/api/health`, `CORS_ORIGINS` locked to the Vercel origin + localhost).
  - **Production Database Note:** Deployed with file-backed SQLite (`sqlite:///./whim.db`) for zero-change parity with the verified 125-test suite. Because Render's free container filesystem is ephemeral, container restarts reset the SQLite file and idempotently re-seed the Admin account from environment variables; migrating to managed PostgreSQL (e.g., Supabase/Neon) requires only adding `psycopg[binary]` and setting `DATABASE_URL`.