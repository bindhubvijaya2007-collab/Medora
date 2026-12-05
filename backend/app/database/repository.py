"""Generic repository with PostgreSQL and in-memory implementations.

Services depend on this narrow interface instead of SQLAlchemy directly, which
keeps the clinical rule engines unit-testable without a database and keeps
ownership filtering in one place.

Both implementations support nested ``atomic()`` blocks. In PostgreSQL each
outermost block is a real transaction; in memory it is a re-entrant lock.
"""

from __future__ import annotations

import copy
import threading
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any, Iterator, Protocol

from sqlalchemy import delete as sql_delete
from sqlalchemy import func, insert as sql_insert, select, update as sql_update
from sqlalchemy.engine import Connection, Engine

from app.models import TABLES


class RepositoryError(RuntimeError):
    """Raised for programming errors such as unknown tables or columns."""


class Repository(Protocol):
    def insert(self, table: str, values: dict[str, Any]) -> dict[str, Any]: ...

    def get(self, table: str, row_id: str) -> dict[str, Any] | None: ...

    def find_one(self, table: str, **filters: Any) -> dict[str, Any] | None: ...

    def list(
        self,
        table: str,
        *,
        filters: dict[str, Any] | None = None,
        order_by: str | None = None,
        descending: bool = True,
        limit: int | None = None,
        offset: int = 0,
    ) -> list[dict[str, Any]]: ...

    def update(self, table: str, row_id: str, values: dict[str, Any]) -> dict[str, Any] | None: ...

    def delete(self, table: str, row_id: str) -> bool: ...

    def count(self, table: str, filters: dict[str, Any] | None = None) -> int: ...

    def atomic(self) -> Any: ...


def _table(table: str):
    try:
        return TABLES[table]
    except KeyError as exc:  # pragma: no cover - developer error
        raise RepositoryError(f"Unknown table: {table}") from exc


def _validate_columns(table: str, values: dict[str, Any]) -> None:
    columns = set(_table(table).c.keys())
    unknown = set(values) - columns
    if unknown:
        raise RepositoryError(f"Unknown columns for {table}: {sorted(unknown)}")


