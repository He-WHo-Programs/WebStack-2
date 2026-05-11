from typing import Any

import httpx

from app.core.config import settings


PROJECTS_COLLECTION = "projects"
TASKS_COLLECTION = "tasks"


def _headers() -> dict[str, str]:
    return {"X-TYPESENSE-API-KEY": settings.typesense_api_key, "Content-Type": "application/json"}


def ensure_collections() -> None:
    schemas = [
        {
            "name": PROJECTS_COLLECTION,
            "fields": [
                {"name": "id", "type": "string"},
                {"name": "title", "type": "string"},
                {"name": "description", "type": "string", "optional": True},
                {"name": "type", "type": "string", "facet": True},
                {"name": "status", "type": "string", "facet": True},
            ],
        },
        {
            "name": TASKS_COLLECTION,
            "fields": [
                {"name": "id", "type": "string"},
                {"name": "title", "type": "string"},
                {"name": "description", "type": "string", "optional": True},
                {"name": "status", "type": "string", "facet": True},
            ],
        },
    ]
    with httpx.Client(base_url=settings.typesense_base_url, timeout=5.0) as client:
        for schema in schemas:
            response = client.get(f"/collections/{schema['name']}", headers=_headers())
            if response.status_code == 404:
                client.post("/collections", headers=_headers(), json=schema).raise_for_status()
            else:
                response.raise_for_status()


def upsert_document(collection: str, document: dict[str, Any]) -> None:
    with httpx.Client(base_url=settings.typesense_base_url, timeout=5.0) as client:
        client.post(
            f"/collections/{collection}/documents",
            headers=_headers(),
            params={"action": "upsert"},
            json=document,
        ).raise_for_status()


def delete_document(collection: str, document_id: str) -> None:
    with httpx.Client(base_url=settings.typesense_base_url, timeout=5.0) as client:
        response = client.delete(f"/collections/{collection}/documents/{document_id}", headers=_headers())
        if response.status_code not in (200, 404):
            response.raise_for_status()


def search_documents(collection: str, query: str, query_by: str, filter_by: str | None = None) -> list[str]:
    params: dict[str, str] = {"q": query, "query_by": query_by}
    if filter_by:
        params["filter_by"] = filter_by
    with httpx.Client(base_url=settings.typesense_base_url, timeout=5.0) as client:
        response = client.get(f"/collections/{collection}/documents/search", headers=_headers(), params=params)
        response.raise_for_status()
        hits = response.json().get("hits", [])
    return [hit["document"]["id"] for hit in hits]
