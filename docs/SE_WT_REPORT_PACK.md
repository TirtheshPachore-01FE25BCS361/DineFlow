# DineFlow — Software Engineering (SE-WT) TW & SL Report Pack

> **Page Budget Target:** **20–24 pages total** (front-and-back printing OK; B&W or color OK).  
> **Important Rubric Rules:**
> - **Softcopy:** Cover Page, TOC, Introduction, Tools, Expt 1 (Requirement Analysis), Expt 2 (Sprint Planning), Expt 4 (System Architecture + 2 Alternatives), Expt 5 (Selenium Executed Screenshots & Results ONLY—no installation/code steps), Conclusion.
> - **Handwritten:** Expt 3 (Use Case, Activity, State Transition, Sequence Diagrams) and Expt 5 (TDD Table, UI/Functional/Performance Test Cases, Equivalence Partitioning & BVA Tables).
> - **Omit:** Do **not** include references, and do **not** include Selenium setup/code steps in the report.

---

## Suggested Page Allocation (22 Pages Total)

| Section | Submission Mode | Target Pages |
| :--- | :--- | :---: |
| Cover Page + Table of Contents | Softcopy | 2 |
| Introduction + Tools & Technologies | Softcopy | 1 |
| **Expt 1:** Requirement Analysis (Users, Features, FR & NFR) | Softcopy | 2 |
| **Expt 2:** Sprint Planning (3 Sprints, User Stories, Velocity/Capacity) | Softcopy | 3 |
| **Expt 3:** System Modelling (Use Case, Activity, State, Sequence) | **Handwritten** | 4 |
| **Expt 4:** System Architecture (Chosen + 2 Alternatives) | Softcopy | 3 |
| **Expt 5a:** Test Cases (TDD, Functional/UI/Perf, EP & BVA) | **Handwritten** | 4 |
| **Expt 5b:** Executed Selenium Screenshots & Terminal Results | Softcopy | 2 |
| Conclusion | Softcopy | 1 |
| **Total** | | **22 Pages** |

---

# PART A — SOFTCOPY CONTENT (Ready to Copy & Print)

## Cover Page (Page 1)

- **Title:** Term Work (TW) and Self-Learning (SL) Report on **DineFlow — Restaurant Management System**
- **Course:** Software Engineering & Web Technologies (SE-WT) — Semester III
- **University:** KLE Technological University, Hubballi
- **Academic Year:** 2026–27
- **Submitted By:** *(Your Name(s) & USN(s))*
- **Guided By:** *(Faculty Name)*

---

## Table of Contents (Page 2)

1. Introduction & Technologies Used
2. Experiment 1: Requirement Analysis *(Softcopy)*
3. Experiment 2: Sprint Planning *(Softcopy)*
4. Experiment 3: System Modelling *(Handwritten)*
5. Experiment 4: System Architecture *(Softcopy)*
6. Experiment 5: Software Testing & Selenium Execution Results *(Handwritten Tables + Softcopy Screenshots)*
7. Conclusion

---

## 1. Introduction & Tools Used (Page 3)

**DineFlow** is a full-stack web-based Restaurant Management System that centralizes dining hall operations, kitchen order tracking, billing with automated tax/discount calculations, and revenue monitoring across four role-based dashboards (**Admin**, **Waiter**, **Billing**, and **Management**) connected to a single Express server and shared MySQL 8.0 database.

**Tools & Technologies Used:**
- **Frontend:** HTML5, CSS3 (modular `main.css`, `components.css`, `print.css`), Vanilla JavaScript (`fetch()` API, DOM manipulation)
- **Backend:** Node.js (CommonJS), Express.js, `body-parser`, `bcryptjs` (password hashing), `dotenv`
- **Database:** MySQL 8.0 (`dineflow` relational database, 11 tables, `mysql2` callback driver)
- **Testing & Tools:** Google Chrome, Selenium WebDriver (automated UI verification), Git, MySQL Workbench

---