class MemoryRepository:
    """Dict-backed repository used by tests and prototype runs without a DB."""

    def __init__(self) -> None:
        self._rows: dict[str, dict[str, dict[str, Any]]] = {name: {} for name in TABLES}
        self._lock = threading.RLock()

    def _copy(self, row: dict[str, Any] | None) -> dict[str, Any] | None:
        return copy.deepcopy(row) if row is not None else None

    @contextmanager
    def atomic(self) -> Iterator[None]:
        with self._lock:
            yield

    def insert(self, table: str, values: dict[str, Any]) -> dict[str, Any]:
        _validate_columns(table, values)
        row = copy.deepcopy(values)
        if not row.get("id"):
            raise RepositoryError("insert requires an id")
        with self._lock:
            bucket = self._rows[table]
            if row["id"] in bucket:
                raise RepositoryError(f"Duplicate id for {table}: {row['id']}")
            bucket[row["id"]] = row
        return copy.deepcopy(row)

    def get(self, table: str, row_id: str) -> dict[str, Any] | None:
        with self._lock:
            return self._copy(self._rows[table].get(row_id))

    def find_one(self, table: str, **filters: Any) -> dict[str, Any] | None:
        rows = self.list(table, filters=filters, limit=1)
        return rows[0] if rows else None

    def list(
        self,
        table: str,
        *,
        filters: dict[str, Any] | None = None,
        order_by: str | None = None,
        descending: bool = True,
        limit: int | None = None,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        filters = filters or {}
        columns = set(_table(table).c.keys())
        unknown = set(filters) - columns
        if unknown:
            raise RepositoryError(f"Unknown filters for {table}: {sorted(unknown)}")
        if order_by and order_by not in columns:
            raise RepositoryError(f"Unknown order column for {table}: {order_by}")

        with self._lock:
            rows = [
                copy.deepcopy(row)
                for row in self._rows[table].values()
                if all(row.get(key) == value for key, value in filters.items())
            ]

        if order_by:
            rows.sort(key=lambda row: (row.get(order_by) is None, str(row.get(order_by))), reverse=descending)
        start = max(offset, 0)
        end = None if limit is None else start + max(limit, 0)
        return rows[start:end]

    def update(self, table: str, row_id: str, values: dict[str, Any]) -> dict[str, Any] | None:
        _validate_columns(table, values)
        with self._lock:
            row = self._rows[table].get(row_id)
            if row is None:
                return None
            row.update(copy.deepcopy(values))
            return copy.deepcopy(row)

    def delete(self, table: str, row_id: str) -> bool:
        with self._lock:
            return self._rows[table].pop(row_id, None) is not None

    def count(self, table: str, filters: dict[str, Any] | None = None) -> int:
        filters = filters or {}
        with self._lock:
            return sum(
                1
                for row in self._rows[table].values()
                if all(row.get(key) == value for key, value in filters.items())
            )

    def search_medicines(self, query: str, *, limit: int = 25) -> list[dict[str, Any]]:
        needle = " ".join((query or "").strip().lower().split())
        if not needle:
            return []
        with self._lock:
            ingredient_map = self.medicine_ingredients(list(self._rows["medicines"].keys()))
            matches: list[dict[str, Any]] = []
            for row in self._rows["medicines"].values():
                if row.get("is_active") is False:
                    continue
                pieces = [row.get("name"), row.get("brand"), row.get("manufacturer")]
                pieces.extend(
                    item.get("canonical_name") or item.get("name") or ""
                    for item in ingredient_map.get(row["id"], [])
                )
                haystack = " ".join(str(piece) for piece in pieces if piece).lower()
                if needle in haystack:
                    matches.append(copy.deepcopy(row))

        def rank(row: dict[str, Any]) -> tuple[int, str]:
            primary = f"{row.get('brand') or ''} {row.get('name') or ''}".strip().lower()
            return (0 if primary.startswith(needle) else 1, primary)

        matches.sort(key=rank)
        return matches[:limit]

    def medicine_ingredients(
        self, medicine_ids: list[str]
    ) -> dict[str, list[dict[str, Any]]]:
        wanted = set(medicine_ids)
        grouped: dict[str, list[dict[str, Any]]] = {}
        with self._lock:
            ingredient_rows = self._rows["ingredients"]
            for link in self._rows["medicine_ingredients"].values():
                if link["medicine_id"] not in wanted:
                    continue
                ingredient = ingredient_rows.get(link["ingredient_id"])
                if not ingredient:
                    continue
                grouped.setdefault(link["medicine_id"], []).append(
                    {
                        **copy.deepcopy(ingredient),
                        "role": link.get("role"),
                        "strengthValue": link.get("strength_value"),
                        "strengthUnit": link.get("strength_unit"),
                    }
                )
        for items in grouped.values():
            items.sort(key=lambda item: (item.get("role") != "active", item.get("canonical_name") or ""))
        return grouped

    # -- test helpers ------------------------------------------------------
    def reset(self) -> None:
        with self._lock:
            self._rows = {name: {} for name in TABLES}


class PostgresRepository:
    """SQLAlchemy Core repository for the Supabase PostgreSQL database."""

    def __init__(self, engine: Engine) -> None:
        self._engine = engine
        self._connection: ContextVar[Connection | None] = ContextVar(
            f"medora_connection_{id(self)}", default=None
        )

    @contextmanager
    def atomic(self) -> Iterator[None]:
        if self._connection.get() is not None:
            yield
            return
        with self._engine.begin() as connection:
            token = self._connection.set(connection)
            try:
                yield
            finally:
                self._connection.reset(token)

    @contextmanager
    def _writing(self) -> Iterator[Connection]:
        active = self._connection.get()
        if active is not None:
            yield active
            return
        with self._engine.begin() as connection:
            yield connection

    def _read(self, statement):  # noqa: ANN001, ANN202
        active = self._connection.get()
        if active is not None:
            return active.execute(statement)
        with self._engine.connect() as connection:
            return connection.execute(statement)

    def insert(self, table: str, values: dict[str, Any]) -> dict[str, Any]:
        definition = _table(table)
        _validate_columns(table, values)
        with self._writing() as connection:
            connection.execute(sql_insert(definition).values(**values))
        row = self.get(table, values["id"])
        if row is None:  # pragma: no cover - defensive
            raise RepositoryError(f"Insert into {table} did not persist")
        return row

    def get(self, table: str, row_id: str) -> dict[str, Any] | None:
        definition = _table(table)
        result = self._read(select(definition).where(definition.c.id == row_id))
        mapping = result.mappings().first()
        return dict(mapping) if mapping else None

    def find_one(self, table: str, **filters: Any) -> dict[str, Any] | None:
        definition = _table(table)
        _validate_columns(table, filters)
        statement = select(definition)
        for key, value in filters.items():
            statement = statement.where(definition.c[key] == value)
        mapping = self._read(statement.limit(1)).mappings().first()
        return dict(mapping) if mapping else None

    def list(
        self,
        table: str,
        *,
        filters: dict[str, Any] | None = None,
        order_by: str | None = None,
        descending: bool = True,
        limit: int | None = None,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        definition = _table(table)
        filters = filters or {}
        _validate_columns(table, filters)
        statement = select(definition)
        for key, value in filters.items():
            statement = statement.where(definition.c[key] == value)
        if order_by:
            if order_by not in definition.c:
                raise RepositoryError(f"Unknown order column for {table}: {order_by}")
            column = definition.c[order_by]
            statement = statement.order_by(column.desc() if descending else column.asc())
        if limit is not None:
            statement = statement.limit(limit)
        if offset:
            statement = statement.offset(offset)
        return [dict(row) for row in self._read(statement).mappings().all()]

    def update(self, table: str, row_id: str, values: dict[str, Any]) -> dict[str, Any] | None:
        definition = _table(table)
        _validate_columns(table, values)
        if not values:
            return self.get(table, row_id)
        with self._writing() as connection:
            result = connection.execute(
                sql_update(definition).where(definition.c.id == row_id).values(**values)
            )
            if result.rowcount == 0:
                return None
        return self.get(table, row_id)

    def delete(self, table: str, row_id: str) -> bool:
        definition = _table(table)
        with self._writing() as connection:
            result = connection.execute(sql_delete(definition).where(definition.c.id == row_id))
            return result.rowcount > 0

    def count(self, table: str, filters: dict[str, Any] | None = None) -> int:
        definition = _table(table)
        filters = filters or {}
        _validate_columns(table, filters)
        statement = select(func.count()).select_from(definition)
        for key, value in filters.items():
            statement = statement.where(definition.c[key] == value)
        return int(self._read(statement).scalar_one())

    def search_medicines(self, query: str, *, limit: int = 25) -> list[dict[str, Any]]:
        from sqlalchemy import or_

        medicines = _table("medicines")
        links = _table("medicine_ingredients")
        ingredients = _table("ingredients")
        needle = f"%{(query or '').strip()}%"
        if not (query or "").strip():
            return []
        statement = (
            select(medicines)
            .distinct()
            .outerjoin(links, links.c.medicine_id == medicines.c.id)
            .outerjoin(ingredients, ingredients.c.id == links.c.ingredient_id)
            .where(
                medicines.c.is_active.is_(True),
                or_(
                    medicines.c.name.ilike(needle),
                    medicines.c.brand.ilike(needle),
                    medicines.c.manufacturer.ilike(needle),
                    ingredients.c.canonical_name.ilike(needle),
                    ingredients.c.normalized_name.ilike(needle),
                ),
            )
            .limit(limit)
        )
        return [dict(row) for row in self._read(statement).mappings().all()]

    def medicine_ingredients(
        self, medicine_ids: list[str]
    ) -> dict[str, list[dict[str, Any]]]:
        if not medicine_ids:
            return {}
        links = _table("medicine_ingredients")
        ingredients = _table("ingredients")
        statement = (
            select(
                links.c.medicine_id,
                links.c.role,
                links.c.strength_value,
                links.c.strength_unit,
                ingredients,
            )
            .join(ingredients, ingredients.c.id == links.c.ingredient_id)
            .where(links.c.medicine_id.in_(medicine_ids))
        )
        grouped: dict[str, list[dict[str, Any]]] = {}
        for row in self._read(statement).mappings().all():
            data = dict(row)
            medicine_id = data.pop("medicine_id")
            role = data.pop("role")
            strength_value = data.pop("strength_value")
            strength_unit = data.pop("strength_unit")
            grouped.setdefault(medicine_id, []).append(
                {
                    **data,
                    "role": role,
                    "strengthValue": strength_value,
                    "strengthUnit": strength_unit,
                }
            )
        for items in grouped.values():
            items.sort(key=lambda item: (item.get("role") != "active", item.get("canonical_name") or ""))
        return grouped
