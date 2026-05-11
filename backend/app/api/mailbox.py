from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.mailbox_message import MailboxMessage
from app.schemas.mailbox_message import MailboxMessageRead
from app.services.mail import sync_mailbox

router = APIRouter()


@router.get("/messages", response_model=list[MailboxMessageRead])
def list_messages(db: Session = Depends(get_db)) -> list[MailboxMessage]:
    statement = select(MailboxMessage).order_by(MailboxMessage.received_at.desc().nullslast(), MailboxMessage.id.desc())
    return list(db.scalars(statement))


@router.post("/sync")
def sync_messages(db: Session = Depends(get_db)) -> dict[str, int]:
    synced = sync_mailbox(db)
    return {"synced": synced}
