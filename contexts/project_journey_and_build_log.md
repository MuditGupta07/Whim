# Project Journey & Complete Engineering Build Log

> **Purpose of This File:** A chronological, plain-language record of how **Whim** was designed, built, debugged, and verified across all three parts (**Part 1: Database** → **Part 2: Backend API** → **Part 3: Frontend SPA & Packaging**). It preserves every step, architectural decision, issue caught, fix applied, and subtle safeguard so nothing is lost across AI sessions, `README.md` documentation (`My AI Usage`), or technical interviews.

---

## Master Roadmap & Status Overview

| Part | Scope | Status | Key Deliverables |
| :--- | :--- | :--- | :--- |
| **Part 1** | **Database Layer** | **Completed & Verified** | `backend/` scaffold, `money.py`, `database.py`, `models.py`, 3 test suites (`pytest` + `ruff` clean) |
| **Part 2** | **Backend REST API & Business Logic** | **Next (Pending)** | Startup admin seeder, JWT Auth (`register`/`login`), Events CRUD + Search, Atomic Bookings/Cancellations/Add-Seats |
| **Part 3** | **Frontend SPA & Final Packaging** | **Pending** | React + Tailwind UI, Vitest behavior tests, GitHub Actions CI, live deploy, screenshots, `README.md`, `prompts/` |

---

## Part 1: Database Layer — Complete Step-by-Step Record

### Step 0 — Repository Initialization & Context Guardrails
- **Commit:** `chore: initialize Whim repository with README and project contexts`
- **What we did:** Created a brand-new Git repository after receiving the assessment prompt, added a starter `.gitignore`, `README.md`, an empty `prompts/` folder, and the 4 initial `contexts/` files (`project_specification.md`, `architecture_and_decisions_log.md`, `tech_stack_and_engineering_approach.md`, `ai_workflow_and_tdd_kata_rules.md`).
- **Why we did it:** Enforced the assessment's freshness rule from commit #1 and locked down the 3-table schema (`users`, `events`, `bookings`), integer `paise` money storage, and strict one-task-at-a-time TDD discipline before any code was generated.

### Step 1 — Backend Project Scaffold & Quality Tooling
- **Commit:** `chore(db): add python gitignore rules and backend scaffold`
- **What we did:**
  - Updated root `.gitignore` (`.venv/`, `__pycache__/`, `.pytest_cache/`, `.ruff_cache/`, `*.db*`) *before* creating a virtual environment or database file so temporary artifacts never enter Git.
  - Created `backend/app/__init__.py`, `backend/app/db/__init__.py`, and `backend/tests/__init__.py`.
  - Created `backend/requirements.txt` with only Part 1 dependencies (`sqlalchemy`, `pydantic`, `python-dotenv`, `pytest`, `ruff`) following YAGNI.
  - Configured `backend/pyproject.toml` (`pythonpath = ["."]` for `pytest` imports, and `ruff` lint/format rules with a 100-character line limit).
  - Created `backend/.env.example` (`DATABASE_URL=sqlite:///./whim.db`) as a safe configuration contract.
  - Created `backend/.venv` and verified `pytest` and `ruff` worked before writing the first test.

### Step 2 — Git Attribution Cleanup (`noreply@google.com`)
- **Commits:** Reworded commits 1–3 via interactive rebase (`git rebase -i --root` + `git push --force-with-lease`).
- **What we did:** Replaced `@users.noreply.github.com` trailers with `Google Antigravity <noreply@google.com>` and `Google Gemini <noreply@google.com>`.
- **Why we did it:** Prevented GitHub from linking unrelated personal GitHub accounts that happened to own the usernames `AntiGravity` and `Gemini`, while keeping the two-blank-line `Co-authored-by:` trailer format intact.

### Step 3 — Minor-Unit Money Conversion (`app/db/money.py` + `tests/test_money.py`)
- **Commits:**
  1. `test(db): add failing unit tests for minor-unit money conversion` (**RED**)
  2. `feat(db): implement exact minor-unit money conversion utilities` (**GREEN**)
  3. `style(db): organize first-party import spacing in test_money` (**REFACTOR**)
