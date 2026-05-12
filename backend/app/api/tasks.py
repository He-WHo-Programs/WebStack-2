from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import or_, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.api.common import database_unavailable_error
from app.api.deps import get_client_id
from app.db.session import get_db
from app.models.task import Task
from app.schemas.drive import DriveImportRequest
from app.schemas.task import TaskCreate, TaskRead, TaskUpdate
from app.services.drive import download_drive_file
from app.services.mail import get_notification_recipient, send_completion_email
from app.services.search import TASKS_COLLECTION, delete_document, search_documents, upsert_document
from app.services.storage import get_object, remove_object, serialize_attachment, upload_bytes

router = APIRouter()


@router.get("", response_model=list[TaskRead])
def list_tasks(
    db: Session = Depends(get_db),
    task_status: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, min_length=1),
) -> list[Task]:
    try:
        statement = select(Task).order_by(Task.created_at.desc(), Task.id.desc())
        if task_status:
            statement = statement.where(Task.status == task_status)
        if q:
            try:
                ids = search_documents(
                    TASKS_COLLECTION,
                    q,
                    "title,description",
                    f"status:={task_status}" if task_status else None,
                )
            except Exception:
                ids = []
            if ids:
                statement = statement.where(Task.id.in_([int(task_id) for task_id in ids]))
            else:
                statement = statement.where(
                    or_(
                        Task.title.ilike(f"%{q}%"),
                        Task.description.ilike(f"%{q}%"),
                    )
                )
        return list(db.scalars(statement))
    except OperationalError as exc:
        raise database_unavailable_error() from exc


@router.post("", response_model=TaskRead, status_code=status.HTTP_201_CREATED)
def create_task(payload: TaskCreate, db: Session = Depends(get_db)) -> Task:
    try:
        task = Task(**payload.model_dump())
        db.add(task)
        db.commit()
        db.refresh(task)
        try:
            sync_task(task)
        except Exception:
            pass
        return task
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc


@router.put("/{task_id}", response_model=TaskRead)
def update_task(task_id: int, payload: TaskUpdate, db: Session = Depends(get_db)) -> Task:
    try:
        task = db.get(Task, task_id)
    except OperationalError as exc:
        raise database_unavailable_error() from exc

    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(task, field, value)

    try:
        db.commit()
        db.refresh(task)
        try:
            sync_task(task)
        except Exception:
            pass
        return task
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, db: Session = Depends(get_db)) -> None:
    try:
        task = db.get(Task, task_id)
        if task is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")
        for attachment in task.attachments:
            remove_object(attachment.get("object_name"))
        db.delete(task)
        db.commit()
        try:
            delete_document(TASKS_COLLECTION, str(task_id))
        except Exception:
            pass
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc


@router.post("/{task_id}/attachments", response_model=TaskRead)
async def upload_task_attachment(task_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")

    content = await file.read()
    attachment_id = str(uuid4())
    object_name = f"tasks/{task_id}/attachments/{attachment_id}-{file.filename}"
    upload_bytes(object_name, content, file.content_type or "application/octet-stream")
    attachments = list(task.attachments or [])
    attachments.append(
        serialize_attachment(
            attachment_id=attachment_id,
            filename=file.filename or "archivo",
            object_name=object_name,
            content_type=file.content_type or "application/octet-stream",
            size=len(content),
        )
    )
    task.attachments = attachments
    db.commit()
    db.refresh(task)
    try:
        sync_task(task)
    except Exception:
        pass
    return task


@router.post("/{task_id}/attachments/from-drive", response_model=TaskRead)
def import_task_attachment_from_drive(
    task_id: int,
    payload: DriveImportRequest,
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")

    try:
        filename, content, content_type = download_drive_file(db, client_id, payload.file_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    attachment_id = str(uuid4())
    object_name = f"tasks/{task_id}/attachments/{attachment_id}-{filename}"
    upload_bytes(object_name, content, content_type)
    attachments = list(task.attachments or [])
    attachments.append(
        serialize_attachment(
            attachment_id=attachment_id,
            filename=filename,
            object_name=object_name,
            content_type=content_type,
            size=len(content),
        )
    )
    task.attachments = attachments
    db.commit()
    db.refresh(task)
    try:
        sync_task(task)
    except Exception:
        pass
    return task


@router.get("/{task_id}/attachments/{attachment_id}")
def get_task_attachment(task_id: int, attachment_id: str, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")

    attachment = next((item for item in (task.attachments or []) if item["id"] == attachment_id), None)
    if attachment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Archivo no encontrado")

    response = get_object(attachment["object_name"])
    headers = {"Content-Disposition": f'attachment; filename="{attachment["filename"]}"'}
    return StreamingResponse(response.stream(32 * 1024), media_type=attachment["content_type"], headers=headers)


def sync_task(task: Task) -> None:
    upsert_document(
        TASKS_COLLECTION,
        {
            "id": str(task.id),
            "title": task.title,
            "description": task.description or "",
            "status": task.status,
        },
    )


@router.post("/{task_id}/notify-client")
def notify_task_client(task_id: int, db: Session = Depends(get_db)) -> dict[str, str]:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")
    if task.status != "completada" or not task.client_email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="La tarea debe estar completada y tener email_cliente.")

    try:
        send_completion_email(
            get_notification_recipient(),
            f"Tarea completada: {task.title}",
            f"Prueba de notificacion.\n\nLa tarea \"{task.title}\" ha sido completada.\nCliente configurado: {task.client_email}.",
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "sent"}
