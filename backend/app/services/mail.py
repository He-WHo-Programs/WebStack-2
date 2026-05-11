import email
import imaplib
import smtplib
from datetime import datetime
from email.header import decode_header, make_header
from email.message import EmailMessage
from email.utils import parsedate_to_datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.mailbox_message import MailboxMessage


def has_mail_credentials() -> bool:
    return bool(settings.mail_username and settings.mail_password)


def send_completion_email(recipient: str, subject: str, body: str) -> None:
    if not has_mail_credentials():
        raise ValueError("Configura GMAIL_USERNAME y GMAIL_APP_PASSWORD para enviar correos.")

    message = EmailMessage()
    message["From"] = settings.mail_username
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)

    with smtplib.SMTP(settings.gmail_smtp_host, settings.gmail_smtp_port, timeout=20) as smtp:
        smtp.starttls()
        smtp.login(settings.mail_username, settings.mail_password)
        smtp.send_message(message)


def get_notification_recipient() -> str:
    if not settings.mail_username:
        raise ValueError("Configura GMAIL_USERNAME y GMAIL_APP_PASSWORD para enviar correos.")
    return settings.mail_username


def sync_mailbox(db: Session, limit: int = 25) -> int:
    if not has_mail_credentials():
        return 0

    synced = 0
    with imaplib.IMAP4_SSL(settings.gmail_imap_host, settings.gmail_imap_port) as imap:
        imap.login(settings.mail_username, settings.mail_password)
        imap.select("INBOX")
        status, data = imap.search(None, "ALL")
        if status != "OK":
            return 0

        message_numbers = data[0].split()[-limit:]
        for number in reversed(message_numbers):
            fetch_status, payload = imap.fetch(number, "(RFC822)")
            if fetch_status != "OK" or not payload or not payload[0]:
                continue

            raw = payload[0][1]
            parsed = email.message_from_bytes(raw)
            message_id = parsed.get("Message-ID")
            if not message_id:
                continue

            existing = db.scalar(select(MailboxMessage).where(MailboxMessage.message_id == message_id))
            if existing:
                continue

            sender = _decode_header(parsed.get("From"))
            subject = _decode_header(parsed.get("Subject"))
            received_at = _parse_date(parsed.get("Date"))
            snippet = _extract_snippet(parsed)

            db.add(
                MailboxMessage(
                    message_id=message_id,
                    sender=sender,
                    subject=subject,
                    received_at=received_at,
                    snippet=snippet,
                )
            )
            synced += 1

        db.commit()
    return synced


def _decode_header(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return str(make_header(decode_header(value)))
    except Exception:
        return value


def _parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return parsedate_to_datetime(value)
    except Exception:
        return None


def _extract_snippet(message) -> str | None:
    if message.is_multipart():
        for part in message.walk():
            if part.get_content_type() == "text/plain" and "attachment" not in str(part.get("Content-Disposition", "")):
                payload = part.get_payload(decode=True)
                if payload:
                    return payload.decode(part.get_content_charset() or "utf-8", errors="replace")[:500]
    else:
        payload = message.get_payload(decode=True)
        if payload:
            return payload.decode(message.get_content_charset() or "utf-8", errors="replace")[:500]
    return None
