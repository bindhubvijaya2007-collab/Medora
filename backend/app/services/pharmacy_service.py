"""Pharmacy discovery, availability and legitimate sourcing information.

Availability is only described as *confirmed* when a connected inventory source
reported it within the verification window. Otherwise the status says what it
actually is. MEDORA never implies live stock without a current source, never
substitutes a medicine, and never recommends unlicensed sellers.
"""

from __future__ import annotations

import math
from datetime import timedelta
from typing import Any

from app.core.authz import is_admin, require_verified_professional
from app.core.errors import NotFound, ValidationFailure
from app.core.ids import iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, medicine_service

CONFIRMED_WINDOW = timedelta(hours=24)
REPORTED_WINDOW = timedelta(hours=72)

STATUS_LABELS = {
    "confirmed": "Confirmed through a current connected inventory source",
    "reported": "Reported available but not recently verified",
    "out_of_stock": "Out of stock",
    "unknown": "Availability unknown",
    "no_integration": "No inventory integration available",
}

STATUS_SOURCES = {
    "confirmed": "connected pharmacy inventory feed",
    "reported": "pharmacy-reported availability",
    "out_of_stock": "connected pharmacy inventory feed",
    "unknown": "no current inventory report",
    "no_integration": "pharmacy does not share inventory",
}


def _haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return round(2 * radius * math.asin(math.sqrt(a)), 1)


def _availability(
    pharmacy: dict[str, Any], product: dict[str, Any] | None, now
) -> dict[str, Any]:  # noqa: ANN001
    integration = pharmacy.get("integration_type") or "none"
    if integration == "none":
        return {
            "status": "no_integration",
            "statusLabel": STATUS_LABELS["no_integration"],
            "updatedAt": None,
            "stale": False,
            "verified": False,
            "source": STATUS_SOURCES["no_integration"],
            "note": "Call the pharmacy to confirm availability. MEDORA has no inventory feed for this pharmacy.",
        }
    if not product:
        return {
            "status": "unknown",
            "statusLabel": STATUS_LABELS["unknown"],
            "updatedAt": None,
            "stale": False,
            "verified": False,
            "source": STATUS_SOURCES["unknown"],
            "note": "No current stock report for this product at this pharmacy.",
        }

    status = product.get("availability_status") or "unknown"
    reported_at = product.get("last_reported_at")
    age = (now - reported_at) if reported_at else None
    stale = bool(age and age > (CONFIRMED_WINDOW if status == "confirmed" else REPORTED_WINDOW))
    verified = status == "confirmed" and integration == "connected" and not stale

    if status == "confirmed" and stale:
        status = "reported"

    note = None
    if status == "reported":
        note = "Availability was reported but has not been verified recently. Confirm with the pharmacy before travelling."
    elif status == "out_of_stock":
        note = "This pharmacy reported the product as out of stock. MEDORA does not substitute another medicine."
    elif status == "unknown":
        note = "Availability is unknown. Confirm with the pharmacy."

    return {
        "status": status,
        "statusLabel": STATUS_LABELS.get(status, STATUS_LABELS["unknown"]),
        "updatedAt": iso(reported_at),
        "stale": stale,
        "verified": verified,
        "source": STATUS_SOURCES.get(status, STATUS_SOURCES["unknown"]),
        "note": note,
    }


def _sourcing(
    repo: Repository,
    medicine: dict[str, Any] | None,
    availability: list[dict[str, Any]],
) -> dict[str, Any]:
    confirmed = [item for item in availability if item["availability"]["status"] == "confirmed"]
    manufacturer = (medicine or {}).get("manufacturer")
    return {
        "otherPharmaciesWithConfirmedStock": [
            {"pharmacyId": item["id"], "name": item["name"], "address": item["address"]}
            for item in confirmed
        ],
        "manufacturer": manufacturer,
        "authorisedDistributors": (
            "Ask the manufacturer or the pharmacy for an authorised distributor. Verify the distributor's "
            "licence with the relevant state drug authority."
        ),
        "onlinePharmacies": (
            "Only use online sellers that are licensed and legally permitted to dispense in your jurisdiction. "
            "MEDORA does not recommend or verify individual sellers."
        ),
        "importInformation": (
            "Importing a medicine may require authorisation, a prescription and compliance with the importing "
            "country's rules. In India, the Central Drugs Standard Control Organisation (CDSCO) publishes the "
            "applicable requirements. Verify the product's ingredient, strength, formulation and regulatory "
            "status before treating an imported product as equivalent."
        ),
        "substitutionPolicy": (
            "MEDORA does not substitute another medicine. Any substitution must be reviewed by a qualified "
            "doctor or pharmacist."
        ),
        "regulator": {
            "body": "Central Drugs Standard Control Organisation (CDSCO)",
            "url": "https://cdsco.gov.in/",
        },
    }


