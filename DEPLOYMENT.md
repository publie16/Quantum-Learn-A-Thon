# Q-SpaceNet Deployment Guide (Single-Link)

## 1. Architecture
- **Unified App**: FastAPI (`q-spacenet/backend`) serves both the `/api/*` endpoints and the built React + Vite + Three.js frontend (`q-spacenet/frontend/dist`) from a single URL.

## 2. Deploy on Render (One Link)
1. Connect your GitHub repository (`publie16/Quantum-Learn-A-Thon`) on Render.
2. Render will detect `render.yaml` automatically, which:
   - **Build Command**: `cd q-spacenet/frontend && npm install && npm run build && cd ../backend && pip install -r requirements.txt`
   - **Start Command**: `cd q-spacenet/backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/api/health`
3. Optional environment variables:
   - `FIRMS_MAP_KEY`, `N2YO_API_KEY`, `SPACETRACK_USERNAME`, `SPACETRACK_PASSWORD`
   - `CORS_ORIGINS` (only needed if you also access the API from another domain)
