# DineFlow — Viva Notes (Simple Explanations for Evaluation)

1. **Client–Server Architecture:** The browser loads HTML/CSS/JavaScript (`public/` and `views/`) and sends HTTP requests (`fetch()`) to one Express server (`server/server.js`), which talks to MySQL (`dineflow`).
2. **HTML5, CSS3 & Vanilla JavaScript:** HTML5 structures pages with semantic tags (`<header>`, `<aside>`, `<main>`, `<section>`, `<table>`); CSS3 (`main.css`, `components.css`, `print.css`) handles layout, colors, and A4/receipt printing; `common.js` and page scripts handle DOM updates and `fetch()` calls.
3. **Node.js & Express.js:** Node.js runs CommonJS JavaScript (`require()`) on the server. Express defines routes (`app.get`, `app.post`, `app.put`) and middleware (`body-parser`, `auth.js`).
4. **MySQL & `mysql2` Callbacks:** [server/config/db.js](../server/config/db.js) uses `mysql.createConnection()` and `con.connect()`. Routes call `con.query(sql, [params], function(err, result) { ... })` using `?` placeholders to prevent SQL injection.
5. **CRUD Operations:** **Create** (`INSERT INTO`), **Read** (`SELECT ... JOIN`), **Update** (`UPDATE ... SET`), **Delete** (`DELETE FROM` with safe checks).
6. **Primary & Foreign Keys:** Primary Keys (`id`) uniquely identify rows; Foreign Keys (like `orders.table_id` → `restaurant_tables.id`) maintain valid relationships across all 11 tables.
7. **Authentication, Password Hashing & Sessions:** Staff passwords are hashed with `bcryptjs`. Login verifies username/password, enforces rate limiting (max 5 failed attempts in 10 minutes), creates an expiring session in server memory (`8 hours`), and sends an `HttpOnly` cookie (`dineflow_sid`).
8. **Role-Based Access Control:** `requirePageRole()` blocks users from opening another role's URL (`403 Access Denied`), and `requireApiRole()` blocks unauthorized API calls on the backend.
9. **Transactions & Backend Billing Calculations:** Order creation and payment recording use `con.beginTransaction()`, `con.commit()`, and `con.rollback()` so multi-table updates succeed or fail together. Subtotals, tax, discounts, and grand totals are always calculated on the Express backend (`server/utils/helpers.js`).
