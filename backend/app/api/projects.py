from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from httpx import HTTPError
from sqlalchemy import or_, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.api.common import database_unavailable_error
from app.api.deps import get_client_id
from app.db.session import get_db
from app.models.project import Project
from app.schemas.drive import DriveImportRequest
from app.schemas.project import ProjectCreate, ProjectRead, ProjectUpdate
from app.services.calendar import create_project_calendar_event, delete_project_calendar_event, update_project_calendar_event
from app.services.drive import download_drive_file
from app.services.mail import get_notification_recipient, send_completion_email
from app.services.search import PROJECTS_COLLECTION, delete_document, search_documents, upsert_document
from app.services.storage import get_object, remove_object, serialize_attachment, upload_bytes

router = APIRouter()


@router.get("", response_model=list[ProjectRead])
def list_projects(
    db: Session = Depends(get_db),
    project_type: str | None = Query(default=None, alias="type"),
    q: str | None = Query(default=None, min_length=1),
) -> list[Project]:
    try:
        statement = select(Project).order_by(Project.start_date.desc(), Project.id.desc())
        if project_type:
            statement = statement.where(Project.type == project_type)
        if q:
            try:
                ids = search_documents(
                    PROJECTS_COLLECTION,
                    q,
                    "title,description",
                    f"type:={project_type}" if project_type else None,
                )
            except Exception:
                ids = []
            if ids:
                statement = statement.where(Project.id.in_([int(project_id) for project_id in ids]))
            else:
                statement = statement.where(
                    or_(
                        Project.title.ilike(f"%{q}%"),
                        Project.description.ilike(f"%{q}%"),
                    )
                )
        return list(db.scalars(statement))
    except OperationalError as exc:
        raise database_unavailable_error() from exc


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> Project:
    try:
        project = Project(**payload.model_dump())
        db.add(project)
        db.commit()
        db.refresh(project)
        if not project.calendar_event_id:
            try:
                project.calendar_event_id = create_project_calendar_event(db, client_id, project)
                db.commit()
                db.refresh(project)
            except (ValueError, HTTPError):
                pass
        try:
            sync_project(project)
        except Exception:
            pass
        return project
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(project_id: int, db: Session = Depends(get_db)) -> Project:
    try:
        project = db.get(Project, project_id)
        if project is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")
        return project
    except OperationalError as exc:
        raise database_unavailable_error() from exc


@router.put("/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> Project:
    try:
        project = db.get(Project, project_id)
    except OperationalError as exc:
        raise database_unavailable_error() from exc

    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")

    update_data = payload.model_dump(exclude_unset=True)
    previous_calendar_event_id = project.calendar_event_id
    calendar_event_id_was_updated = "calendar_event_id" in update_data
    start_date = update_data.get("start_date", project.start_date)
    end_date = update_data.get("end_date", project.end_date)
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La fecha de fin no puede ser anterior a la fecha de inicio",
        )

    for field, value in update_data.items():
        setattr(project, field, value)

    try:
        db.commit()
        db.refresh(project)
        if project.calendar_event_id and project.calendar_event_id == previous_calendar_event_id:
            try:
                update_project_calendar_event(db, client_id, project)
            except (ValueError, HTTPError):
                pass
        elif not project.calendar_event_id and not previous_calendar_event_id and not calendar_event_id_was_updated:
            try:
                project.calendar_event_id = create_project_calendar_event(db, client_id, project)
                db.commit()
                db.refresh(project)
            except (ValueError, HTTPError):
                pass
        try:
            sync_project(project)
        except Exception:
            pass
        return project
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, client_id: str = Depends(get_client_id), db: Session = Depends(get_db)) -> None:
    try:
        project = db.get(Project, project_id)
        if project is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")
        remove_object(project.logo_object_name)
        for attachment in project.attachments:
            remove_object(attachment.get("object_name"))
        if project.calendar_event_id:
            try:
                delete_project_calendar_event(db, client_id, project.calendar_event_id)
            except (ValueError, HTTPError):
                pass
        db.delete(project)
        db.commit()
        try:
            delete_document(PROJECTS_COLLECTION, str(project_id))
        except Exception:
            pass
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc


