# Whim — Event Ticket Booking System

# Project Specification: Event Ticket Booking System (Incubyte TDD Kata)

## Objective
Design, build, and test a full-stack **Event Ticket Booking System** following strict Test-Driven Development (TDD), clean coding practices (SOLID), and transparent AI-assisted workflows.

- **Submission Deadline:** 13th December 2026, 10:00 PM IST
- **Freshness Rule:** Must be a brand-new repository with the first commit dated after receiving the assessment (10th December 2026, 8:18 PM IST). No code reused or adapted from earlier katas.

---

## 1. Backend API Requirements (RESTful)

### Authentication & Authorization
- Users must be able to register and log in.
- Token-based authentication (**JWT**) must secure all protected endpoints.
- Role-based access control (**User** vs. **Admin**) must be enforced on Admin-only endpoints.

### Required API Endpoints

#### Auth (Public)
- `POST /api/auth/register` — Register a new user.
- `POST /api/auth/login` — Authenticate user and return JWT.

#### Events (Protected — JWT Required)
- `POST /api/events` — Add a new event **(Admin only)**.
- `GET /api/events` — View a list of all upcoming events.
- `GET /api/events/search` — Search/filter events by `name`, `venue`, `category`, `date range`, or `price range`.
- `PUT /api/events/:id` — Update an event's details **(Admin only)**.
- `DELETE /api/events/:id` — Delete an event **(Admin only)**.

#### Bookings (Protected — JWT Required)
- `POST /api/events/:id/book` — Book tickets for an event. Request body carries ticket count, e.g. `{ "tickets": 2 }`, and `seats_available` decreases by that amount.
- `POST /api/events/:id/add-seats` — Add seats to an event, e.g. `{ "seats": 50 }` **(Admin only)**.
- `GET /api/bookings/me` — View the logged-in user's bookings.
- `POST /api/bookings/:id/cancel` — Cancel a booking **(only the user who made it)**.

### Event Attributes
Every event must have:
- Unique ID
- Unique Event Code
- Name
- Venue
- Category (e.g., concert, conference, sports, theatre)
- Date and time
- Ticket price
- Number of seats available

### Mandatory Business Rules
1. **Unique Event Code:** No two events may share an `event_code`. Adding (`POST`) or updating (`PUT`) an event with a code that already exists must be rejected with a clear error.
2. **Ticket Count Validation:** The number of tickets must be a whole number of at least `1` and must not exceed `seats_available`. Invalid requests (e.g., `0`, negatives, decimals/floats, booleans, or exceeding capacity) must be rejected with a clear error, and `seats_available` must remain unchanged.
3. **No Past Events:** An event whose date and time have already passed cannot be booked.
4. **Booking Record Snapshot:** Every successful booking must store:
   - The user
   - The event
   - Number of tickets
   - Total price (`ticket price at the time of booking * number of tickets`) — immutable even if the event's ticket price is edited later
   - Date and time of booking
   - Status (`confirmed` or `cancelled`)
5. **Cancellation Rules:**
   - Only the user who made a booking can cancel it.
   - Only allowed before the event starts.
   - Cancelling marks the booking status as `cancelled` and returns its tickets to `seats_available`.
   - A booking cannot be cancelled twice.

---

## 2. Frontend Application Requirements (SPA)
- **Required Technologies:** HTML5, CSS3, Tailwind CSS, and React.
- **Required Features:**
  - User registration and login forms.
  - Dashboard/homepage displaying all upcoming events.
  - Search and filter functionality for events.
  - A **"Book"** button on each event allowing the user to select ticket quantity; **must be disabled** if the event is sold out or has already started.
  - A **"My Bookings"** page listing the logged-in user's bookings, with a **"Cancel"** button on bookings that can still be cancelled.
  - **(Admin Users Only)** UI/forms to add, update, delete events, and add seats.
- **Design:** Responsive, clean, and intuitive user experience.

---

## 3. Process & Deliverables Checklist
- **Database:** Persistent database required (SQLite/PostgreSQL). **In-memory databases are strictly disallowed.**
- **TDD:** Clear Red-Green-Refactor pattern visible in Git commit history, especially for backend logic, with high meaningful test coverage.
- **AI Transparency:**
  - `Co-authored-by:` trailer (preceded by two blank lines) on every AI-assisted commit.
  - `## My AI Usage` section in `README.md`.
  - Raw, unedited AI session exports in a root-level `prompts/` directory (only credentials, personal info, and local file paths may be redacted).
- **README.md:** Project overview, local setup instructions (backend & frontend), UI screenshots, `My AI Usage`, and test report output.
- **Standout Extras:** GitHub Actions CI/CD pipeline and live deployed URL.

---

## 4. Implementation Progress Tracker
- [x] **Part 1 — Database Layer:** Scaffold (`backend/`), exact minor-unit money conversion (`app/db/money.py`), file-backed SQLite engine + `PRAGMA` hooks + session lifecycle (`app/db/database.py`), and `User` / `Event` / `Booking` ORM models with `UNIQUE`/`CHECK`/`ON DELETE RESTRICT` constraints and indexes (`app/db/models.py`), verified via `pytest` and `ruff`.
- [x] **Part 2 — Backend REST API & Business Logic:** Layered FastAPI (`Router → Service → Repository`), fail-fast env config & idempotent Admin seeder, JWT Auth & RBAC (`401`/`403`), Events CRUD & escaped `LIKE` search, atomic Bookings/Add-Seats/Cancel, multi-thread concurrency verification, numeric/32-bit overflow guards, split pinned `requirements.txt` + `requirements-dev.txt` — verified with `pytest --cov=app` (`125` tests, `97%` coverage, `0` warnings) and clean `ruff check .`.
- [x] **Part 3 — Frontend SPA, CI & Live Deployment:** React + Vite + Tailwind (**AFTERHOURS — Electric Playground**) SPA (`68` Vitest/RTL tests across 12 suites, `0` ESLint errors, clean production build), GitHub Actions CI (`.github/workflows/ci.yml`), and live deployment on Vercel (`https://whim-gules.vercel.app`) + Render (`https://whim-api.onrender.com`).
- [ ] **Final Submission Packaging:** Submission-ready `README.md` (with screenshots, test report, live links, and `## My AI Usage`) and final raw-text verification of `prompts/`.