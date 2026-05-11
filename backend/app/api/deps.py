from fastapi import Header, HTTPException, Query


def get_client_id(
    x_client_id_header: str | None = Header(default=None, alias="X-Client-Id"),
    x_client_id_query: str | None = Query(default=None, alias="x_client_id"),
) -> str:
    client_id = x_client_id_header or x_client_id_query
    if not client_id:
        raise HTTPException(status_code=400, detail="Falta la identidad del navegador para Google Drive.")
    return client_id
