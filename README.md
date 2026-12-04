# Future Fusion Info Tech EMS — Next.js + Node.js + MongoDB

Full-stack codebase organized into two standalone applications:

- `backend/` — **Node.js + Express + TypeScript + MongoDB (Mongoose)** REST API (`http://localhost:5000`)
- `frontend/` — **Next.js 15 (App Router) + React 19 + Tailwind CSS v4 + TypeScript** web application (`http://localhost:3000`)

---

## 1. Prerequisites

- Node.js `>= 20`
- MongoDB `>= 6.0` (local MongoDB Community Server or MongoDB Atlas connection string)

---

## 2. Backend Setup (Node.js + Express + MongoDB)

```bash
cd backend
cp .env.example .env
# Edit .env and set your MONGODB_URI and SESSION_SECRET
npm install
npm run dev
```

The API boots at `http://localhost:5000`, connects to MongoDB via Mongoose (`src/models/index.ts`), seeds initial reference data on first launch, and exposes `/api/health`.

### Production Build (Backend)
```bash
cd backend
npm run build
npm start
```

---

## 3. Frontend Setup (Next.js App Router)

```bash
cd frontend
cp .env.example .env.local
# NEXT_PUBLIC_API_URL=http://localhost:5000
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. All `/api/*` calls are automatically proxied via `next.config.ts` to the Node.js + MongoDB backend.

### Production Build (Frontend)
```bash
cd frontend
npm run build
npm start
```
