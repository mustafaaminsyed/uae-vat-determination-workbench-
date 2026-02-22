"""
Backward-compatible imports for matching service.

Existing code imports run_matching_engine/_select_matched_transactions from
this module. The implementation now lives in app.services.matching_engine.
"""

from app.services.matching_engine import (
    _select_matched_transactions,
    run_matching_engine,
)

__all__ = ["_select_matched_transactions", "run_matching_engine"]
