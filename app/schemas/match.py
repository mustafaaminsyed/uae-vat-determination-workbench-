import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import BaseModel

from app.db.models import MatchStatus


class MatchResultRead(BaseModel):
    id: uuid.UUID
    invoice_id: str
    # transaction_id removed — use matched_transactions list on InvoiceStatusResponse
    status: MatchStatus
    matched_amount: Optional[Decimal] = None
    confidence_score: int
    match_reasons: Optional[list[str]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class MatchedTransactionDetail(BaseModel):
    """Per-transaction detail returned in the status endpoint."""

    transaction_id: str
    booked_date: str
    amount: str
    currency: str
    direction: str
    counterparty_name: Optional[str] = None
    counterparty_iban: Optional[str] = None
    reference: Optional[str] = None
    raw_description: Optional[str] = None
    # matching metadata
    attributed_amount: str
    confidence_score: int
    match_reasons: list[str]


class InvoiceStatusResponse(BaseModel):
    invoice: dict[str, Any]
    match_result: Optional[MatchResultRead] = None
    matched_transactions: list[MatchedTransactionDetail] = []


class IngestionResult(BaseModel):
    inserted: int
    updated: int
    errors: list[str] = []


class MatchRunResult(BaseModel):
    total: int
    paid: int
    partial: int
    unpaid: int
