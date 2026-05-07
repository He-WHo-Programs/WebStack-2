from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.task import Task
from app.schemas.task import TaskCreate, TaskRead, TaskUpdate

router = APIRouter()


def database_unavailable_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="No se pudo conectar con PostgreSQL. Inicia la base de datos y ejecuta las migraciones.",
    )


@router.get("", response_model=list[TaskRead])
def list_tasks(
    db: Session = Depends(get_db),
    task_status: str | None = Query(default=None, alias="status"),
) -> list[Task]:
    try:
        statement = select(Task).order_by(Task.created_at.desc(), Task.id.desc())
        if task_status:
            statement = statement.where(Task.status == task_status)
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
        db.delete(task)
        db.commit()
    except OperationalError as exc:
        db.rollback()
        raise database_unavailable_error() from exc
