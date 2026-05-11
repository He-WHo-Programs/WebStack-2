from datetime import date, datetime
from decimal import Decimal

from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

ProjectStatus = Literal["pendiente", "en progreso", "completada"]


class ProjectBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    client_email: EmailStr | None = None
    calendar_event_id: str | None = Field(default=None, max_length=255)
    price: Decimal = Field(..., ge=0, max_digits=12, decimal_places=2)
    type: str = Field(..., min_length=1, max_length=40)
    status: ProjectStatus = "pendiente"
    start_date: date
    end_date: date

    @field_validator("end_date")
    @classmethod
    def end_date_must_not_precede_start(cls, end_date: date, info) -> date:
        start_date = info.data.get("start_date")
        if start_date and end_date < start_date:
            raise ValueError("La fecha de fin no puede ser anterior a la fecha de inicio")
        return end_date


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    client_email: EmailStr | None = None
    calendar_event_id: str | None = Field(default=None, max_length=255)
    price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    type: str | None = Field(default=None, min_length=1, max_length=40)
    status: ProjectStatus | None = None
    start_date: date | None = None
    end_date: date | None = None


class ProjectAttachment(BaseModel):
    id: str
    filename: str
    object_name: str
    content_type: str
    size: int


class ProjectRead(ProjectBase):
    id: int
    logo_filename: str | None = None
    logo_url: str | None = None
    attachments: list[ProjectAttachment] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
