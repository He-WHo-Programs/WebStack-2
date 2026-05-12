from datetime import timedelta

import httpx
from sqlalchemy.orm import Session

from app.models.project import Project
from app.services.drive import _get_access_token, _get_connection_or_error

CALENDAR_API_BASE_URL = "https://www.googleapis.com/calendar/v3"


def create_project_calendar_event(db: Session, client_id: str, project: Project) -> str:
    access_token = _get_calendar_access_token(db, client_id)
    payload = _build_project_event_payload(project)
    response = httpx.post(
        f"{CALENDAR_API_BASE_URL}/calendars/primary/events",
        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
        json=payload,
        timeout=20.0,
    )
    response.raise_for_status()
    event_id = response.json().get("id")
    if not event_id:
        raise ValueError("Google Calendar no devolvio un ID de evento valido.")
    return event_id


def update_project_calendar_event(db: Session, client_id: str, project: Project) -> None:
    if not project.calendar_event_id:
        return

    access_token = _get_calendar_access_token(db, client_id)
    payload = _build_project_event_payload(project)
    response = httpx.put(
        f"{CALENDAR_API_BASE_URL}/calendars/primary/events/{project.calendar_event_id}",
        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
        json=payload,
        timeout=20.0,
    )
    response.raise_for_status()


def delete_project_calendar_event(db: Session, client_id: str, event_id: str) -> None:
    access_token = _get_calendar_access_token(db, client_id)
    response = httpx.delete(
        f"{CALENDAR_API_BASE_URL}/calendars/primary/events/{event_id}",
        headers={"Authorization": f"Bearer {access_token}"},
        params={"sendUpdates": "none"},
        timeout=20.0,
    )
    response.raise_for_status()


def _get_calendar_access_token(db: Session, client_id: str) -> str:
    connection = _get_connection_or_error(db, client_id)
    return _get_access_token(connection.refresh_token)


def _build_project_event_payload(project: Project) -> dict:
    end_date_exclusive = project.end_date + timedelta(days=1)
    return {
        "summary": project.title,
        "description": project.description or "",
        "start": {"date": project.start_date.isoformat()},
        "end": {"date": end_date_exclusive.isoformat()},
        "extendedProperties": {
            "private": {
                "projectId": str(project.id),
            }
        },
    }
