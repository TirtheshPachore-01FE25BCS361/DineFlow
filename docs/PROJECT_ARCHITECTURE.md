# DineFlow — Project Architecture & Workflow

## 1. System Architecture

DineFlow uses a simple, reliable **client–server architecture** running on one Express server (`localhost:5000`):

- **Frontend (`public/` & `views/`):** HTML5, modular CSS3 (`main.css`, `components.css`, `print.css`), and Vanilla JavaScript (`common.js` + per-dashboard scripts) using `fetch()` and DOM manipulation.
- **Backend (`server/`):** CommonJS Node.js + Express + `body-parser`, structured into `config/db.js`, `middleware/auth.js`, `utils/helpers.js`, and modular routes (`routes/auth.js`, `admin.js`, `waiter.js`, `billing.js`, `management.js`).
- **Database (`dineflow` on MySQL 8.0):** 11 normalized relational tables accessed using callback-based `mysql2` (`con.query()`) and SQL transactions (`con.beginTransaction()` / `con.commit()` / `con.rollback()`).

---

## 2. Authentication & Role-Based Permissions

- **Password Security:** All passwords are hashed using `bcryptjs` (`bcrypt.hash` & `bcrypt.compare`). Plain-text passwords are never stored or returned.
- **Session Security (`server/middleware/auth.js`):** Login generates a random 48-char hex session ID stored in server memory with an **8-hour expiration** (`SESSION_TTL_MS`) and sent via an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when HTTPS).
- **Rate Limiting:** More than 5 failed login attempts from the same IP + username within 10 minutes are temporarily blocked (`429 Too Many Requests`).
- **Backend Role Enforcement:** Every dashboard HTML route (`/admin`, `/waiter`, `/billing`, `/management`) uses `requirePageRole()`, and every API route uses `requireApiRole([...])`. **Admin** has full access across all four dashboards and operations (plus a topbar switcher when signed in as Admin), while Waiter, Billing, and Manager remain strictly restricted to their authorized modules:

| Feature | Admin | Waiter | Billing | Manager |
| :--- | :--- | :--- | :--- | :--- |
| Staff & Restaurant Settings | Yes | No | No | No |
| Categories & Menu Management | Yes | No | No | No |
| Areas & Table Management | Yes | View | View | View |
| Create Orders & Update Status | Yes | Yes | No | View |
| Generate Bills | Yes | No | Yes | View |
| Record Payments | Yes | No | Yes | No |
| Sales Reports | Yes | No | View | Yes |
| Reservations | Yes | View | No | Yes |
| Open All 4 Dashboard Pages | Yes | Waiter Only | Billing Only | Manager Only |

---

## 3. Complete Restaurant Workflow

1. **Setup (Admin):** Admin configures restaurant details/default tax rate (`settings`), creates Waiter/Billing/Manager staff accounts, creates categories & dishes, and defines configurable seating areas & tables.
2. **Order Taking (Waiter):** Waiter selects an area & table, adds dishes, adjusts quantities, and submits. A MySQL transaction saves `orders` + `order_items` and marks the table `occupied`.
3. **Billing & Printing (Billing):** Cashier selects the order, previews tax/discount, and clicks **Generate Bill** (backend `calculateBillAmounts()` computes subtotal, tax, discount, and total). Recording payment (`cash`, `upi`, `card`) runs a MySQL transaction that records `payments`, prevents duplicates, marks the bill `paid`, marks the order `billed`, and frees the table to `available`. A dedicated `print.css` stylesheet prints only the A4 or 80mm invoice.
4. **Monitoring (Management):** Manager tracks live KPIs, filtered orders, area-grouped table occupancy, reservations, and SQL-aggregated daily/monthly/payment sales reports.

---

## 4. Known Limitations

- **In-memory session store:** Restarting `node server.js` clears active sessions (users simply log in again). An optional DB migration (`database/migrations/001_optional_settings_and_sessions.sql`) is provided if DB-backed sessions are added later as `root`.
- **Restricted DB account (`dineflow_app`):** Has `SELECT, INSERT, UPDATE, DELETE` privileges only, so restaurant settings are persisted in `server/config/restaurant-settings.json`, and existing `menu_items` (without `description`) and `orders.status` ENUM (`pending`, `sent_to_kitchen`, `preparing`, `served`, `billed`, `cancelled`) are used without altering the schema.
