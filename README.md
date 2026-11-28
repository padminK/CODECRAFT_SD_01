# PERN SaaS Platform Starter

A modern, production-ready fullstack foundation built with the **PERN stack** (PostgreSQL, Express, React, Node.js) designed for SaaS applications.

---

## 🏗️ Architecture & Tech Stack

```
hachathon/
├── client/                     # Frontend (React 18 + Vite + Tailwind CSS)
│   ├── src/
│   │   ├── App.jsx             # Main dashboard / landing UI
│   │   ├── main.jsx            # Entrypoint
│   │   └── index.css           # Tailwind base styles
│   ├── vite.config.js          # Vite config with /api proxy to server:5000
│   └── package.json
├── server/                     # Backend API (Node.js + Express + PostgreSQL)
│   ├── prisma/
│   │   └── schema.prisma       # SaaS schema (Users, Orgs, Subscriptions)
│   ├── src/
│   │   ├── db.js               # PostgreSQL connection pool (pg)
│   │   └── server.js           # Express app (CORS, Helmet, Morgan, Auth)
│   ├── .env.example            # Environment variables template
│   └── package.json
├── package.json                # Root package with concurrently dev scripts
└── README.md
```

### 1. Database (PostgreSQL)
- **`pg`**: Native PostgreSQL connection pool.
- **Prisma ORM**: Multi-tenant SaaS schema ready with `User`, `Organization`, `Membership`, and Stripe subscription status tracking.

### 2. Backend (Node.js + Express)
- **`express`**: Fast HTTP API server.
- **`helmet` & `cors`**: Production-ready security headers & cross-origin protection.
- **`jsonwebtoken` & `bcryptjs`**: JWT-based authentication & secure password hashing.
- **`cookie-parser`**: HTTP-only cookie support for session & refresh tokens.
- **`stripe`**: Billing, subscription management, and webhook handling.
- **`zod`**: Schema validation for incoming request bodies.
- **`morgan`**: Request logging.
- **`nodemon`**: Live auto-reloading during development.

### 3. Frontend (React + Vite)
- **`react` & `react-dom` (v18)**: Modern component architecture.
- **`vite`**: Ultra-fast build tool and dev server.
- **`tailwindcss`**: Utility-first styling with responsive design.
- **`lucide-react`**: Clean icon set.
- **`@tanstack/react-query`**: Client-side caching and remote state fetching.
- **`react-router-dom`**: Client-side routing.
- **`react-hook-form` & `zod`**: Strongly typed forms and validations.

---

## 🚀 Getting Started

### 1. Environment Setup
Copy the example environment file in `server/`:
```bash
cd server
copy .env.example .env
```
Update your `DATABASE_URL` in `server/.env` with your PostgreSQL credentials:
```
DATABASE_URL=postgresql://username:password@localhost:5432/your_database_name
```

### 2. Run Database Migrations (Prisma)
```bash
cd server
npx prisma migrate dev --name init
```

### 3. Start Development Servers
From the root directory, run both frontend and backend concurrently:
```bash
npm run dev
```
- **Frontend**: [http://localhost:5173](http://localhost:5173)
- **Backend API**: [http://localhost:5000](http://localhost:5000)
- **Health Check**: [http://localhost:5000/api/health](http://localhost:5000/api/health)

Alternatively, run them separately:
```bash
# Terminal 1 - Backend
npm run dev:server

# Terminal 2 - Frontend
npm run dev:client
```

