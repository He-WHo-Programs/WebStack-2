# Gestor de Proyectos

Aplicacion simple con PostgreSQL, FastAPI, Alembic, React y componentes estilo shadcn/ui.

## Requisitos

- Python 3.11+
- Node.js 20+
- Docker Desktop para PostgreSQL

## Backend

```powershell
docker compose up -d postgres minio typesense
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

API: http://127.0.0.1:8000
MinIO API: http://127.0.0.1:9010
MinIO Console: http://127.0.0.1:9011
TypeSense: http://127.0.0.1:8108/health

## Frontend

```powershell
cd frontend
npm install
npm run dev
```

App: http://127.0.0.1:5173

## Variables

El backend lee `DATABASE_URL`. Si no se define, usa:

```text
postgresql+psycopg://postgres:postgres@localhost:5432/project_manager
```

## Google Drive

La app permite que cada navegador conecte su propia cuenta de Google Drive mediante OAuth y luego liste e importe archivos.

Configura estas variables en `backend/.env`:

```text
GOOGLE_DRIVE_CLIENT_ID=
GOOGLE_DRIVE_CLIENT_SECRET=
GOOGLE_DRIVE_REDIRECT_URI=http://127.0.0.1:8000/api/drive/oauth/callback
GOOGLE_DRIVE_FRONTEND_REDIRECT_URL=http://127.0.0.1:5173
```

Pasos en Google Cloud:

1. Activa Google Drive API en tu proyecto.
2. Crea credenciales OAuth 2.0 de tipo Web application.
3. Añade como redirect URI autorizado:
   `http://127.0.0.1:8000/api/drive/oauth/callback`
4. Copia `CLIENT_ID` y `CLIENT_SECRET` al `.env` del backend.

Después, en la web usa el botón `Conectar Google Drive`.
