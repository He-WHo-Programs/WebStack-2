from datetime import datetime
import json
from urllib.parse import urlencode
from uuid import uuid4

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.drive_connection import DriveConnection
from app.schemas.drive import DriveItemRead, DriveUploadResultRead
from app.schemas.drive_connection import DriveConnectionStatusRead

DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder"
GOOGLE_WORKSPACE_EXPORTS = {
    "application/vnd.google-apps.document": ("application/pdf", ".pdf"),
    "application/vnd.google-apps.spreadsheet": (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".xlsx",
    ),
    "application/vnd.google-apps.presentation": (
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ".pptx",
    ),
    "application/vnd.google-apps.drawing": ("image/png", ".png"),
}


def has_google_oauth_config() -> bool:
    return _is_real_google_oauth_value(settings.google_drive_client_id) and _is_real_google_oauth_value(
        settings.google_drive_client_secret
    )


def build_google_drive_auth_url(client_id: str) -> str:
    if not has_google_oauth_config():
        raise ValueError(
            "Configura GOOGLE_DRIVE_CLIENT_ID y GOOGLE_DRIVE_CLIENT_SECRET reales para conectar Google Drive."
        )

    state = f"{client_id}:{uuid4().hex}"
    params = {
        "client_id": settings.google_drive_client_id,
        "redirect_uri": settings.google_drive_redirect_uri,
        "response_type": "code",
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "scope": settings.google_drive_scope,
        "state": state,
    }
    return f"{settings.google_drive_auth_url}?{urlencode(params)}"


def list_drive_path_items(db: Session, client_id: str, path: str) -> list[DriveItemRead]:
    connection = _get_connection_or_error(db, client_id)
    access_token = _get_access_token(connection.refresh_token)
    parent_id = "root"
    normalized_path = path.strip().strip("/")

    if normalized_path:
        for segment in [part.strip() for part in normalized_path.split("/") if part.strip()]:
            folder = _find_child_folder(access_token, parent_id, segment)
            if folder is None:
                raise ValueError(f"La carpeta '{segment}' no existe en la ruta '{path}'.")
            parent_id = folder["id"]

    items = _list_children(access_token, parent_id)
    return [_serialize_item(item) for item in items]


def download_drive_file(db: Session, client_id: str, file_id: str) -> tuple[str, bytes, str]:
    connection = _get_connection_or_error(db, client_id)
    access_token = _get_access_token(connection.refresh_token)
    metadata = _get_file_metadata(access_token, file_id)
    mime_type = metadata["mimeType"]

    if mime_type == DRIVE_FOLDER_MIME:
        raise ValueError("No puedes importar carpetas desde Google Drive.")

    if mime_type in GOOGLE_WORKSPACE_EXPORTS:
        export_mime, extension = GOOGLE_WORKSPACE_EXPORTS[mime_type]
        content = _export_google_workspace_file(access_token, file_id, export_mime)
        filename = _append_extension_if_missing(metadata["name"], extension)
        return filename, content, export_mime

    content = _download_blob_file(access_token, file_id)
    return metadata["name"], content, mime_type


def upload_file_to_drive_path(
    db: Session,
    client_id: str,
    path: str,
    filename: str,
    content: bytes,
    content_type: str,
) -> DriveUploadResultRead:
    connection = _get_connection_or_error(db, client_id)
    access_token = _get_access_token(connection.refresh_token)
    folder_id = _ensure_drive_path(access_token, path)
    uploaded = _upload_blob_file(access_token, folder_id, filename, content, content_type)
    return DriveUploadResultRead(
        id=uploaded["id"],
        name=uploaded["name"],
        path=_normalize_drive_path(path),
        web_view_link=uploaded.get("webViewLink"),
    )


def get_drive_connection_status(db: Session, client_id: str) -> DriveConnectionStatusRead:
    connection = db.scalar(select(DriveConnection).where(DriveConnection.client_id == client_id))
    if connection is None:
        return DriveConnectionStatusRead(connected=False)
    return DriveConnectionStatusRead(
        connected=True,
        google_email=connection.google_email,
        created_at=connection.created_at,
    )