- **What we did:**
  - Wrote failing unit tests first (`test_money.py`), verified `ModuleNotFoundError`, then implemented `to_minor_units(Decimal | int) -> int` and `from_minor_units(int) -> Decimal` in `backend/app/db/money.py`.
  - Covered free events (`0`), whole and fractional rupees (`₹499.50` → `49950`), classic float traps (`Decimal("2.30")`, `Decimal("0.10") + Decimal("0.20")`), trailing-zero exact decimals (`Decimal("10.500")` → `1050`), round-trip inverses, and strict rejection of `float`, `bool`, `str`, `None`, negative amounts, `NaN`/`Infinity`, and sub-paise fractions (`Decimal("10.501")`).
- **Why we did it:** Binary floats cannot represent decimal currency accurately (e.g., `2.30 * 100 = 229.99999999999997`), and SQLite `NUMERIC` can fall back to floating-point storage. Storing integer `paise` in the database and converting only via Python `Decimal` keeps all ticket totals and revenue math exact.

### Step 4 — File-Backed SQLite Engine & Session Lifecycle (`app/db/database.py` + `tests/test_database.py`)
- **Commits:**
  1. `test(db): add failing unit tests for SQLite engine and session lifecycle` (**RED**)
  2. `feat(db): implement SQLite engine, PRAGMA hooks, and session lifecycle` (**GREEN**)
- **What we did:**
  - Wrote failing tests (`test_database.py`) using `pytest`'s `tmp_path` fixture (real disk `.db` files, never `:memory:`), verified `ModuleNotFoundError`, then implemented `backend/app/db/database.py`.
  - Implemented `Base` (`DeclarativeBase`), `create_db_engine()` (with `DATABASE_URL` env fallback), `create_session_factory()` (`autoflush=False`, `expire_on_commit=False`), and rollback-safe `get_db()` generator.
  - Attached a SQLite-only `@event.listens_for(engine, "connect")` listener executing `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA busy_timeout = 5000` on every new connection, while using `pool_pre_ping=True` for PostgreSQL.
- **Why we did it:** SQLite disables foreign-key enforcement by default on every connection; without the `connect` event hook, bookings with invalid `user_id` or `event_id` values would silently bypass referential integrity. WAL mode and busy timeout reduce lock contention during concurrent requests.

### Step 5 — SQLAlchemy 2.0 ORM Models, Constraints & Indexes (`app/db/models.py` + `tests/test_models.py`)
- **Commits:**
  1. `test(db): add failing schema, constraint, and index tests for ORM models` (**RED**)
  2. `feat(db): implement User, Event, and Booking SQLAlchemy ORM models` (**GREEN**)
- **What we did:**
  - Wrote failing schema and constraint tests (`test_models.py`) inspecting `Base.metadata.create_all(bind=engine)` on a temporary disk SQLite database, then implemented `User`, `Event`, and `Booking` in `backend/app/db/models.py` using SQLAlchemy 2.0 `Mapped[...]` annotations.
  - Enforced `UNIQUE` constraints (`users.email`, `events.event_code`), `CHECK` constraints (`role IN ('user', 'admin')`, `ticket_price_paise >= 0`, `seats_available >= 0`, `tickets >= 1`, `unit_price_paise >= 0`, `total_price_paise >= 0`, `status IN ('confirmed', 'cancelled')`), `ForeignKey(..., ondelete="RESTRICT")` on `bookings.user_id` and `bookings.event_id`, bidirectional `relationship(...)` attributes, timezone-aware UTC defaults, and all 5 explicit query indexes (`events.event_time`, `events.category`, `events.ticket_price_paise`, `bookings.user_id`, `bookings.event_id`).

### Step 6 — Context Documentation Synchronization
- **Commit:** `docs(contexts): record Part 1 database completion and engineering decisions`
- **What we did:** Updated all `contexts/` files in a standalone docs commit (separate from `test:` and `feat:` TDD commits) to lock in Part 1 completion before opening Part 2.

---

### Issues, Questions & Edge Cases Identified During Part 1 (and How They Were Solved)

