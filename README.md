# Aviator Real-Time Game

A full-stack real-time Aviator game implementation with authenticated gameplay, provably fair crash generation, and MongoDB-backed persistence.
## 📄 Project: Redmi File Made Project

---

## 🔹 1. Login Page

<img width="723" height="597" alt="image" src="https://github.com/user-attachments/assets/6ff7025b-a15e-4540-a4e3-eab5fe5573a7" />

### Description
This page allows the user to log in by entering a username and password to access the system.

---

## 🔹 2. Project UI

<img width="1256" height="790" alt="image" src="https://github.com/user-attachments/assets/0ec99c36-1466-4b1a-9104-56f35d5377c0" />


### Description
This section shows the main user interface of the project where users can access features and navigate the system.

---

## 🔹 3. Aviator – Flying State

<img width="1290" height="770" alt="image" src="https://github.com/user-attachments/assets/5bc2deef-92da-452c-9aec-de01388ca430" />


### Description
In this stage, the Aviator game is running and "Vimal" is flying while the multiplier is increasing.

---

## 🔹 4. Aviator – Crash State



### Description
In this stage, the Aviator crashes and the balance is deducted from the user's wallet.

<img width="1304" height="770" alt="image" src="https://github.com/user-attachments/assets/b2d37b11-fcad-44e7-bcb8-09f34b25202f" />





## Tech Stack

- Node.js
- Express
- Socket.IO
- MongoDB (Mongoose)
- React
- Vite

## Key Features

- Real-time multiplier, crash, and player cashout sync via Socket.IO
- JWT-based authentication for players/admin
- HMAC-SHA256 fairness with verification endpoint
- MongoDB persistence for users, rounds, and bets
- Race-condition protection for crash/cashout settlement
- Basic API and socket rate-limiting protections

## Project Structure

- `server/` - Express API, sockets, game engine, DB models
- `client/` - React/Vite frontend
- `docker-compose.yml` - one-command local container setup

## Environment Setup

### Server (`server/.env`)

Use `server/.env.example` as reference:

```env
PORT=5000
CLIENT_ORIGIN=http://localhost:5173
MONGO_URI=mongodb://mongo:27017/aviator_game
JWT_SECRET=replace_with_secure_random_jwt_secret
HOUSE_SECRET=replace_with_secure_random_house_secret
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace_with_secure_admin_password
```

### Client (`client/.env`)

Use `client/.env.example` as reference:

```env
VITE_API_URL=http://localhost:5000
VITE_SOCKET_URL=http://localhost:5000
```

## Run Locally (without Docker)

### 1) Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 2) Configure environment

- Create `server/.env` from `server/.env.example`
- Create `client/.env` from `client/.env.example`

### 3) Start backend

```bash
cd server
npm start
```

### 4) Start frontend

```bash
cd client
npm start
```

## Run with Docker Compose

From the project root:

```bash
docker compose up --build
```

Access:

- Client: `http://localhost:5173`
- Server API: `http://localhost:5000`

## Main API Endpoints

- `POST /register` - create account
- `POST /login` - authenticate and get JWT
- `GET /round-history` - latest rounds from DB
- `GET /fairness/:roundId` - fairness data + recalculation info
- `GET /admin/metrics` - admin-only operational stats

## Main Socket Events

### Client -> Server

- `join_room` - authenticate socket with JWT
- `place_bet` - place round bet
- `cash_out` - cash out active bet

### Server -> Client

- `joined_room`
- `game_state`
- `round_waiting`
- `round_started`
- `multiplier_tick`
- `round_crashed`
- `history_update`
- `bet_placed`
- `bet_result`
- `player_cashout`
- `error_event`
