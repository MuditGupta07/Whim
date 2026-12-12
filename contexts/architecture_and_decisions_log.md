# Architecture & Decisions Log

> **Important Scope Rule for AI:** This document is updated incrementally as architectural decisions are finalized. Currently, **Part 1 (Database Architecture) is completed and verified**, while **Part 2 (Backend API)** and **Part 3 (Frontend SPA)** remain `TBD (Pending Discussion)`. Do **not** invent or assume architectural details for Backend or Frontend layers until they are discussed and finalized here.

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

## Part 2: Backend API Architecture
- **Status:** `TBD (Pending Discussion)` — Do not design or implement until discussed and finalized.

## Part 3: Frontend SPA Architecture
- **Status:** `TBD (Pending Discussion)` — Do not design or implement until discussed and finalized.