1. **Local Commit Not Appearing on GitHub (`git commit` vs. `git push`):**
   - *How it was identified:* After committing Step 1, GitHub still showed yesterday's commit and `git status` reported `Your branch is ahead of 'origin/main' by 1 commit`.
   - *How it was solved:* Explained that `git commit` records snapshots locally and `git push` publishes them to GitHub; pushed immediately and established pushing after each Red-Green pair.
2. **Understanding `ruff` and `ruff check` During RED Phases:**
   - *How it was identified:* Asked what Ruff does and why `ruff check` is run when `pytest` is already expected to fail in RED.
   - *How it was solved:* Clarified that Ruff is a fast Python linter and formatter (replacing `flake8`, `black`, and `isort`), and that `ruff check` statically scans the entire test file even when `pytest` stops immediately at line 1 due to `ModuleNotFoundError`.
3. **Random GitHub Accounts Appearing in Contributors Sidebar:**
   - *How it was identified:* Inspected the GitHub repository page and saw that `@users.noreply.github.com` matched real personal GitHub accounts (`AntiGravity` and `Gemini`).
   - *How it was solved:* Switched trailers to `Google Antigravity <noreply@google.com>` and `Google Gemini <noreply@google.com>`, reworded the first 3 commits cleanly with `git rebase -i --root` (preserving diffs and author timestamps), and updated GitHub safely with `git push --force-with-lease`.
4. **Strengthening `test_money.py` Beyond Basic Happy Paths:**
   - *How it was identified:* Asked whether `test_money.py` alone covered Part 1 and if extra edge cases should be added.
   - *How it was solved:* Mapped out all 3 Part 1 test suites (`test_money.py`, `test_database.py`, `test_models.py`) and added 3 extra edge cases to `test_money.py`: rejecting `str`/`None`, accepting trailing-zero exact decimals (`Decimal("10.500")` → `1050`) while rejecting sub-paise (`Decimal("10.501")`), and testing round-trip inverse invariants.
5. **How GREEN Passed Without Database Tables + Ruff `I001` Import Ordering:**
   - *How it was identified:* Noticed `test_money.py` passed GREEN before any tables existed, and `ruff check .` flagged `I001` on `tests/test_money.py` once `app/db/money.py` was created.
   - *How it was solved:* Clarified that `test_money.py` tests isolated in-memory conversion functions while tables arrive in Task 4, and explained that Ruff classified `app` as third-party during RED (when `money.py` did not exist) and first-party during GREEN (when `money.py` existed). Committed GREEN `money.py` first, then fixed import spacing in a separate REFACTOR commit.
6. **How to Inspect Real SQLite Tables & Schema:**
   - *How it was identified:* Asked when tables get created and how to inspect them directly.
   - *How it was solved:* Confirmed `Base.metadata.create_all(bind=engine)` creates them in Task 4, and documented three inspection methods: SQLAlchemy `inspect(engine)` inside `test_models.py`, Python's built-in `sqlite3` CLI one-liner querying `sqlite_master`, and the VS Code SQLite Viewer extension.
7. **Preventing Schema Drift (`total_seats` / `capacity` vs. `seats_available >= 0`):**
   - *How it was identified:* Caught that the Task 4A prompt mentioned testing `total_seats` / `capacity`, whereas `contexts/architecture_and_decisions_log.md` defined `events` with only `seats_available >= 0`.
   - *How it was solved:* Paused before writing mismatched tests, enforced `contexts/architecture_and_decisions_log.md` as the single source of truth, and kept `events` strictly aligned with the documented columns and constraints.

---

### Subtle Engineering Safeguards Built Into Part 1 (Easy to Overlook)
- **Explicit `bool` Rejection on Numeric Inputs:** Because `bool` is a subclass of `int` in Python (`isinstance(True, int) == True`), `money.py` explicitly checks `isinstance(value, bool)` first so `True` can never silently convert to `100` paise (`₹1.00`).
- **Zero `:memory:` SQLite Databases:** Every database test creates a real temporary `.db` file via `tmp_path`, matching the assessment's persistent database rule and catching real file-level locking behavior.
- **Clean Windows File-Handle Disposal (`engine.dispose()`):** Every test in `test_database.py` and `test_models.py` disposes its SQLAlchemy engine after running so Windows never raises `PermissionError` when cleaning up temporary `.db` and `-wal`/`-shm` files.
- **Timezone-Aware UTC Timestamps:** Models use `datetime.now(timezone.utc)` defaults rather than deprecated `datetime.utcnow()`.
- **Database-Level Protection Against Orphaned or Deleted History:** `PRAGMA foreign_keys = ON` prevents bookings pointing to non-existent users/events, and `ON DELETE RESTRICT` prevents deleting an event or user that already has bookings.

