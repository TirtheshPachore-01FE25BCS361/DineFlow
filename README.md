# DineFlow — Restaurant Management System

A full-stack Restaurant Management System built for **KLE Technological University (2026–27)** and configured for cloud deployment on **Vercel** (Frontend), **Render** (Backend Express API), and **MongoDB Atlas** (Database).

---

## Technology Stack

- **Frontend (Vercel):** HTML5, CSS3 (`main.css`, `components.css`, `print.css`), Vanilla JavaScript (`config.js`, `common.js`, `login.js`, `admin.js`, `waiter.js`, `billing.js`, `management.js`), `vercel.json` (`cleanUrls`)
- **Backend (Render):** Node.js, Express.js, `cors`, `body-parser`, `mongoose`, `bcryptjs`, `dotenv`
- **Database (MongoDB Atlas):** Cloud MongoDB via Mongoose ODM (12 collections with embedded order line items, TTL sessions, and MongoDB-persisted restaurant settings)
- **Authentication:** MongoDB-persisted 8-hour sessions (supports both `Authorization: Bearer <token>` for cross-origin Vercel→Render requests and `HttpOnly` cookies), login rate limiting, and role middleware

---

## Folder Structure

```text
dineflow/
├── README.md
├── render.yaml                  # Render Web Service blueprint (rootDir: server)
├── public/                      # Deploy this folder to Vercel (static frontend)
│   ├── vercel.json              # cleanUrls (/admin, /waiter, /billing, /management)
│   ├── index.html               # Staff Login
│   ├── admin.html
│   ├── waiter.html
│   ├── billing.html
│   ├── management.html
│   ├── css/
│   └── js/
│       ├── config.js            # Sets Render API URL + Bearer token helpers
│       ├── common.js
│       ├── login.js
│       ├── admin.js
│       ├── waiter.js
│       ├── billing.js
│       └── management.js
└── server/                      # Deploy this folder to Render (Node.js API)
    ├── config/db.js             # Mongoose connection + initial Admin seed
    ├── models/index.js          # Mongoose schemas & auto-increment Counters
    ├── middleware/auth.js       # MongoDB TTL sessions + Bearer/Cookie + RBAC
    ├── routes/                  # auth, admin, waiter, billing, management
    ├── utils/helpers.js         # Billing math & MongoDB settings helpers
    ├── .env.example
    ├── package.json
    └── server.js
```

---

## Cloud Deployment Guide (MongoDB Atlas + Render + Vercel)

### 1. MongoDB Atlas Setup
1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access (`0.0.0.0/0` for Render).
3. Copy your connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/dineflow?retryWrites=true&w=majority`).

### 2. Backend Deployment on Render
1. Push `dineflow` to GitHub and create a **Web Service** on Render (or use `render.yaml` Blueprint).
2. Set **Root Directory** to `server`, **Build Command** to `npm install`, **Start Command** to `npm start`.
3. Add Environment Variables:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your MongoDB Atlas URI>`
   - `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`
4. Verify `https://<your-render-service>.onrender.com/api/health` returns `"database": "connected", "engine": "mongodb"`.

### 3. Frontend Deployment on Vercel
1. Update `RENDER_API_URL` in [public/js/config.js](./public/js/config.js) to your Render URL (`https://<your-render-service>.onrender.com`).
2. Import the repository on Vercel and set **Root Directory** to `public` (Framework Preset: **Other**).
3. Deploy and sign in with the auto-seeded Administrator account (`admin` / `admin123`), then change the password and create Waiter, Billing, and Manager accounts in **Staff Management**.

---

## Local Development

1. Set `MONGODB_URI` in `server/.env` (see `server/.env.example`).
2. Install dependencies and start the server:
   ```powershell
   cd "c:\Users\tirth\Desktop\New folder\dineflow\server"
   npm.cmd install
   npm.cmd start
   ```
3. Open `http://localhost:5000/` (`config.js` automatically uses same-origin `''` on `localhost`).
