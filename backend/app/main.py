from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.drive import router as drive_router
from app.api.mailbox import router as mailbox_router
from app.api.projects import router as projects_router
from app.api.tasks import router as tasks_router
from app.core.config import settings
from app.services.search import ensure_collections
from app.services.storage import ensure_bucket

app = FastAPI(title="Gestor de Proyectos API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.on_event("startup")
def startup() -> None:
    try:
        ensure_bucket()
    except Exception:
        pass
    try:
        ensure_collections()
    except Exception:
        pass


app.include_router(projects_router, prefix="/api/projects", tags=["projects"])
app.include_router(tasks_router, prefix="/api/tasks", tags=["tasks"])
app.include_router(mailbox_router, prefix="/api/mailbox", tags=["mailbox"])
app.include_router(drive_router, prefix="/api/drive", tags=["drive"])