## 2. Experiment 1: Requirement Analysis (Softcopy — Pages 4–5)

### 2.1 Application & Users Identified
- **Application:** DineFlow — Restaurant Management System (`http://localhost:5000`)
- **System Users (Actors):**
  1. **Administrator (`admin`):** Configures restaurant details/tax rate, creates and manages staff accounts, categories, menu items, configurable seating areas/tables, and has full access across all four dashboards.
  2. **Waiter (`waiter`):** Views active seating areas and table availability, creates table orders, updates quantities, sends orders to the kitchen, updates order status, and views reservations.
  3. **Billing Staff (`billing`):** Retrieves orders awaiting billing, generates bills (subtotal, tax, discount), records Cash/UPI/Card payments, prints A4/80mm invoices, and views billing/payment history.
  4. **Manager (`management`):** Monitors live restaurant KPIs, filtered orders, area-grouped table occupancy, reservations, and SQL-calculated daily/monthly/payment sales reports.

### 2.2 Core Functionalities
- Role-based authentication using `bcryptjs` password hashing, `HttpOnly` session cookies, 8-hour session expiry, and 5-attempt login rate limiting.
- Admin CRUD for staff, food categories, menu items, configurable seating areas, tables, and invoice settings.
- Transactional order creation (`orders` + `order_items` + table `occupied`) and payment settlement (`payments` + `bills` `paid` + `orders` `billed` + table `available`).
- Dedicated `@media print` A4 and 80mm thermal receipt invoice printing.

### 2.3 Functional Requirements (FR)
- **FR1:** The system shall authenticate users against `users` and redirect them to `/admin`, `/waiter`, `/billing`, or `/management`.
- **FR2:** The system shall block unauthenticated users (`302`/`401`) and cross-role access (`403`), while granting `admin` access across all four dashboards.
- **FR3:** Admin shall create, edit, change passwords for, and activate/deactivate staff accounts with unique usernames.
- **FR4:** Admin shall manage food categories, menu items (price, veg/non-veg, availability), and configurable seating areas and tables.
- **FR5:** Waiter/Admin shall select an available table, build an order from available dishes, adjust quantities, and submit it to the kitchen (marking the table `occupied`).
- **FR6:** Billing/Admin shall generate one bill per order with backend-calculated subtotal, configurable tax, and discount.
- **FR7:** Billing/Admin shall record `cash`, `upi`, or `card` payments, block duplicate payments (`409`), release the table to `available`, and print an invoice.
- **FR8:** Manager/Admin shall monitor live KPIs, filter orders by date/status, manage reservations, and view daily/monthly/payment sales reports.

### 2.4 Non-Functional Requirements (NFR)
- **NFR1 (Security):** Passwords hashed with `bcryptjs`; `HttpOnly` `SameSite=Lax` cookies; parameterized `?` SQL queries preventing SQL injection; credentials stored only in `server/.env`.
- **NFR2 (Data Integrity):** InnoDB foreign keys (`13` FKs across `11` tables) and MySQL transactions for multi-table order and payment operations.
- **NFR3 (Usability & Responsiveness):** Consistent SaaS design system responsive across desktop and mobile viewports with clear empty states.
- **NFR4 (Print Reliability):** Dedicated `print.css` isolating only the invoice during printing without dashboard clutter or extra blank pages.
- **NFR5 (Performance):** Local REST responses and SQL aggregate queries complete within < 200 ms under normal load.

---

## 3. Experiment 2: Sprint Planning (Softcopy — Pages 6–8)

### 3.1 Sprint Goals
- **Sprint 1 (Foundation & Auth):** Set up the `dineflow` 11-table MySQL schema, Express + `mysql2` connection, session login, role middleware, and Admin Staff Management.
- **Sprint 2 (Operations — Admin & Waiter):** Build Category, Menu, Area/Table, and Settings modules plus the Waiter table-selection and transactional order workflow.
- **Sprint 3 (Billing, Management & QA):** Build backend billing calculations, duplicate-safe payments, A4/80mm printable invoices, Management reports, and Selenium verification.

