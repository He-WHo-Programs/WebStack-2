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
MinIO Console: http://127.0.0.1:9001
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
