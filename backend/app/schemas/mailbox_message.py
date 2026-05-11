from datetime import datetime

from pydantic import BaseModel, ConfigDict


class MailboxMessageRead(BaseModel):
    id: int
    message_id: str
    sender: str | None
    subject: str | None
    received_at: datetime | None
    snippet: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
