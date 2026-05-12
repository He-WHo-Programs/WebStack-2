from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import RedirectResponse
from httpx import HTTPError
from sqlalchemy.orm import Session

from app.api.deps import get_client_id
from app.core.config import settings
from app.db.session import get_db
from app.schemas.drive import DriveItemRead, DriveUploadResultRead
from app.schemas.drive_connection import DriveConnectionStatusRead
from app.services.drive import (
    build_google_drive_auth_url,
    disconnect_drive,
    get_drive_connection_status,
    handle_google_oauth_callback,
    list_drive_path_items,
    upload_file_to_drive_path,
)

router = APIRouter()


@router.get("/oauth/url")
def get_drive_oauth_url(client_id: str = Depends(get_client_id)) -> dict[str, str]:
    try:
        return {"url": build_google_drive_auth_url(client_id)}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/status", response_model=DriveConnectionStatusRead)
def drive_status(client_id: str = Depends(get_client_id), db: Session = Depends(get_db)) -> DriveConnectionStatusRead:
    return get_drive_connection_status(db, client_id)


@router.get("/oauth/start")
def start_drive_oauth(client_id: str = Depends(get_client_id)):
    try:
        return RedirectResponse(build_google_drive_auth_url(client_id))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/oauth/callback")
def drive_oauth_callback(code: str, state: str, db: Session = Depends(get_db)):
    try:
        client_id = handle_google_oauth_callback(db, state, code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail="No se pudo completar la conexion con Google Drive.") from exc

    redirect_target = f"{settings.google_drive_frontend_redirect_url}/?drive_connected=1&client_id={quote(client_id)}"
    return RedirectResponse(redirect_target)


@router.delete("/disconnect")
def drive_disconnect(client_id: str = Depends(get_client_id), db: Session = Depends(get_db)):
    disconnect_drive(db, client_id)
    return {"status": "disconnected"}


@router.get("/list", response_model=list[DriveItemRead])
def list_drive_items(
    path: str = Query(default="/"),
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> list[DriveItemRead]:
    try:
        return list_drive_path_items(db, client_id, path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail="No se pudo consultar Google Drive.") from exc


@router.post("/upload", response_model=DriveUploadResultRead)
async def upload_file_to_drive(
    path: str = Form(...),
    file: UploadFile = File(...),
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> DriveUploadResultRead:
    try:
        content = await file.read()
        return upload_file_to_drive_path(
            db,
            client_id,
            path,
            file.filename or "archivo",
            content,
            file.content_type or "application/octet-stream",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail="No se pudo subir el archivo a Google Drive.") from exc