---

### Intentional Deferrals from Part 1 (Not Missing Features)
1. **Startup Admin Seeder (`bcrypt` hashing):** Deferred to **Part 2 (Auth)** so Part 1 stayed free of password-hashing and JWT dependencies.
2. **Concurrent Overbooking Race-Condition Test:** Database `CHECK (seats_available >= 0)` acts as the final guardrail, while atomic conditional `UPDATE` seat-decrement logic and multi-thread concurrency tests belong in **Part 2 (Bookings Service)**.
3. **Database Migrations (Alembic):** Intentionally omitted in favor of `Base.metadata.create_all()` for zero-friction reviewer setup.

---

## Part 2: Backend REST API & Business Logic — Build Log (Pending)

### Planned Implementation Slices (Strict Red → Green → Refactor)
- [ ] **Slice 2.1 — App Entry Point, Settings, Error Handling & Startup Admin Seeder:** FastAPI `create_app()`, `/api/health`, environment config, and idempotent admin user seeding on startup.
- [ ] **Slice 2.2 — Authentication & Role-Based Access Control:** `bcrypt` password hashing, `PyJWT` token creation/verification, `POST /api/auth/register`, `POST /api/auth/login`, and `get_current_user` / `require_admin` dependencies.
- [ ] **Slice 2.3 — Events Management & Search:** Admin `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id` (handling `409 Conflict` when bookings exist), plus authenticated `GET /api/events` (upcoming) and `GET /api/events/search` (`name`, `venue`, `category`, date range, price range).
- [ ] **Slice 2.4 — Bookings, Cancellations, Add-Seats & Concurrency:** Atomic seat-decrement `POST /api/events/:id/book`, Admin `POST /api/events/:id/add-seats`, `GET /api/bookings/me`, owner-only pre-event `POST /api/bookings/:id/cancel` (blocking double cancellation), injectable UTC clock for deterministic past/future tests, and concurrent booking race-condition verification.

### Part 2 Decisions, Issues Caught & Fixes Log
*(Record each Part 2 architectural decision, bug caught, and fix here as slices complete.)*

---

## Part 3: Frontend SPA & Final Packaging — Build Log (Pending)

### Planned Implementation Slices
- [ ] **Slice 3.1 — React + Vite + Tailwind Scaffold & API Client:** Frontend project setup under `frontend/`, centralized fetch/auth client, and `AuthContext`.
- [ ] **Slice 3.2 — Auth Views & Route Guards:** Login and Register forms with validation, JWT persistence, and Admin route protection.
- [ ] **Slice 3.3 — Events Dashboard, Search/Filter & Booking Flow:** Upcoming events list, search/filter controls, ticket quantity selector, and disabled `"Book"` button when sold out or already started.
- [ ] **Slice 3.4 — My Bookings & Cancellation Flow:** User bookings list with snapshotted totals, status badges, and conditional `"Cancel"` button.
- [ ] **Slice 3.5 — Admin Management UI:** Add, edit, delete events and add seats views/modals gated to Admin users.
- [ ] **Slice 3.6 — Frontend Behavior Tests & CI/CD:** Vitest + React Testing Library tests (disabled states, role-gated admin UI, search/filter) and GitHub Actions workflow (`ruff`, `pytest --cov`, `vitest`, `vite build`).
- [ ] **Slice 3.7 — Live Deployment & Final Submission Package:** Deploy backend + frontend with persistent PostgreSQL, capture UI screenshots, finalize `README.md` (setup, test coverage report, `## My AI Usage`), and save unedited AI session transcripts into `prompts/`.

### Part 3 Decisions, Issues Caught & Fixes Log
*(Record each Part 3 UI decision, integration fix, deployment note, and packaging check here as slices complete.)*