def disconnect_drive(db: Session, client_id: str) -> None:
    connection = db.scalar(select(DriveConnection).where(DriveConnection.client_id == client_id))
    if connection is None:
        return
    db.delete(connection)
    db.commit()


def handle_google_oauth_callback(db: Session, state: str, code: str) -> str:
    client_id = _extract_client_id_from_state(state)
    token_payload = _exchange_code_for_tokens(code)
    refresh_token = token_payload.get("refresh_token")
    if not refresh_token:
        raise ValueError(
            "Google no devolvio refresh_token. Revoca el acceso anterior o vuelve a consentir la cuenta para esta app."
        )

    access_token = token_payload.get("access_token")
    if not access_token:
        raise ValueError("Google no devolvio access_token valido.")

    user_email = _get_google_user_email(access_token)
    existing = db.scalar(select(DriveConnection).where(DriveConnection.client_id == client_id))
    if existing is None:
        existing = DriveConnection(client_id=client_id, refresh_token=refresh_token)
        db.add(existing)

    existing.refresh_token = refresh_token
    existing.google_email = user_email
    existing.scope = token_payload.get("scope")
    db.commit()
    return client_id


def _get_connection_or_error(db: Session, client_id: str) -> DriveConnection:
    connection = db.scalar(select(DriveConnection).where(DriveConnection.client_id == client_id))
    if connection is None:
        raise ValueError("Conecta primero tu cuenta de Google Drive.")
    return connection


def _extract_client_id_from_state(state: str) -> str:
    if ":" not in state:
        raise ValueError("Estado OAuth invalido.")
    client_id = state.split(":", 1)[0].strip()
    if not client_id:
        raise ValueError("Estado OAuth invalido.")
    return client_id


def _exchange_code_for_tokens(code: str) -> dict:
    response = httpx.post(
        settings.google_drive_token_url,
        data={
            "code": code,
            "client_id": settings.google_drive_client_id,
            "client_secret": settings.google_drive_client_secret,
            "redirect_uri": settings.google_drive_redirect_uri,
            "grant_type": "authorization_code",
        },
        timeout=20.0,
    )
    response.raise_for_status()
    return response.json()


def _get_access_token(refresh_token: str) -> str:
    response = httpx.post(
        settings.google_drive_token_url,
        data={
            "client_id": settings.google_drive_client_id,
            "client_secret": settings.google_drive_client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        },
        timeout=20.0,
    )
    response.raise_for_status()
    token = response.json().get("access_token")
    if not token:
        raise ValueError("Google no devolvio un access_token valido para Google Drive.")
    return token


def _get_google_user_email(access_token: str) -> str | None:
    response = httpx.get(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=20.0,
    )
    response.raise_for_status()
    return response.json().get("email")


def _find_child_folder(access_token: str, parent_id: str, folder_name: str) -> dict | None:
    files = _list_files(
        access_token,
        query=(
            f"trashed = false and mimeType = '{DRIVE_FOLDER_MIME}' "
            f"and name = '{_escape_query_value(folder_name)}' and '{parent_id}' in parents"
        ),
        page_size=10,
    )
    return files[0] if files else None


def _ensure_drive_path(access_token: str, path: str) -> str:
    parent_id = "root"
    normalized_path = _normalize_drive_path(path).strip("/")
    if not normalized_path:
        return parent_id

    for segment in [part.strip() for part in normalized_path.split("/") if part.strip()]:
        existing = _find_child_folder(access_token, parent_id, segment)
        if existing is None:
            existing = _create_folder(access_token, parent_id, segment)
        parent_id = existing["id"]
    return parent_id


def _list_children(access_token: str, parent_id: str) -> list[dict]:
    return _list_files(
        access_token,
        query=f"trashed = false and '{parent_id}' in parents",
        page_size=200,
    )


