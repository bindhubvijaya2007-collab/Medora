"""Permitted data-source integrations.

Only the five approved sources are implemented: DailyMed, RxNorm, SNOMED CT,
UMLS and openFDA FAERS. Access and licence requirements are checked before any
request is made. Nothing here invents medicine or ingredient information.
"""

from data.ingestion.base import DataSourceError, LicenceRequired

__all__ = ["DataSourceError", "LicenceRequired"]
