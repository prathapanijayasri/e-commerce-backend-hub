# Real-Time Deployment Guide (`docs/REALTIME_DEPLOYMENT.md`)

## Hosting Topology
- **Vercel serverless functions (`api/index.js`) do NOT host persistent Socket.IO connections.**
- Run `backend/server.js` on a persistent Node.js host (e.g., Render Web Service via `render.yaml`) to enable Socket.IO.
- When `VITE_REALTIME_ENABLED` is unset in production, the frontend automatically uses **authenticated REST polling** (every 12s while visible; stops on completed/cancelled/legacy orders).

## Environment Variables
**Backend (`render.yaml` / Render dashboard):**
- `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `PORT` (provided by Render)
- `REALTIME_ENABLED=true`
- `CORS_ORIGINS=https://e-commerce-backend-hub.vercel.app`

**Frontend (Vercel):**
- `VITE_API_URL=https://<your-render-service>.onrender.com`
- `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
- `VITE_REALTIME_ENABLED=true`

## Single-Instance Limitation & Scaling
The default in-memory Socket.IO adapter supports a **single persistent backend instance**. Route REST order mutations and Socket.IO connections through the same instance. For multi-instance horizontal scaling, add a Redis-compatible Socket.IO adapter or MongoDB change streams/transactional outbox in a future phase.
