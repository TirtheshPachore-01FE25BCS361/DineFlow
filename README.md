# DineFlow — Restaurant Operations Management System

A full-stack Restaurant Operations Management System (Team 10 — KLE Technological University, 2026–27) deployed on **Vercel** (Frontend), **Render** (Backend Express API), and **MongoDB Atlas** (Cloud Database).

---

## Live Deployment & Access

- **Live Application (Vercel):** https://dineflow-desk.vercel.app
- **Backend API Health Check (Render):** https://dineflow-ll1w.onrender.com/api/health

### Login Credentials (Admin / Demo Access)
| Role | Username | Password | Workspace |
|---|---|---|---|
| **Admin** | `admin` | `admin@123` | `/admin` (Full access + Staff, Menu, Tables, Orders, Reservations, Waiter In/Out Attendance, Settings) |

> Sign in at `/` with `admin` / `admin@123`. Waiter (`/waiter`), Billing (`/billing`), and Management (`/management`) accounts can be created or updated from **Admin → Staff Management**.

---

## Project Description & Features

DineFlow digitizes end-to-end restaurant dine-in operations across four role-isolated dashboards:

1. **Admin Workspace (`/admin`)**
   - Live KPI overview (Employees, Categories, Menu Items, Dining Tables).
   - **Staff Management:** Create, edit, reset passwords, activate/deactivate, and delete staff accounts.
   - **Waiter In/Out Attendance:** Record waiter In Time, Clock Out, Edit shifts, and persist attendance logs in MongoDB (`waiter_attendances`).
   - **Menu & Category Management:** Searchable 145-item pure-veg menu across 14 categories with pricing and availability toggles.
   - **Areas & Tables:** Manage dining zones and table capacities.
   - **Orders, Reservations & Restaurant Settings:** View/manage orders, create and update table reservations, and configure GST % & invoice settings.

2. **Waiter Workspace (`/waiter`)**
   - Visual table-status grid (`Available` / `Occupied`).
   - Quick menu search and live order draft builder (quantities + item notes) sent directly to the kitchen.
   - Active Kitchen Order Tracking (`Sent → Preparing → Served`).

3. **Billing Workspace (`/billing`)**
   - Live tax (GST %) and discount % calculator with preview totals.
   - Bill generation (`INV-...`), Cash / Card / UPI payment settlement, and A4 / 80mm thermal receipt print modal.
   - Bills History and Payments History logs.

4. **Management Workspace (`/management`)**
   - Real-time revenue KPIs, table occupancy view, order filtering, reservation lifecycle management, and payment-method sales breakdown.

---

## Technology Stack & Dependencies

- **Frontend:** HTML5, CSS3 (`main.css`, `components.css`, `print.css`), Vanilla JavaScript (`ES6+`), hosted on Vercel (`cleanUrls`).
- **Backend (`server/`):** Node.js (`>= 18.0.0`), Express.js (`^4.21.2`), Mongoose (`^8.9.5`), `bcryptjs` (`^2.4.3`), `cors` (`^2.8.5`), `body-parser` (`^2.4.0`), `dotenv` (`^16.4.7`).
- **Database:** MongoDB Atlas (`dineflow`, 13 collections including `waiter_attendances` and TTL `sessions`).
- **Testing:** Automated Selenium WebDriver E2E test suite (`tests/test_dineflow_selenium.py`).

---

## Folder Structure

```text
dineflow/
├── README.md
├── render.yaml                  # Render Web Service blueprint (rootDir: server)
├── public/                      # Static frontend (deployed to Vercel)
│   ├── vercel.json              # cleanUrls (/admin, /waiter, /billing, /management)
│   ├── index.html               # Staff Login
│   ├── admin.html
│   ├── waiter.html
│   ├── billing.html
│   ├── management.html
│   ├── css/
│   └── js/
│       ├── config.js            # Render API URL + Bearer token helpers
│       ├── common.js
│       ├── login.js
│       ├── admin.js
│       ├── waiter.js
│       ├── billing.js
│       └── management.js
├── server/                      # Express + Mongoose API (deployed to Render)
│   ├── config/db.js             # MongoDB connection + initial Admin seed
│   ├── models/index.js          # Mongoose schemas & auto-increment Counters
│   ├── middleware/auth.js       # MongoDB TTL sessions + Bearer/Cookie + RBAC
│   ├── routes/                  # auth, admin, waiter, billing, management
│   ├── utils/helpers.js
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── database/                    # SQL reference schema & seed scripts
├── docs/                        # ER diagrams, API docs, architecture & viva notes
└── tests/                       # Selenium E2E test script
```

---

## Installation & Setup (Run Locally)

### Prerequisites
- **Node.js** `>= 18.0.0` and **npm**
- A **MongoDB Atlas** or local MongoDB connection string

### Steps
1. Open the `server` directory:
   ```bash
   cd dineflow/server
   ```
2. Install required backend dependencies:
   ```bash
   npm install
   ```
3. Create `.env` inside `dineflow/server/` (based on `server/.env.example`):
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/dineflow?retryWrites=true&w=majority
   CORS_ORIGIN=http://localhost:5000
   ```
4. Start the server:
   ```bash
   npm start
   ```
5. Open `http://localhost:5000/` in your browser and log in with `admin` / `admin@123`.

---

## Cloud Deployment Summary (MongoDB Atlas + Render + Vercel)

1. **MongoDB Atlas:** Create cluster, database user, and allow network access (`0.0.0.0/0` for Render).
2. **Render (Backend):** Root directory `server`, Build Command `npm install`, Start Command `npm start`, Env Vars `NODE_ENV=production`, `MONGODB_URI`, `CORS_ORIGIN=https://dineflow-desk.vercel.app`.
3. **Vercel (Frontend):** Root directory `public`, Framework Preset **Other**, `RENDER_API_URL` configured in `public/js/config.js`.