def search(
    repo: Repository,
    *,
    query: str = "",
    medicine_id: str = "",
    ingredient: str = "",
    latitude: float | None = None,
    longitude: float | None = None,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now = utcnow()
    medicine_row = None
    matching: list[dict[str, Any]] = []

    if medicine_id:
        medicine_row = medicine_service.get_row(repo, medicine_id)
    elif ingredient:
        matches = repo.search_medicines(ingredient, limit=10)
        matching = [medicine_service.serialize_medicine(repo, row) for row in matches]
        medicine_row = matches[0] if matches else None

    medicine = medicine_service.serialize_medicine(repo, medicine_row) if medicine_row else None
    needle = (query or "").strip().lower()

    pharmacy_rows = repo.list("pharmacies", filters={"is_active": True}, order_by="name", descending=False, limit=200)
    products = repo.list("pharmacy_products", limit=5000)
    product_index: dict[tuple[str, str], dict[str, Any]] = {
        (row["pharmacy_id"], row["medicine_id"]): row for row in products
    }

    results: list[dict[str, Any]] = []
    for pharmacy in pharmacy_rows:
        haystack = f"{pharmacy.get('name') or ''} {pharmacy.get('address') or ''}".lower()
        if needle and needle not in haystack:
            continue
        product = product_index.get((pharmacy["id"], medicine_row["id"])) if medicine_row else None
        availability = _availability(pharmacy, product, now) if medicine_row else {
            "status": "unknown",
            "statusLabel": STATUS_LABELS["unknown"],
            "updatedAt": None,
            "stale": False,
            "verified": False,
            "source": STATUS_SOURCES["unknown"],
            "note": "Select a medicine to see availability.",
        }
        distance = pharmacy.get("distance_km")
        if latitude is not None and longitude is not None and pharmacy.get("latitude") is not None:
            distance = _haversine(latitude, longitude, pharmacy["latitude"], pharmacy["longitude"])
        results.append(
            {
                "id": pharmacy["id"],
                "name": pharmacy["name"],
                "address": pharmacy["address"],
                "phone": pharmacy.get("phone"),
                "hours": pharmacy.get("hours"),
                "distanceKm": distance,
                "openNow": pharmacy.get("is_open_now"),
                "integration": pharmacy.get("integration_type") or "none",
                "coords": {
                    "lat": pharmacy.get("latitude"),
                    "lng": pharmacy.get("longitude"),
                },
                "availability": availability,
            }
        )

    results.sort(key=lambda item: (item["distanceKm"] is None, item["distanceKm"] or 0))

    return {
        "medicine": medicine,
        "matchingMedicines": matching,
        "pharmacies": results,
        "source": (
            "MEDORA pharmacy directory. Availability is shown exactly as reported: only 'confirmed' "
            "means a current connected inventory source reported stock."
        ),
        "searchedAt": iso(now),
        "regulatory": {
            "body": "Central Drugs Standard Control Organisation (CDSCO)",
            "importNote": (
                "Importing medicines may require authorisation and a prescription. Check the official "
                "requirements, and verify ingredient, strength, formulation and regulatory status before "
                "treating an imported product as equivalent."
            ),
        },
        "sourcing": _sourcing(repo, medicine, results),
        "disclaimer": (
            "MEDORA does not claim live stock. Call the pharmacy to confirm availability, and never use an "
            "unlicensed seller. MEDORA does not substitute medicines."
        ),
    }


def availability(repo: Repository, medicine_id: str) -> list[dict[str, Any]]:
    medicine_service.get_row(repo, medicine_id)
    now = utcnow()
    pharmacy_rows = repo.list("pharmacies", filters={"is_active": True}, limit=200)
    products = {
        row["pharmacy_id"]: row
        for row in repo.list("pharmacy_products", filters={"medicine_id": medicine_id}, limit=1000)
    }
    return [
        {
            "pharmacyId": pharmacy["id"],
            "name": pharmacy["name"],
            **_availability(pharmacy, products.get(pharmacy["id"]), now),
        }
        for pharmacy in pharmacy_rows
    ]


def list_pharmacies(repo: Repository) -> list[dict[str, Any]]:
    rows = repo.list("pharmacies", filters={"is_active": True}, order_by="name", descending=False, limit=200)
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "address": row["address"],
            "phone": row.get("phone"),
            "hours": row.get("hours"),
            "integration": row.get("integration_type") or "none",
            "distanceKm": row.get("distance_km"),
            "openNow": row.get("is_open_now"),
        }
        for row in rows
    ]


def report_inventory(
    repo: Repository,
    professional: dict[str, Any],
    pharmacy_id: str,
    payload: dict[str, Any],
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    require_verified_professional(professional)
    if professional.get("role") != "pharmacist" and not is_admin(professional):
        raise ValidationFailure(
            details=[{"field": "role", "message": "Only a verified pharmacist or administrator can report stock."}]
        )
    pharmacy = repo.get("pharmacies", pharmacy_id)
    if not pharmacy:
        raise NotFound(detail="The selected pharmacy was not found.")
    medicine_service.get_row(repo, payload["medicine_id"])
    now = utcnow()

    product = repo.find_one(
        "pharmacy_products", pharmacy_id=pharmacy_id, medicine_id=payload["medicine_id"]
    )
    if product:
        repo.update(
            "pharmacy_products",
            product["id"],
            {
                "availability_status": payload["status"],
                "last_reported_at": now,
                "updated_at": now,
            },
        )
    else:
        product = repo.insert(
            "pharmacy_products",
            {
                "id": new_id("php"),
                "pharmacy_id": pharmacy_id,
                "medicine_id": payload["medicine_id"],
                "availability_status": payload["status"],
                "last_reported_at": now,
                "price_note": None,
                "updated_at": now,
            },
        )

    update = repo.insert(
        "pharmacy_inventory_updates",
        {
            "id": new_id("piu"),
            "pharmacy_product_id": product["id"],
            "status": payload["status"],
            "reported_by": professional["full_name"],
            "source": payload["source"],
            "reported_at": now,
            "verified": False,
            "notes": payload.get("notes"),
            "created_at": now,
        },
    )
    audit_service.record(
        repo,
        actor=professional,
        action="pharmacy.stock.reported",
        target_type="pharmacy",
        target_id=pharmacy_id,
        context=context or {},
        details={"medicineId": payload["medicine_id"], "status": payload["status"]},
    )
    return {
        "id": update["id"],
        "pharmacyId": pharmacy_id,
        "medicineId": payload["medicine_id"],
        "status": payload["status"],
        "reportedAt": iso(now),
        "verified": False,
        "note": "A professional-reported update is not a connected inventory feed; it is labelled as reported.",
    }
