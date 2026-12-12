# Architecture & Decisions Log

> **Important Scope Rule for AI:** This document is updated incrementally as architectural decisions are finalized. Currently, **Part 1 (Database Architecture) is completed and verified**, **Part 2 (Backend API Architecture) is finalized**, and only **Part 3 (Frontend SPA Architecture)** remains `TBD (Pending Discussion)`. Do **not** invent or assume architectural details for Part 3 (Frontend SPA) until they are discussed and finalized here.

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
| `category` | `String` | `NOT NULL` | Indexed; e.g., concert, conference, sports, theatre |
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
| `total_price_paise` | `Integer` | `NOT NULL`, `CHECK (total_price_paise >= 0)` | Snapshotted `unit_price_paise * tickets` at booking time |
| `booked_at` | `DateTime(timezone=True)` | `NOT NULL` | Stored in UTC |
| `status` | `String` | `NOT NULL`, default `'confirmed'`, `CHECK (status IN ('confirmed', 'cancelled'))` | Prevents double cancellation |

---

### 3. Finalized Database Decisions & Invariants

1. **Money Storage (`int` Minor Units + `Decimal` Conversion):**
   - Never use `float` for money (binary rounding errors).
   - Never rely on SQLite `NUMERIC` (falls back to binary floats).
   - Store all prices as **integer minor units (`paise`)** in the database (`₹499.50` → `49950`).
   - Accept and return decimal rupees at the API boundary, converting exclusively via Python `Decimal` in `app.db.money` (`to_minor_units` / `from_minor_units`), explicitly rejecting `bool`, `float`, `str`, `None`, negative numbers, non-finite values, and sub-paise fractions.
2. **Indexing Strategy:**
   - **Automatic indexes:** `users.id`, `users.email`, `events.id`, `events.event_code`, `bookings.id`.
   - **Explicit indexes:** `events.event_time`, `events.category`, `events.ticket_price_paise`, `bookings.user_id`, `bookings.event_id`.
   - **Intentionally NOT indexed:** `events.name` and `events.venue` (B-tree indexes do not accelerate leading-wildcard `%substring%` searches).
3. **SQLite Engine Hooks (Guarded by Dialect):**
   - Only when `DATABASE_URL.startswith("sqlite")`:
     - Set `connect_args={"check_same_thread": False}`.
     - Execute `PRAGMA foreign_keys = ON` on every connection (SQLite disables FK enforcement by default).
     - Execute `PRAGMA journal_mode = WAL` and `PRAGMA busy_timeout = 5000` to handle concurrent writes cleanly.
   - Non-SQLite connections (e.g., PostgreSQL) use `pool_pre_ping=True` and ignore SQLite-specific hooks automatically.
4. **No In-Memory Database:**
   - Application defaults to a persistent file-backed SQLite DB (`sqlite:///./whim.db`).
   - Automated tests use isolated, file-backed temporary SQLite files via `pytest`'s `tmp_path` fixture and call `engine.dispose()` after use—never `:memory:`.
5. **Schema Creation & Admin Seeding:**
   - Use SQLAlchemy's `Base.metadata.create_all()` for greenfield simplicity and zero reviewer setup friction (no Alembic migrations for this 3-day kata).
   - An idempotent startup seeder ensuring 1 Admin user exists in `users` (configured via environment variables) is scheduled in **Part 2 (Auth)** alongside `bcrypt` password hashing.
6. **Transactional & Concurrency Safety:**
   - Deleting an event or user with existing bookings is blocked at the DB level by `ON DELETE RESTRICT` (and will return `409 Conflict` at the API layer).
   - Seat decrements (`book`) and increments (`cancel` / `add-seats`) will execute as atomic conditional SQL updates inside a single DB transaction in Part 2 (works identically on SQLite and PostgreSQL).

---

## Part 2: Backend API Architecture (Finalized)