def _list_files(access_token: str, query: str, page_size: int) -> list[dict]:
    params = {
        "q": query,
        "pageSize": page_size,
        "fields": "files(id,name,mimeType,webViewLink,size,modifiedTime),nextPageToken",
        "orderBy": "folder,name_natural",
        "includeItemsFromAllDrives": "true",
        "supportsAllDrives": "true",
    }
    response = httpx.get(
        f"{settings.google_drive_api_base_url}/files",
        params=params,
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=20.0,
    )
    response.raise_for_status()
    return response.json().get("files", [])


def _create_folder(access_token: str, parent_id: str, folder_name: str) -> dict:
    response = httpx.post(
        "https://www.googleapis.com/drive/v3/files",
        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
        params={"supportsAllDrives": "true", "fields": "id,name,mimeType"},
        json={
            "name": folder_name,
            "mimeType": DRIVE_FOLDER_MIME,
            "parents": [parent_id],
        },
        timeout=20.0,
    )
    response.raise_for_status()
    return response.json()


def _get_file_metadata(access_token: str, file_id: str) -> dict:
    response = httpx.get(
        f"{settings.google_drive_api_base_url}/files/{file_id}",
        params={
            "fields": "id,name,mimeType,webViewLink,size,modifiedTime",
            "supportsAllDrives": "true",
        },
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=20.0,
    )
    response.raise_for_status()
    return response.json()


def _download_blob_file(access_token: str, file_id: str) -> bytes:
    response = httpx.get(
        f"{settings.google_drive_api_base_url}/files/{file_id}",
        params={"alt": "media", "supportsAllDrives": "true"},
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=30.0,
    )
    response.raise_for_status()
    return response.content


def _upload_blob_file(access_token: str, parent_id: str, filename: str, content: bytes, content_type: str) -> dict:
    metadata = {"name": filename, "parents": [parent_id]}
    files = {
        "metadata": ("metadata", json.dumps(metadata), "application/json; charset=UTF-8"),
        "file": (filename, content, content_type),
    }
    response = httpx.post(
        "https://www.googleapis.com/upload/drive/v3/files",
        params={"uploadType": "multipart", "supportsAllDrives": "true", "fields": "id,name,webViewLink"},
        headers={"Authorization": f"Bearer {access_token}"},
        files=files,
        timeout=30.0,
    )
    response.raise_for_status()
    return response.json()


def _export_google_workspace_file(access_token: str, file_id: str, export_mime: str) -> bytes:
    response = httpx.get(
        f"{settings.google_drive_api_base_url}/files/{file_id}/export",
        params={"mimeType": export_mime},
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=30.0,
    )
    response.raise_for_status()
    return response.content


def _serialize_item(item: dict) -> DriveItemRead:
    modified_time = item.get("modifiedTime")
    return DriveItemRead(
        id=item["id"],
        name=item["name"],
        mime_type=item["mimeType"],
        kind="folder" if item["mimeType"] == DRIVE_FOLDER_MIME else "file",
        web_view_link=item.get("webViewLink"),
        size=int(item["size"]) if item.get("size") else None,
        modified_time=datetime.fromisoformat(modified_time.replace("Z", "+00:00")) if modified_time else None,
    )


def _escape_query_value(value: str) -> str:
    return value.replace("\\", "\\\\").replace("'", "\\'")


def _append_extension_if_missing(filename: str, extension: str) -> str:
    return filename if filename.lower().endswith(extension.lower()) else f"{filename}{extension}"


def _normalize_drive_path(path: str) -> str:
    trimmed = path.strip()
    if not trimmed:
        return "/"
    segments = [segment.strip() for segment in trimmed.split("/") if segment.strip()]
    return f"/{'/'.join(segments)}" if segments else "/"


def _is_real_google_oauth_value(value: str | None) -> bool:
    if value is None:
        return False
    normalized = value.strip()
    if not normalized:
        return False
    placeholders = {
        "tu-client-id",
        "tu-client-secret",
        "your-client-id",
        "your-client-secret",
        "changeme",
    }
    return normalized.lower() not in placeholders
