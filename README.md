# WheelDeal

Full-stack car rental web application built with React 19, Vite, Tailwind CSS v4, Express 5, MongoDB (Mongoose), and ImageKit.

## Project Structure

```text
WheelDeal/
├── client/   # React + Vite frontend
└── server/   # Express + Mongoose REST API
```

## Prerequisites

* **Node.js** v20+ (v22 recommended)
* **MongoDB** connection string (local or MongoDB Atlas)
* **ImageKit** account credentials for car & profile image uploads

## Setup

### 1. Backend (`server/`)

```bash
cd server
npm install
cp .env.example .env
```

Fill in `server/.env`:
* `PORT` (default `3000`)
* `MONGODB_URI` (base URI without `/WheelDeal`)
* `JWT_SECRET`
* `IK_PUBLIC_KEY`, `IK_PRIVATE_KEY`, `IK_URL_ENDPOINT`

Start the API server:

```bash
npm run server   # development (nodemon)
# or
npm start        # production
```

### 2. Frontend (`client/`)

```bash
cd client
npm install
cp .env.example .env
```

Fill in `client/.env`:
* `VITE_BASE_URL=http://localhost:3000`
* `VITE_CURRENCY=$`

Start the frontend dev server:

```bash
npm run dev
```

## Running Tests

Backend integration tests use Jest, Supertest, and `mongodb-memory-server`:

```bash
cd server
npm test
```

Frontend production build & lint:

```bash
cd client
npm run build
npm run lint
```