### 1. Layered Package Layout (`Router → Service → Repository`)
- `backend/app/main.py`: `create_app(database_url: str | None = None, clock: Callable[[], datetime] | None = None) -> FastAPI` factory configuring `CORSMiddleware`, global domain exception handlers, `GET /api/health`, and lifespan startup (`Base.metadata.create_all` + idempotent Admin seeder).
- `backend/app/core/`:
  - `config.py`: Environment-driven settings (`DATABASE_URL`, `JWT_SECRET`, `JWT_ALGORITHM="HS256"`, `JWT_EXPIRE_MINUTES=60`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"`).
  - `clock.py`: Injectable UTC clock provider (`utc_now()`) and `ensure_utc(dt)` helper so SQLite naive datetimes and PostgreSQL aware datetimes compare safely.
  - `security.py`: `bcrypt` password hashing/verification (explicitly enforcing `8 <= utf8_bytes <= 72`) and `PyJWT` token creation/verification.
  - `exceptions.py`: Domain exception hierarchy mapped to uniform `{"detail": "<message>"}` JSON errors (`400`, `401`, `403`, `404`, `409`).
- `backend/app/schemas/`: Pydantic v2 request/response contracts (`auth.py`, `event.py`, `booking.py`).
- `backend/app/repositories/`: Pure SQLAlchemy 2.0 data-access layer (`user_repo.py`, `event_repo.py`, `booking_repo.py`).
- `backend/app/services/`: Domain rules, clock checks, and atomic transactions (`auth_service.py`, `event_service.py`, `booking_service.py`).
- `backend/app/api/`: FastAPI dependencies (`deps.py`) and thin route handlers (`routes_auth.py`, `routes_events.py`, `routes_bookings.py`).

### 2. Auth, RBAC & Security Rules
- Use `HTTPBearer(auto_error=False)` and raise `401 Unauthorized` explicitly when the `Authorization` header is missing, malformed, expired, tampered, or references a non-existent user (never `403` for unauthenticated requests).
- `require_admin` raises `403 Forbidden` for authenticated non-admin users.
- `POST /api/auth/register`: Trims `name`, normalizes `email` (`strip().lower()`), enforces `8 <= utf8_bytes <= 72` password length, rejects/ignores any client-supplied `role` (`extra="forbid"` + hardcoded `role="user"`), and returns `409 Conflict` on duplicate email.
- `POST /api/auth/login`: Returns `200 {access_token, token_type: "bearer", user: {id, name, email, role}}` or `401 Unauthorized` on invalid credentials.
- `GET /api/auth/me`: Authenticated helper returning `{id, name, email, role}` for frontend session restoration.
- Lifespan startup runs an idempotent Admin seeder creating 1 Admin account from environment variables if absent.

### 3. Money, Normalization & Strict Input Validation
- API request/response JSON uses decimal rupee fields (`ticket_price`, `unit_price`, `total_price`), converted to/from integer DB `paise` exclusively via `app.db.money.to_minor_units` and `from_minor_units`.
- Pydantic v2 `Decimal` fields parse JSON numbers (`499.50`) and strings (`"499.50"`) without float drift; a `mode="before"` validator explicitly rejects `bool` before conversion, and `to_minor_units` rejects negative or sub-paise values (`422`).
- API responses serialize money fields as exact 2-decimal strings (`"499.50"`, `"0.00"`).
- `tickets` and `seats` use `StrictInt` (`>= 1`), rejecting `bool`, `float`, numeric strings, `0`, and negatives with `422`.
- `event_code` is trimmed and normalized to uppercase (`strip().upper()`); `name`, `venue`, and `category` are trimmed and must be non-empty.

### 4. Exact Endpoint Contracts & Business Rules
- **Health:** `GET /api/health` -> `200 {"status": "ok"}`.
- **Events (JWT required; Admin for mutations):**
  - `POST /api/events` (Admin) -> `201`; `409` on duplicate `event_code`.
  - `GET /api/events` -> `200` upcoming events (`event_time > now`, ordered by `event_time ASC`); optional `?include_past=true` for Admin views.
  - `GET /api/events/search` (registered BEFORE `/api/events/{event_id}`) -> filters across events by `name` (case-insensitive substring), `venue` (case-insensitive substring), `category` (case-insensitive exact), `start_date` (`>=`), `end_date` (`<=`), `min_price` (`>=`), `max_price` (`<=`), plus optional `upcoming_only: bool = False`. Rejects `start_date > end_date` or `min_price > max_price` with `400`, invalid/negative prices with `422`.
  - `PUT /api/events/{event_id}` (Admin) -> `200`; allows keeping the event's own `event_code`, returns `409` if colliding with another event, `404` if missing. Editing `ticket_price` never alters existing bookings' snapshotted prices.
  - `DELETE /api/events/{event_id}` (Admin) -> `204`; `404` if missing; `409 Conflict` if any booking (confirmed or cancelled) exists (`ON DELETE RESTRICT`).
- **Bookings & Seats (JWT required):**
  - `POST /api/events/{event_id}/book` -> `201` booking snapshot (`id`, `user_id`, `event_id`, `tickets`, `unit_price`, `total_price`, `booked_at`, `status="confirmed"`, plus `event` summary). Rejects `404` missing event, `400` if `ensure_utc(event.event_time) <= now`, `409` if insufficient seats. Executes atomic conditional SQL `UPDATE events SET seats_available = seats_available - :tickets WHERE id = :id AND seats_available >= :tickets` inside the same transaction as inserting the `Booking`.
  - `POST /api/events/{event_id}/add-seats` (Admin) -> `200` updated event via atomic SQL increment (`seats >= 1`); `404` if missing.
  - `GET /api/bookings/me` -> `200` list of caller's bookings ordered newest-first, each embedding `event` summary (`id`, `event_code`, `name`, `venue`, `category`, `event_time`).
  - `POST /api/bookings/{booking_id}/cancel` -> `200` cancelled booking. Only the booking owner may cancel (`403` for other users, including Admins). Rejects `404` missing booking, `400` if `ensure_utc(event.event_time) <= now`, `409` if already cancelled. Executes atomic conditional SQL `UPDATE bookings SET status = 'cancelled' WHERE id = :id AND user_id = :uid AND status = 'confirmed'` and increments `events.seats_available` ONLY when `rowcount == 1`, all within one transaction (preventing double-cancel seat inflation).

### 5. Part 2 Execution Slices (Strict Red → Green → Refactor)
1. **Slice 2.1:** Dependencies, `core/{config,clock,security,exceptions}`, `main.py` (`/api/health`, CORS, idempotent admin seeder).
2. **Slice 2.2:** Auth & RBAC (`register`, `login`, `me`, `get_current_user`, `require_admin`).
3. **Slice 2.3:** Events CRUD & Search (`POST`, `GET`, `GET /search`, `PUT`, `DELETE`).
4. **Slice 2.4:** Bookings, Add-Seats, My Bookings, Owner-Only Cancel, Price-Snapshot Immutability & Restricted Delete (`409`).
5. **Slice 2.5:** Multi-Thread Concurrency Tests (Overbooking & Double-Cancel on disk SQLite) + `pytest --cov=app` (`>= 90%`) & `ruff` Gate.

## Part 3: Frontend SPA Architecture
- **Status:** `TBD (Pending Discussion)` — Do not design or implement until discussed and finalized.