@router.post("/{project_id}/logo", response_model=ProjectRead)
async def upload_project_logo(project_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")

    content = await file.read()
    object_name = f"projects/{project_id}/logo/{uuid4()}-{file.filename}"
    upload_bytes(object_name, content, file.content_type or "application/octet-stream")
    remove_object(project.logo_object_name)
    project.logo_object_name = object_name
    project.logo_filename = file.filename
    project.logo_content_type = file.content_type
    db.commit()
    db.refresh(project)
    try:
        sync_project(project)
    except Exception:
        pass
    return project


@router.post("/{project_id}/attachments", response_model=ProjectRead)
async def upload_project_attachment(project_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")

    content = await file.read()
    attachment_id = str(uuid4())
    object_name = f"projects/{project_id}/attachments/{attachment_id}-{file.filename}"
    upload_bytes(object_name, content, file.content_type or "application/octet-stream")
    attachments = list(project.attachments or [])
    attachments.append(
        serialize_attachment(
            attachment_id=attachment_id,
            filename=file.filename or "archivo",
            object_name=object_name,
            content_type=file.content_type or "application/octet-stream",
            size=len(content),
        )
    )
    project.attachments = attachments
    db.commit()
    db.refresh(project)
    try:
        sync_project(project)
    except Exception:
        pass
    return project


@router.post("/{project_id}/logo/from-drive", response_model=ProjectRead)
def import_project_logo_from_drive(
    project_id: int,
    payload: DriveImportRequest,
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")

    try:
        filename, content, content_type = download_drive_file(db, client_id, payload.file_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    object_name = f"projects/{project_id}/logo/{uuid4()}-{filename}"
    upload_bytes(object_name, content, content_type)
    remove_object(project.logo_object_name)
    project.logo_object_name = object_name
    project.logo_filename = filename
    project.logo_content_type = content_type
    db.commit()
    db.refresh(project)
    try:
        sync_project(project)
    except Exception:
        pass
    return project


@router.post("/{project_id}/attachments/from-drive", response_model=ProjectRead)
def import_project_attachment_from_drive(
    project_id: int,
    payload: DriveImportRequest,
    client_id: str = Depends(get_client_id),
    db: Session = Depends(get_db),
) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")

    try:
        filename, content, content_type = download_drive_file(db, client_id, payload.file_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    attachment_id = str(uuid4())
    object_name = f"projects/{project_id}/attachments/{attachment_id}-{filename}"
    upload_bytes(object_name, content, content_type)
    attachments = list(project.attachments or [])
    attachments.append(
        serialize_attachment(
            attachment_id=attachment_id,
            filename=filename,
            object_name=object_name,
            content_type=content_type,
            size=len(content),
        )
    )
    project.attachments = attachments
    db.commit()
    db.refresh(project)
    try:
        sync_project(project)
    except Exception:
        pass
    return project


@router.get("/{project_id}/logo")
def get_project_logo(project_id: int, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if project is None or not project.logo_object_name:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Logo no encontrado")

    response = get_object(project.logo_object_name)
    return StreamingResponse(response.stream(32 * 1024), media_type=project.logo_content_type or "application/octet-stream")


@router.get("/{project_id}/attachments/{attachment_id}")
def get_project_attachment(project_id: int, attachment_id: str, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")

    attachment = next((item for item in (project.attachments or []) if item["id"] == attachment_id), None)
    if attachment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Archivo no encontrado")

    response = get_object(attachment["object_name"])
    headers = {"Content-Disposition": f'attachment; filename="{attachment["filename"]}"'}
    return StreamingResponse(response.stream(32 * 1024), media_type=attachment["content_type"], headers=headers)


def sync_project(project: Project) -> None:
    upsert_document(
        PROJECTS_COLLECTION,
        {
            "id": str(project.id),
            "title": project.title,
            "description": project.description or "",
            "type": project.type,
            "status": project.status,
        },
    )


@router.post("/{project_id}/notify-client")
def notify_project_client(project_id: int, db: Session = Depends(get_db)) -> dict[str, str]:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")
    if project.status != "completada" or not project.client_email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="El proyecto debe estar completado y tener email_cliente.")

    try:
        send_completion_email(
            get_notification_recipient(),
            f"Proyecto completado: {project.title}",
            f"Prueba de notificacion.\n\nEl proyecto \"{project.title}\" ha sido completado.\nCliente configurado: {project.client_email}.",
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "sent"}
