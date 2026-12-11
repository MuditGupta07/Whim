# Tech Stack & Engineering Approach

## 1. Finalized Tech Stack

| Layer | Technology | Rationale & Trade-offs |
| :--- | :--- | :--- |
| **Backend Framework** | **Python + FastAPI** | Native Pydantic v2 validation, automatic OpenAPI/Swagger docs (`/docs`), and built-in Dependency Injection (`Depends`) that supports SOLID principles and clean TDD mocking. |
| **ORM / Data Access** | **SQLAlchemy 2.0 (Sync)** | Parameterized SQL (SQLi-safe), clean Repository abstraction, and seamless portability between SQLite (local) and PostgreSQL (production). Sync `def` routes + sync SQLAlchemy avoid async SQLite/greenlet pitfalls. |
| **Database (Local & Tests)** | **SQLite (File-backed)** | Zero setup friction for reviewers cloning the repo and ultra-fast local TDD runs. Never uses `:memory:`. |
| **Database (Live Deploy)** | **PostgreSQL** (via `DATABASE_URL`) | Persistent cloud storage on free-tier hosts (e.g., Neon/Render) where local container filesystems are ephemeral. Zero code duplication—SQLAlchemy translates queries automatically. |
| **Authentication** | **PyJWT** + **`bcrypt`** | Actively maintained and compatible with modern Python 3.12+. Avoids deprecated/unmaintained `passlib` and `python-jose`. |
| **Backend Testing & Lint** | **`pytest` + `pytest-cov` + `httpx` + `ruff`** | Fast Red-Green-Refactor feedback loop, coverage reporting for `README.md`, and automated lint checks. |
| **Frontend Framework** | **React (JavaScript) + Vite + Tailwind CSS** | Meets the SPA + Tailwind + React spec. JavaScript chosen over TypeScript for maximum velocity under the 3-day deadline while keeping code clean and modular. |
| **Frontend Routing & State** | **`react-router-dom` + React Context** | Pragmatic state management (`AuthContext` + local component state) without over-engineering Redux for 4–5 views. |
| **Frontend Testing** | **Vitest + React Testing Library + jsdom** | Native to Vite; tests real user behavior (disabled states, role-gated admin UI, search/filter). |
| **CI/CD** | **GitHub Actions** | Runs `ruff`, `pytest --cov`, `vitest`, and `vite build` on every push. |

---

## 2. Build Order (3-Part Incremental Approach)

We are building this project strictly in **three sequential parts** so each layer is solid and understood before moving to the next:

1. **Part 1 — Database Layer (Current Phase):**
   - Schema design, SQLAlchemy models, constraints, indexes, SQLite/PostgreSQL connection setup, and database-level verification tests.
2. **Part 2 — Backend API & Business Logic (Next):**
   - Layered **Router → Service → Repository** architecture built slice-by-slice using strict Red-Green-Refactor TDD (Auth → Events & Search → Bookings, Cancellations & Concurrency).
3. **Part 3 — Frontend SPA & Packaging (Final):**
   - React + Tailwind UI wired to the verified backend API, focused frontend behavior tests, CI/CD workflow, live deployment, screenshots, `README.md`, and raw `prompts/` exports.

---

## 3. Core Engineering Principles
- **Quality with Pragmatism:** Keep designs clean, modular, and easy to explain—no unnecessary abstractions.
- **SOLID & Separation of Concerns:** Route handlers stay thin; business rules live in services; SQL queries live in repositories.
- **Deterministic Tests:** Never rely on real wall-clock time (`datetime.now()`) inside business logic—inject a UTC clock provider so past/future event tests are 100% deterministic.