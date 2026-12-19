# AgriClaim Shield

Automated parametric crop insurance claim platform combining a React + Vite frontend, a FastAPI backend, agronomic ML inference, ESP32 IoT telemetry, and a hash-chained audit ledger.

## Quick Start

### Docker Compose
```bash
docker compose up --build -d
```
- Frontend: `http://localhost:5173`
- Backend API Docs: `http://localhost:8000/docs`

### Local Development
1. **Backend**:
   ```bash
   python3 -m venv backend/venv
   source backend/venv/bin/activate
   pip install -r backend/requirements.txt
   python3 -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
   ```
2. **Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev -- --host 127.0.0.1 --port 5173
   ```

## Tests
```bash
python3 -m pytest -q
```
