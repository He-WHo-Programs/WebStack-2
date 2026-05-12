from datetime import datetime

from pydantic import BaseModel


class DriveConnectionStatusRead(BaseModel):
    connected: bool
    google_email: str | None = None
    created_at: datetime | None = None
