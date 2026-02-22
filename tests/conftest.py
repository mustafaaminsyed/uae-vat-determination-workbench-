"""
Shared test fixtures and mock model helpers.

Unit tests for scoring and matching logic are pure-Python — no database
required.  We use lightweight dataclass-style mocks that mirror the fields
the scoring/matching functions access via duck-typing.
"""
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Optional


@dataclass
class MockInvoice:
    invoice_id: str = "INV-TEST-001"
    issue_date: date = field(default_factory=lambda: date(2024, 1, 15))
    amount: Decimal = field(default_factory=lambda: Decimal("1000.00"))
    currency: str = "AED"
    supplier_name: Optional[str] = None
    buyer_name: Optional[str] = None
    supplier_iban: Optional[str] = None
    buyer_iban: Optional[str] = None
    reference_token: Optional[str] = None


@dataclass
class MockTransaction:
    transaction_id: str = "TXN-TEST-001"
    booked_date: date = field(default_factory=lambda: date(2024, 1, 15))
    amount: Decimal = field(default_factory=lambda: Decimal("1000.00"))
    currency: str = "AED"
    direction: str = "CREDIT"  # plain str — scoring fn handles str and enum
    counterparty_name: Optional[str] = None
    counterparty_iban: Optional[str] = None
    reference: Optional[str] = None
    raw_description: Optional[str] = None
