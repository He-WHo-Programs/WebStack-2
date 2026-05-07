from fastapi import HTTPException, status


def database_unavailable_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="No se pudo conectar con PostgreSQL. Inicia la base de datos y ejecuta las migraciones.",
    )
