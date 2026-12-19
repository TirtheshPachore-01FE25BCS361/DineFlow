# DineFlow — Database Explanation (`dineflow`)

DineFlow stores all restaurant data in one relational **MySQL 8.0** database named **`dineflow`**.

- [../database/schema.sql](../database/schema.sql) — Defines all 11 tables, primary keys, foreign keys, and constraints.
- [../database/seed.sql](../database/seed.sql) — Inserts only the initial `admin` user (`admin` / `admin123`) so no fake employees or sample orders are auto-inserted.
- [../database/verify_database.sql](../database/verify_database.sql) — Read-only verification queries for MySQL Workbench.

---

## 1. Tables, Primary Keys, and Foreign Keys

| # | Table | Purpose | Primary Key | Foreign Keys & Relationships |
| :- | :--- | :--- | :--- | :--- |
| 1 | `users` | Staff accounts (`admin`, `waiter`, `billing`, `management`) with `bcryptjs` password hashes | `id` | Parent of `orders`, `bills`, `payments` |
| 2 | `categories` | Menu sections (e.g., Starters, Main Course) | `id` | Parent of `menu_items` (`1:N`) |
| 3 | `menu_items` | Dishes, prices, vegetarian flag, availability | `id` | `category_id` → `categories.id` (`ON DELETE RESTRICT`) |
| 4 | `restaurant_areas` | Configurable dining areas/floors | `id` | Parent of `restaurant_tables` (`1:N`) |
| 5 | `restaurant_tables` | Physical tables, capacity, status (`available`/`occupied`/`reserved`) | `id` | `area_id` → `restaurant_areas.id` (`UNIQUE(area_id, table_number)`) |
| 6 | `customers` | Customer name & phone for reservations | `id` | Parent of `reservations`, `orders` |
| 7 | `orders` | Dining orders placed at a table | `id` | `table_id` → `restaurant_tables.id`, `waiter_id` → `users.id`, `customer_id` → `customers.id` |
| 8 | `order_items` | Line items in an order (`unit_price` snapshotted at order time) | `id` | `order_id` → `orders.id` (`ON DELETE CASCADE`), `menu_item_id` → `menu_items.id` |
| 9 | `reservations` | Table reservations with date/time, party size, and status | `id` | `customer_id` → `customers.id`, `table_id` → `restaurant_tables.id` (`ON DELETE SET NULL`) |
| 10 | `bills` | Backend-calculated subtotal, tax, discount, grand total, payment status | `id` | `order_id` (`UNIQUE`) → `orders.id` (`1:1`), `billed_by` → `users.id` |
| 11 | `payments` | Payment records (`cash`, `upi`, `card`) for a bill | `id` | `bill_id` → `bills.id`, `received_by` → `users.id` |

---

## 2. How Records Connect

1. **Menu & Layout:** `categories` links to `menu_items`; `restaurant_areas` links to `restaurant_tables`.
2. **Orders:** Creating an order inserts into `orders` and `order_items` and sets `restaurant_tables.status = 'occupied'` in one transaction.
3. **Bills & Payments:** Generating a bill links `bills.order_id` (`1:1`) to `orders.id`. Recording a payment inserts into `payments`, marks `bills.payment_status = 'paid'`, marks `orders.status = 'billed'`, and frees `restaurant_tables.status = 'available'` in one transaction.