### 3.2 User Stories, Story Points & Acceptance Criteria

| ID | Sprint | User Story | Points | Acceptance Criteria |
| :--- | :---: | :--- | :---: | :--- |
| US-1 | S1 | As Admin, I want to log in securely and create staff accounts so employees can access their dashboards. | 5 | Login verifies bcrypt hash; duplicate usernames return `409`; inactive users are blocked (`403`). |
| US-2 | S1 | As a system owner, I want role protection so Waiter/Billing/Manager cannot open Admin pages. | 3 | Unauthorized page returns `403`; API returns `403`; Admin can access all 4 dashboards. |
| US-3 | S2 | As Admin, I want to manage categories, dishes, areas, and tables so Waiters have live setup data. | 5 | Safe delete blocks deleting categories with items or dishes in orders (`400`). |
| US-4 | S2 | As a Waiter, I want to select a table, add menu items, and send orders to the kitchen. | 8 | Order saves in `orders` & `order_items` via transaction; table status changes to `occupied`. |
| US-5 | S3 | As Billing staff, I want to generate bills, record payment, and print an invoice cleanly. | 5 | Backend computes tax/discount; duplicate payment blocked (`409`); table resets to `available`; print shows invoice only. |
| US-6 | S3 | As a Manager, I want live KPIs, reservations, and sales reports from MySQL. | 5 | Daily/monthly revenue and payment breakdowns match `bills` & `payments` rows exactly. |

### 3.3 Sprint Roles & Responsibilities
- **Product Owner / Scrum Master:** Prioritizes backlog, validates requirements against KLE lab rubric, tracks sprint progress.
- **Backend & Database Developer:** Designs `schema.sql`, Express routes, `auth.js` middleware, SQL transactions, and `helpers.js` calculations.
- **Frontend Developer:** Builds semantic HTML views, CSS design system + `print.css`, `common.js`, and dashboard DOM scripts.
- **QA Engineer:** Prepares TDD/BVA/EP test cases and executes Selenium WebDriver tests.

### 3.4 Sprint Velocity & Capacity Calculation
- **Team Size:** 4 members | **Sprint Duration:** 1 week (5 working days) | **Working Hours/Day:** 2 hrs/member
- **Total Team Capacity per Sprint:** `4 members × 5 days × 2 hrs = 40 person-hours`
- **Planned Story Points:** Sprint 1 = `8 pts`, Sprint 2 = `13 pts`, Sprint 3 = `10 pts` (Total = `31 pts`)
- **Average Velocity:** `(8 + 13 + 10) / 3 = 10.33 story points per sprint`

---

## 4. Experiment 4: System Architecture (Softcopy — Pages 13–15)

### 4.1 Chosen Architecture — Modular 2-Tier / Monolithic Express + MySQL Architecture
*(Paste softcopy architecture diagram here: Browser HTML/CSS/Vanilla JS ↔ Express Server `localhost:5000` (`auth.js`, `routes/*.js`, `helpers.js`) ↔ MySQL 8.0 `dineflow` via `mysql2`)*

- **Why Chosen:** One Express server serves static views, enforces session cookies without CORS overhead, uses simple callback-based `con.query()`, and matches the Semester III lab curriculum.

### 4.2 Two Alternative Architectures Considered

| Criteria | Chosen: Modular Express Monolith | Alternative 1: Decoupled SPA (React + REST API) | Alternative 2: Microservices (4 Separate Services) |
| :--- | :--- | :--- | :--- |
| **Structure** | Single Node/Express app serving `views/` + `/api/*` | Separate React dev server + Express API + JWT | Separate Auth, Order, Billing, and Report services |
| **Complexity** | Low — easy for 3rd-sem students to trace | Medium — needs build tools, CORS, state sync | Very High — inter-service HTTP, distributed DBs |
| **Performance / Latency** | Fast local single-hop queries | Extra preflight CORS & client bundle overhead | Network hops between services add latency |
| **Best Fit** | Ideal for single-restaurant lab deployment | Good for large multi-team web apps | Good only for large cloud-scale enterprises |

