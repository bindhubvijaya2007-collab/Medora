"""Ingestion CLI.

Run from the backend directory:

    python -m data.ingestion.cli --source dailymed --query metformin --limit 5
    python -m data.ingestion.cli --source rxnorm --query metformin
    python -m data.ingestion.cli --source faers --query metformin
    python -m data.ingestion.cli --source umls --query metformin
    python -m data.ingestion.cli --list-status

The CLI never invents data. A source that is unreachable or unlicensed is
recorded as a failed/not-configured ingestion run and reported honestly.
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Sequence

from data.ingestion.ingest import INGESTORS, configuration_status, default_repository


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="MEDORA permitted data-source ingestion")
    parser.add_argument("--source", choices=sorted(INGESTORS), help="Approved data source")
    parser.add_argument("--query", help="Medicine / term to look up")
    parser.add_argument("--limit", type=int, default=10, help="Maximum records (1-100)")
    parser.add_argument("--list-status", action="store_true", help="Show source configuration status")
    parser.add_argument("--dry-run", action="store_true", help="Fetch but do not write to the database")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.list_status:
        print(json.dumps(configuration_status(), indent=2))
        return 0

    if not args.source or not args.query:
        parser.error("--source and --query are required unless --list-status is used")

    limit = max(1, min(args.limit, 100))
    repository = default_repository()

    if args.dry_run:
        # A dry run deliberately uses the in-memory repository so nothing is
        # written, then reports what would have been stored.
        from app.database.repository import MemoryRepository

        repository = MemoryRepository()

    result = INGESTORS[args.source](repository, args.query, limit=limit)
    print(json.dumps(result, indent=2, default=str))
    if args.dry_run:
        print("\nDRY RUN: results were written to an in-memory repository and discarded.")
    return 0 if result["status"] in {"completed", "completed_with_warnings"} else 1


if __name__ == "__main__":
    sys.exit(main())
