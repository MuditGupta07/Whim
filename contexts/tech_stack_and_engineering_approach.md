# Tech Stack & Engineering Approach

## 1. Finalized Tech Stack

| Layer | Technology | Rationale & Trade-offs |
| :--- | :--- | :--- |
| **Backend Framework** | **Python + FastAPI** | Native Pydantic v2 validation, automatic OpenAPI/Swagger docs (`/docs`), and built-in Dependency Injection (`Depends`) that supports SOLID principles and clean TDD mocking. |
| **ORM / Data Access** | **SQLAlchemy 2.0 (Sync)** | Parameterized SQL (SQLi-safe), clean Repository abstraction, and seamless portability between SQLite and PostgreSQL. Sync `def` routes + sync SQLAlchemy avoid async SQLite/greenlet pitfalls. |
| **Database (Local, Tests & Live Demo)** | **SQLite (File-backed)** | Zero setup friction for reviewers cloning the repo, ultra-fast local TDD runs, and 100% dialect parity with the verified 125-test suite on Render. Never uses `:memory:`. *(Note: Render Free Tier disk is ephemeral across container restarts; SQLAlchemy supports swapping to managed PostgreSQL via `DATABASE_URL` + `psycopg[binary]`.)* |
| **Authentication** | **PyJWT** + **`bcrypt`** | Actively maintained and compatible with modern Python 3.12+. Avoids deprecated/unmaintained `passlib` and `python-jose`. Configurable `BCRYPT_ROUNDS` (12 prod / 4 tests). |
| **Backend Testing & Lint** | **`pytest` + `pytest-cov` + `httpx2` + `ruff`** | Fast Red-Green-Refactor feedback loop (`~7.5s` full suite, `125` tests, `97%` coverage), zero-warning Starlette `TestClient` (`httpx2`), and CI-portable `ruff` lint checks (`known-first-party = ["app"]`). Split pinned `requirements.txt` (runtime) and `requirements-dev.txt` (test/lint). |
| **Frontend Framework** | **React (JavaScript) + Vite + Tailwind CSS + `lucide-react`** | Meets the SPA + Tailwind + React spec with the **AFTERHOURS — Electric Playground** design system (`Space Grotesk` + `Inter`). JavaScript chosen over TypeScript for velocity under the deadline while keeping modules clean and testable. |
| **Frontend Routing & State** | **`react-router-dom` + React Context** | Pragmatic state management (`AuthContext` + local component state) without over-engineering Redux for 5 views. |
| **Frontend Testing** | **Vitest + React Testing Library + jsdom + ESLint** | Native to Vite; tests real user behavior across 12 suites (`68` tests: disabled states, role-gated admin UI, debounced search/filter, integer-paise subtotals, `409` conflict recovery). |
| **CI/CD & Hosting** | **GitHub Actions + Render + Vercel** | Parallel Ubuntu CI jobs (`ruff`, `pytest`, `eslint`, `vitest`, `vite build`) on every push; live backend on Render (`https://whim-api.onrender.com`) and SPA on Vercel (`https://whim-gules.vercel.app`) with `frontend/vercel.json` SPA rewrites. |

---

## 2. Build Order (3-Part Incremental Approach — All Complete)

1. **Part 1 — Database Layer (Completed & Verified):**
   - Backend package scaffold (`backend/`), `pyproject.toml` (`pytest` + `ruff`), exact minor-unit `Decimal` ↔ `int` conversion (`app/db/money.py`), file-backed SQLite engine + `PRAGMA` hooks + session lifecycle (`app/db/database.py`), and `User` / `Event` / `Booking` ORM models (`app/db/models.py`) verified across `tests/test_money.py`, `tests/test_database.py`, and `tests/test_models.py`.
2. **Part 2 — Backend API & Business Logic (Completed & Verified):**
   - Layered **Router → Service → Repository** architecture built slice-by-slice and hardened via live audit (Startup Admin Seeder & Fail-Fast Config → JWT Auth & RBAC → Events CRUD & Escaped Search → Atomic Bookings, Cancellations, Add-Seats & Overflow Guards → Multi-Thread Concurrency & Coverage Gate).
3. **Part 3 — Frontend SPA, CI & Live Deployment (Completed & Verified):**
   - **AFTERHOURS — Electric Playground** React + Tailwind SPA wired to the verified backend API (4 TDD slices, `68` Vitest/RTL tests), GitHub Actions CI/CD workflow (`.github/workflows/ci.yml`), and live deployment on Vercel + Render.

---

## 3. Core Engineering Principles & Lessons Applied
- **Quality with Pragmatism:** Keep designs clean, modular, and easy to explain—no unnecessary abstractions.
- **SOLID & Separation of Concerns:** Route handlers stay thin; business rules live in services; SQL queries live in repositories.
- **Deterministic Tests:** Never rely on real wall-clock time (`datetime.now()`) inside business logic—inject a UTC clock provider so past/future event tests and JWT `exp`/`iat` checks are 100% deterministic.
- **Strict Type & Range Guards:** Explicitly reject `bool` on numeric inputs (`money`, `tickets`, `seats`), cap numeric values and `total_price_paise` within 32-bit PostgreSQL `INTEGER` bounds (`<= 2_147_483_647`), and forbid `seats_available` in `PUT /api/events/:id` so concurrent bookings are never overwritten.
- **Clean Windows Test Isolation:** Always call `engine.dispose()` after file-backed `tmp_path` SQLite tests so file handles release cleanly on Windows.
- **Consistent Import Grouping (`ruff` `I001`):** Configure `known-first-party = ["app"]` in `pyproject.toml` and group stdlib, third-party, and first-party imports cleanly so `ruff check .` stays green on fresh clones and CI.
- **Clean Git Trailers:** Use `git commit -m "<subject>" -m "<body>\n\n\nCo-authored-by: ..."` (never `--cleanup=verbatim` with an interactive editor) and verify with `git log -1 --format=%B`.