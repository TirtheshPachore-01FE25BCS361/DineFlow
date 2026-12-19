# DineFlow — REST API Documentation

**Base URL:** `http://localhost:5000`  
**Auth Cookie:** `dineflow_sid` (`HttpOnly`, `SameSite=Lax`, 8-hour expiration)  
**Response Format:** `{ "success": boolean, "message"?: string, "data"?: ... }`

---

## 1. Health & Authentication (`/api/auth` & `/api/health`)

- `GET /api/health` *(Public)* — Verifies Express and MySQL `dineflow` connection (`SELECT 1`).
- `POST /api/auth/login` *(Public, rate-limited)* — Body: `{ username, password }`. Verifies bcrypt hash & `is_active`, creates session cookie, returns `{ user, redirectTo }`.
- `GET /api/auth/me` *(Authenticated)* — Returns current session user, expiration, and dashboard URL.
- `POST /api/auth/change-password` *(Authenticated)* — Body: `{ current_password, new_password }`.
- `POST /api/auth/logout` *(Public/Authenticated)* — Destroys server session and expires cookie.

---

## 2. Admin Module (`/api/admin`, Role: `admin`)

- `GET /api/admin/settings`, `PUT /api/admin/settings` — Read/save configurable restaurant name, address, phone, GSTIN, default tax %, and invoice footer.
- `GET /api/admin/overview` — Live counts and today/monthly revenue from MySQL.
- `GET /api/admin/staff`, `POST /api/admin/staff`, `PUT /api/admin/staff/:id`, `PATCH /api/admin/staff/:id/password`, `PATCH /api/admin/staff/:id/status` — Full staff management (unique usernames, bcrypt hashing, never returns `password_hash`, protects last active admin).
- `GET/POST/PUT/DELETE /api/admin/categories` — Category CRUD with safe-delete guard.
- `GET/POST/PUT/DELETE /api/admin/menu` — Menu item CRUD with safe-delete guard.
- `GET/POST/PUT /api/admin/areas` & `GET/POST/PUT /api/admin/tables` — Configurable seating areas and dining tables.
- `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `GET/PUT /api/admin/reservations` — Orders and reservations oversight.

---

## 3. Waiter Module (`/api/waiter`, Roles: `admin`, `waiter`)

- `GET /api/waiter/areas`, `GET /api/waiter/tables?areaId=`, `GET /api/waiter/menu` — Active areas, table statuses + active order links, available menu.
- `GET /api/waiter/orders`, `GET /api/waiter/orders/:id` — Orders list and line-item details with backend-computed subtotal.
- `POST /api/waiter/orders` — Transaction creating order + items (using authoritative MySQL `menu_items.price`) and marking table `occupied`.
- `POST /api/waiter/orders/:id/items`, `PUT /api/waiter/orders/:id/items/:itemId`, `DELETE /api/waiter/orders/:id/items/:itemId` — Modify open order items.
- `PUT /api/waiter/orders/:id/status` — Update permitted status (`pending`, `sent_to_kitchen`, `preparing`, `served`, `cancelled`).
- `GET /api/waiter/reservations` — View reservations.

---

## 4. Billing Module (`/api/billing`)

- `GET /api/billing/orders`, `GET /api/billing/orders/:id` *(Roles: `admin`, `billing`, `management`)* — Orders awaiting billing + items + configured default tax rate.
- `POST /api/billing/bills` *(Roles: `admin`, `billing`)* — Body: `{ order_id, tax_percent, discount_percent }`. Backend calculates `subtotal`, `tax_amount`, `discount_amount`, and `total_amount` (`409` if already billed).
- `GET /api/billing/bills`, `GET /api/billing/bills/:id`, `GET /api/billing/payments` *(Roles: `admin`, `billing`, `management`)* — Billing history, printable invoice payload (including configurable restaurant details), and payment records.
- `POST /api/billing/payments` *(Roles: `admin`, `billing`)* — Body: `{ bill_id, payment_method }` (`cash`, `upi`, `card`). Transaction prevents duplicate payment (`409`), records payment, marks bill `paid`, marks order `billed`, and sets table to `available`.

---

## 5. Management Module (`/api/management`, Roles: `admin`, `management`)

- `GET /api/management/overview` — Live KPIs from MySQL.
- `GET /api/management/orders?date=&status=`, `GET /api/management/orders/:id` — Date/status-filtered order monitoring and item details.
- `GET /api/management/tables` — Table availability across active areas.
- `GET /api/management/reservations`, `POST /api/management/reservations`, `PUT /api/management/reservations/:id` — Create and manage reservations.
- `GET /api/management/reports` — Daily sales, monthly sales, total/paid bills, and payment method breakdown (`cash`, `upi`, `card`).
