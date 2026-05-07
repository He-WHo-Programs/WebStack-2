import io
import json
from typing import Any

from minio import Minio
from minio.error import S3Error

from app.core.config import settings


def get_storage_client() -> Minio:
    return Minio(
        settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_use_ssl,
    )


def ensure_bucket() -> None:
    client = get_storage_client()
    if not client.bucket_exists(settings.minio_bucket):
        client.make_bucket(settings.minio_bucket)


def upload_bytes(object_name: str, content: bytes, content_type: str) -> None:
    client = get_storage_client()
    client.put_object(
        settings.minio_bucket,
        object_name,
        io.BytesIO(content),
        length=len(content),
        content_type=content_type,
    )


def get_object(object_name: str):
    client = get_storage_client()
    return client.get_object(settings.minio_bucket, object_name)


def remove_object(object_name: str | None) -> None:
    if not object_name:
        return
    client = get_storage_client()
    try:
        client.remove_object(settings.minio_bucket, object_name)
    except S3Error:
        return


def serialize_attachment(
    attachment_id: str,
    filename: str,
    object_name: str,
    content_type: str,
    size: int,
) -> dict[str, Any]:
    return {
        "id": attachment_id,
        "filename": filename,
        "object_name": object_name,
        "content_type": content_type,
        "size": size,
    }