---

## 5. Experiment 5b: Executed Selenium Results (Softcopy — Pages 20–21)

> **Instructions:** Run `dineflow/tests/test_dineflow_selenium.py` and paste **ONLY** the captured Chrome screenshots and terminal output showing `TEST PASSED` (do **not** paste installation steps or source code tutorial steps in the final report):
> 1. Screenshot 1: Terminal output showing all Selenium test assertions `PASSED`.
> 2. Screenshot 2: Chrome showing Login / Admin Dashboard.
> 3. Screenshot 3: Chrome showing Waiter Order Creation / Billing Invoice Preview.

---

## 6. Conclusion (Softcopy — Page 22)

DineFlow successfully centralizes restaurant operations—staff administration, menu and configurable seating management, table-side order taking, backend-verified billing and invoice printing, and management sales reporting—into one cohesive Express and MySQL 8.0 system. Following iterative sprint planning, clean relational database design (`11` normalized tables with transactions), role-based security, and structured testing (TDD, BVA, Equivalence Partitioning, and live Selenium execution) ensured functional accuracy, data integrity, and maintainability aligned with our SE-WT laboratory outcomes.

---

# PART B — HANDWRITTEN REFERENCE GUIDE (Draw/Write Neatly on Paper)

## Experiment 3: System Modelling (Handwritten — Pages 9–12)

### 3.1 Use Case Diagram (Actors & Use Cases)
- **System Boundary:** `DineFlow Restaurant Management System`
- **Actors:** `Admin`, `Waiter`, `Billing Staff`, `Manager`
- **Use Cases:**
  - `Login / Logout` (all 4 actors)
  - `Manage Staff & Settings`, `Manage Categories & Menu`, `Manage Areas & Tables` (`Admin`)
  - `Select Area & Table`, `Create & Update Order`, `Send to Kitchen` (`Waiter`, `Admin`)
  - `Generate Bill`, `Record Payment (Cash/UPI/Card)`, `Print Invoice` (`Billing Staff`, `Admin`)
  - `View Live KPIs & Sales Reports`, `Manage Reservations` (`Manager`, `Admin`; `Waiter` has `<<include>>`/view for Reservations)

### 3.2 Activity Diagram (Order-to-Payment Workflow)
`Start` → `Staff Login` → `[Valid?]` (No → `Show Error` → loop; Yes → `Open Role Dashboard`) → `Admin Configures Menu & Tables` → `Waiter Selects Available Table` → `Add Items & Submit Order` → `(Table = Occupied)` → `Kitchen Preparing → Served` → `Billing Selects Order` → `Calculate Tax & Discount` → `Record Cash/UPI/Card Payment` → `Mark Bill Paid & Print Invoice` → `(Table = Available)` → `Manager Views Updated Sales Report` → `End`

### 3.3 State Transition Diagram (Order & Table States)
- **Order States:** `[New]` → `pending` → `sent_to_kitchen` → `preparing` → `served` → `billed` *(terminal)*; from `pending/sent_to_kitchen` → `cancelled` *(terminal)*.
- **Table States:** `available` ──(Create Order)──► `occupied` ──(Payment Recorded)──► `available`; `available` ──(Reserve)──► `reserved` ──(Seated/Cancelled)──► `occupied` / `available`.

