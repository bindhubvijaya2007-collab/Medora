"""Aggregate API router."""

from fastapi import APIRouter

from app.api import (
    routes_admin,
    routes_auth,
    routes_medicine,
    routes_pharmacy,
    routes_professional,
    routes_profile,
    routes_reports,
    routes_system,
)

api_router = APIRouter()
api_router.include_router(routes_system.router)
api_router.include_router(routes_auth.router)
api_router.include_router(routes_profile.router)
api_router.include_router(routes_medicine.router)
api_router.include_router(routes_reports.router)
api_router.include_router(routes_pharmacy.router)
api_router.include_router(routes_professional.router)
api_router.include_router(routes_admin.router)
