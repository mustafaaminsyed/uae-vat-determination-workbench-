from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, field_validator


class InvoiceCreate(BaseModel):
    invoice_id: str
    issue_date: date
    amount: Decimal
    currency: str = "AED"
    supplier_name: Optional[str] = None
    buyer_name: Optional[str] = None
    supplier_iban: Optional[str] = None
    buyer_iban: Optional[str] = None
    reference_token: Optional[str] = None

    @field_validator("amount")
    @classmethod
    def amount_positive(cls, v: Decimal) -> Decimal:
        if v <= 0:
            raise ValueError("amount must be positive")
        return v.quantize(Decimal("0.01"))

    @field_validator("currency")
    @classmethod
    def currency_upper(cls, v: str) -> str:
        return v.strip().upper()


class InvoiceRead(InvoiceCreate):
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class InvoiceSummary(BaseModel):
    """Flat summary row used by the invoice list endpoint."""
    invoice_id: str
    issue_date: str
    amount: str
    currency: str
    supplier_name: Optional[str] = None
    buyer_name: Optional[str] = None
    supplier_iban: Optional[str] = None
    status: str                          # PAID / PARTIAL / UNPAID / NO_MATCH
    confidence_score: int
    matched_amount: Optional[str] = None
    transaction_count: int
