from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.project import ProjectAttachment

TaskStatus = Literal["pendiente", "en progreso", "completada"]


class TaskBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    client_email: EmailStr | None = None
    due_date: date | None = None
    status: TaskStatus


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    client_email: EmailStr | None = None
    due_date: date | None = None
    status: TaskStatus | None = None


class TaskRead(TaskBase):
    id: int
    attachments: list[ProjectAttachment] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