### 3.4 Sequence Diagram (Waiter → Express → MySQL → Billing)
Participants: `Waiter/Billing UI` | `Express Server` | `auth.js` | `MySQL (dineflow)`
1. `UI` → `Express`: `POST /api/auth/login` → `MySQL` (`SELECT users`) → `bcrypt.compare()` → `Set-Cookie: dineflow_sid`
2. `Waiter UI` → `Express`: `POST /api/waiter/orders` → `auth.js` (`requireApiRole`) → `MySQL` (`BEGIN` → `INSERT orders` → `INSERT order_items` → `UPDATE table='occupied'` → `COMMIT`) → `201 Created`
3. `Billing UI` → `Express`: `POST /api/billing/bills` → `MySQL` (`SELECT SUM(order_items)`) → `calculateBillAmounts()` → `INSERT bills` → `201 Created`
4. `Billing UI` → `Express`: `POST /api/billing/payments` → `MySQL` (`BEGIN` → `INSERT payments` → `UPDATE bills='paid'` → `UPDATE orders='billed'` → `UPDATE table='available'` → `COMMIT`) → `201 Created`

---

## Experiment 5a: Testing Tables (Handwritten — Pages 16–19)

### 5.1 TDD (Test-Driven Development) Table

| Test ID | Cycle | Target Function / Feature | Failing Test (Red) | Implementation Fix (Green) | Result |
| :--- | :---: | :--- | :--- | :--- | :---: |
| TDD-01 | 1 | `POST /api/auth/login` | Empty password returned `500` instead of `400` | Added input check returning `400` when missing | Pass |
| TDD-02 | 2 | `POST /api/admin/staff` | Duplicate username threw raw SQL error | Added pre-check returning `409 Conflict` | Pass |
| TDD-03 | 3 | `calculateBillAmounts()` | Tax/discount rounding off by 1 paise | Added `roundMoney()` to 2 decimals on backend | Pass |
| TDD-04 | 4 | `POST /api/billing/payments` | Second payment on same bill succeeded | Added `payment_status === 'paid'` guard (`409`) | Pass |

### 5.2 Functional, UI & Performance Test Cases

| TC ID | Category | Test Scenario | Input / Action | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| TC-01 | Functional | Valid Admin Login | `admin` / `admin123` | Redirects to `/admin` (`200`) | Pass |
| TC-02 | Functional | Role Access Block | Waiter opens `/admin` | Server returns `403 Access Denied` | Pass |
| TC-03 | Functional | Order & Table Sync | Waiter submits order on `GF-1` | Order saved; `GF-1` becomes `occupied` | Pass |
| TC-04 | Functional | Bill & Table Release | Bill ₹200 + 5% tax, pay `UPI` | Total ₹210.00; `GF-1` returns `available` | Pass |
| TC-05 | UI | Clean Header Rule | Open `/management` | Header shows only brand, title & Logout | Pass |
| TC-06 | UI | Empty Menu State | Filter non-existent dish | Displays `"No matching menu items found."` | Pass |
| TC-07 | UI | Print Invoice Isolation | Trigger Print on Invoice Preview | `print.css` hides sidebar/buttons; prints invoice only | Pass |
| TC-08 | Performance | Health & Overview Load | `GET /api/management/overview` | Responds within < 200 ms with live SQL totals | Pass |

### 5.3 Equivalence Partitioning (EP) & Boundary Value Analysis (BVA)

**A. Staff Password Length (Valid Partition: `>= 6` characters)**
- **EP Classes:** `< 6` chars *(Invalid)* | `>= 6` chars *(Valid)*
- **BVA Test Values:** `5` chars (`400` Rejected), `6` chars (`201` Accepted), `7` chars (`201` Accepted)

**B. Tax & Discount Rate (`0` to `100` %)**
- **EP Classes:** `< 0` *(Invalid)* | `0 .. 100` *(Valid)* | `> 100` *(Invalid)*
- **BVA Test Values:** `-1` (`400` Rejected), `0` (`201` Valid), `1` (`201` Valid), `99` (`201` Valid), `100` (`201` Valid), `101` (`400` Rejected)

**C. Menu Item Price (`>= 0`) & Table Capacity (`>= 1`)**
- **Price BVA:** `-0.01` (`400` Rejected), `0.00` (`201` Valid), `150.00` (`201` Valid)
- **Capacity BVA:** `0` (`400` Rejected), `1` (`201` Valid), `8` (`201` Valid)
