# RoadLedger

A full-stack fleet management, live GPS tracking, and trip accounting mobile app built with **React Native (Expo)**, **Node.js / Express**, and **MongoDB**.

Every trip acts as its own profit-and-loss ledger—tracking dispatch, live truck locations, fuel & toll expenses with receipt verification, fraud alerts, proof of delivery, and monthly P&L settlements.

---

## Features

- **Role-Based Access:** Separate workspaces for **Fleet Owners (Admin)** and **Drivers** authenticated via JWT and `bcryptjs`.
- **Live Fleet Map:** Real-time truck tracking on Google Maps (`react-native-maps`) with pickup/drop markers, planned road routes, live GPS breadcrumb trails, and auto-follow controls.
- **Smart Dispatch & Routing:** Place lookup via OpenStreetMap Nominatim, road distance & ETA via OSRM, current-GPS pickup pinning, and double-booking prevention for active drivers/vehicles.
- **Background GPS & Geofencing:** Foreground and background location tracking (`expo-location`, `expo-task-manager`) with automatic drop-point arrival detection (`200 m` geofence) and a built-in route simulator for testing.
- **Expense Wallet & Fraud Checks:** Camera receipt capture (`expo-camera` + `multer`), advance wallet balance tracking, MongoDB `$geoNear` (`2dsphere`) off-route petrol bill detection, fuel mileage checks, and service/insurance reminders.
- **Biometric Reports & Exports:** Biometric/device-PIN protected P&L dashboard (`expo-local-authentication`), driver trust scores, and PDF/text settlement sheet sharing (`expo-print`, `expo-sharing`).

---

## Tech Stack

| Part | Stack |
| :--- | :--- |
| **Mobile App** | React Native, Expo SDK 58, Expo Router, TypeScript, Axios, `react-native-maps`, `expo-location`, `expo-task-manager`, `expo-camera`, `expo-local-authentication`, `expo-secure-store`, `expo-print` |
| **Backend API** | Node.js, Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`, `multer` |
| **Database** | MongoDB Atlas (with `2dsphere` geospatial index on `RoutePoint`) |
| **Maps & Routing** | OpenStreetMap Nominatim (geocoding) & OSRM (driving routes) |

---

## Project Structure

```text
RoadLedger/
├── backend/
│   ├── server.js              # Express entry point & /api/health
│   ├── config/db.js           # MongoDB Atlas connection
│   ├── models/                # User, Vehicle, Trip, RoutePoint, Expense, Alert
│   ├── routes/                # auth, users, vehicles, trips, expenses, alerts, reports, geo
│   ├── controllers/           # Route handlers & business logic
│   ├── middleware/            # JWT auth, role guards, multer image upload
│   └── utils/                 # Haversine math, fraudChecks, serviceReminders, push
│
└── mobile/
    ├── app.json               # Expo app config & Android permissions
    ├── eas.json               # EAS Android APK build profile
    └── src/
        ├── app/               # Expo Router screens (_layout, (auth), (admin), (driver), trip/[id])
        ├── components/        # FleetMap, RoadLedgerSplash, BiometricGate, CameraCaptureModal, AddExpenseModal
        ├── context/           # AuthContext
        ├── hooks/             # useAuth, usePolling
        ├── services/          # api, authStorage, locationTracking, notifications, settlementExport
        └── types/             # TypeScript interfaces
```

---

## Getting Started

### 1. Backend Setup

```bash
cd backend
npm install
```

Create `backend/.env` based on `backend/.env.example`:

```env
PORT=5000
MONGO_URI=mongodb+srv://<db_user>:<db_password>@cluster0.wgz2owp.mongodb.net/roadledger?retryWrites=true&w=majority
JWT_SECRET=replace-with-strong-secret
```

Run the server:

```bash
npm run dev     # development (watch mode)
# or
npm start       # production
```

### 2. Mobile Setup

```bash
cd mobile
npm install
```

Create `mobile/.env` based on `mobile/.env.example`:

```env
EXPO_PUBLIC_API_URL=http://<YOUR_LOCAL_IP>:5000/api
# or your deployed Render backend URL:
# EXPO_PUBLIC_API_URL=https://roadledger-egyy.onrender.com/api
```

Start Expo:

```bash
npx expo start --clear
```

### 3. Building Android APK (EAS)

```bash
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile preview
```

---

## Main API Endpoints

- `GET /api/health` — API & database status
- `POST /api/auth/login`, `GET /api/auth/me` — Authentication
- `GET / POST / PATCH /api/users` — Driver management
- `GET / POST / PATCH / DELETE /api/vehicles` — Vehicle compliance & mileage
- `GET /api/geo/search`, `GET /api/geo/route` — Place search & road ETA
- `GET / POST /api/trips`, `GET /api/trips/active`, `PATCH /api/trips/:id/status` — Trip dispatch & workflow
- `POST /api/trips/:id/location`, `GET /api/trips/:id/points` — Live GPS tracking & breadcrumbs
- `POST / GET /api/trips/:id/expenses` — Expense receipts & wallet
- `GET /api/alerts`, `PATCH /api/alerts/:id/resolve` — Fraud & service alerts
- `GET /api/reports/monthly`, `GET /api/reports/trip/:id` — Financial reports & settlement
