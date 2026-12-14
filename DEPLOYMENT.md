# Q-SpaceNet Deployment Guide

## 1. Architecture
- **Frontend**: React + Vite + TypeScript + Three.js (`q-spacenet/frontend`) → **Vercel**
- **Backend**: FastAPI + Qiskit + AerSimulator (`q-spacenet/backend`) → **Render** (or Railway)

## 2. Deploy Backend (Render)
1. Connect your GitHub repository (`publie16/Quantum-Learn-A-Thon`) on Render.
2. Render will detect `render.yaml` automatically, or configure manually:
   - **Root Directory**: `q-spacenet/backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/api/health`
3. Set environment variables:
   - `CORS_ORIGINS`: Your Vercel URL (e.g. `https://q-spacenet.vercel.app`)
   - Optional: `FIRMS_MAP_KEY`, `N2YO_API_KEY`, `SPACETRACK_USERNAME`, `SPACETRACK_PASSWORD`

## 3. Deploy Frontend (Vercel)
1. Import `publie16/Quantum-Learn-A-Thon` in Vercel.
2. Configure:
   - **Root Directory**: `q-spacenet/frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Set Environment Variable:
   - `VITE_API_BASE_URL`: Your deployed Render backend HTTPS URL (e.g. `https://q-spacenet-api.onrender.com`)
4. Deploy. `vercel.json` handles SPA routing.
