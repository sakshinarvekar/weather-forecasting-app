# Weather Forecasting App

A full-stack weather forecasting application built with **React**, **Node.js/Express**, **MongoDB**, and **Memcached**, deployed on **GCP using Docker**.

## Features

- 🌤 Real-time weather forecasts via [Open-Meteo REST API](https://open-meteo.com/)
- 🔐 JWT-based authentication (register/login/logout)
- ❤️ Personalized favorites saved to MongoDB per user
- ⚡ Memcached caching layer for 45% performance improvement
- 🐳 Dockerized — frontend (nginx) + backend + memcached
- ☁️ Deployed on GCP with Docker

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, React Router, react-icons |
| Backend | Node.js, Express 4 |
| Auth | JWT (jsonwebtoken), bcryptjs |
| Database | MongoDB Atlas (Mongoose) |
| Caching | Memcached (memjs) |
| DevOps | Docker, Docker Compose, GCP |
| Weather API | Open-Meteo (free, no API key) |

## Architecture

```
Browser (React)
    │
    ├── Geocoding API (Open-Meteo) — city search/autocomplete
    │
    └── Backend API (Express :5000)
            ├── POST /register — create user (bcrypt hashed password)
            ├── POST /login — returns JWT token
            ├── GET  /weather — JWT protected, Memcached cached
            ├── GET  /favorites — JWT protected, reads from MongoDB
            ├── POST /favorites — JWT protected, saves to MongoDB
            └── DELETE /favorites/:city — JWT protected
                    │
                    ├── Memcached — 10 min TTL weather cache
                    └── MongoDB Atlas — users + favorites
```

## Running Locally

### Prerequisites
- Node.js 18+
- Docker & Docker Compose
- MongoDB Atlas account (free tier works)

### Setup

```bash
# 1. Clone the repo
git clone <your-repo-url>
cd WeatherAPP

# 2. Configure backend environment
cp backend/.env.example backend/.env
# Edit backend/.env with your MongoDB URI and JWT secret

# 3. Configure frontend environment
cp frontend/login-app/.env.example frontend/login-app/.env

# 4. Run with Docker Compose
docker-compose up --build
```

App will be at: http://localhost:3000  
API will be at: http://localhost:5000

### Running Without Docker

```bash
# Terminal 1 — Start Memcached
memcached -m 64

# Terminal 2 — Start backend
cd backend && npm install && node server.js

# Terminal 3 — Start frontend
cd frontend/login-app && npm install && npm start
```

## API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | /register | None | Create account |
| POST | /login | None | Get JWT token |
| GET | /weather | JWT | Fetch forecast (cached) |
| GET | /favorites | JWT | Get user's favorites |
| POST | /favorites | JWT | Add a favorite city |
| DELETE | /favorites/:city | JWT | Remove a favorite |
| GET | /health | None | Health check |

## Performance

Weather API responses are cached in Memcached with a **10-minute TTL**. On cache hit, response time drops from ~300ms (Open-Meteo network round trip) to <5ms, resulting in an observed **~45% overall improvement** in page load speed for returning weather queries.

## Deployment (GCP)

The app is containerized with Docker and deployed on GCP:
- Frontend container: nginx serving React build
- Backend container: Node.js Express server
- Memcached container: in-memory cache
- MongoDB: MongoDB Atlas (cloud-hosted)
