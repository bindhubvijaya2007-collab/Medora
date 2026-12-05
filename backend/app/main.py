"""MEDORA FastAPI application factory."""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.api.router import api_router
from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.core.i18n import localize, resolve_language
from app.core.ids import new_id
from app.core.logging import configure_logging
from app.database.session import dispose_engine, get_repository

logger = logging.getLogger("medora.app")


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ANN201
    configure_logging("DEBUG" if settings.debug else "INFO")
    logger.info(
        "service_starting",
        extra={
            "context": {
                "version": __version__,
                "environment": settings.environment,
                "repository": settings.repository,
                "demoSeed": settings.demo_seed,
                "docsEnabled": settings.docs_enabled,
            }
        },
    )
    if settings.demo_seed:
        try:
            from app.seed import seed_demo_data

            repository = get_repository()
            result = seed_demo_data(repository)
            logger.info("demo_seed", extra={"context": result})
        except Exception:  # noqa: BLE001 - a missing schema must not stop the API
            logger.exception(
                "demo_seed_failed",
                extra={
                    "context": {
                        "remedy": "Apply backend/app/database/migrations/*.sql to Supabase, or run without MEDORA_DEMO_SEED."
                    }
                },
            )
    yield
    dispose_engine()


def create_app() -> FastAPI:
    app = FastAPI(
        title="MEDORA API",
        version=__version__,
        description=(
            "Backend for MEDORA, a multilingual medicine-safety prototype. "
            "Automated results are explainable decision support: they do not diagnose, "
            "prescribe, guarantee medicine safety or change prescribed treatment."
        ),
        lifespan=lifespan,
        docs_url="/docs" if settings.docs_enabled else None,
        redoc_url="/redoc" if settings.docs_enabled else None,
        openapi_url=settings.openapi_url if settings.docs_enabled else None,
        contact={"name": "MEDORA project", "url": "https://github.com/bindhubvijaya2007-collab/Medora"},
        license_info={"name": "Prototype — not for clinical use"},
    )

    register_exception_handlers(app)

    @app.middleware("http")
    async def request_context(request: Request, call_next):  # noqa: ANN001, ANN202
        request_id = request.headers.get("x-request-id") or new_id("req")
        request.state.request_id = request_id
        request.state.language = resolve_language(request.headers.get("accept-language"))
        started = time.perf_counter()

        content_length = request.headers.get("content-length")
        if content_length:
            try:
                too_large = int(content_length) > settings.max_request_bytes
            except ValueError:
                too_large = False
            if too_large:
                message = localize("errors.payload_too_large", request.state.language)
                return JSONResponse(
                    status_code=413,
                    content={
                        "code": "payload_too_large",
                        "message": message["text"],
                        "requestId": request_id,
                        "language": request.state.language,
                    },
                )

        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 1)
        response.headers["X-Request-Id"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "geolocation=(self), camera=(), microphone=()"
        response.headers["Cross-Origin-Resource-Policy"] = "same-site"
        if request.url.path.startswith(settings.api_prefix):
            response.headers.setdefault("Cache-Control", "private, no-store")
        if settings.is_production:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

        logger.info(
            "request",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response

    # Added last so CORS wraps the context middleware and handles preflight.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Accept", "Accept-Language", "X-Request-Id"],
        expose_headers=["X-Request-Id", "Content-Disposition"],
        max_age=600,
    )

    app.include_router(api_router, prefix=settings.api_prefix)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {
            "service": settings.app_name,
            "version": __version__,
            "docs": "/docs" if settings.docs_enabled else None,
            "api": settings.api_prefix,
            "prototype": True,
        }

    return app


app = create_app()
