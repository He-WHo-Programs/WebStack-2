from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class DriveItemRead(BaseModel):
    id: str
    name: str
    mime_type: str
    kind: Literal["folder", "file"]
    web_view_link: str | None = None
    size: int | None = None
    modified_time: datetime | None = None


class DriveImportRequest(BaseModel):
    file_id: str


class DriveUploadResultRead(BaseModel):
    id: str
    name: str
    path: str
    web_view_link: str | None = None
