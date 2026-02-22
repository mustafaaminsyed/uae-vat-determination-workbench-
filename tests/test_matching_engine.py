from datetime import date
from decimal import Decimal

from app.services.matching_engine import THRESHOLD_SCORE, compute_confidence_score
from tests.conftest import MockInvoice, MockTransaction


def test_confidence_uses_amount_date_and_reference():
    invoice = MockInvoice(
        invoice_id="INV-1001",
        issue_date=date(2024, 1, 10),
        amount=Decimal("1000.00"),
    )
    txn = MockTransaction(
        amount=Decimal("1000.00"),
        booked_date=date(2024, 1, 11),
        direction="CREDIT",
        reference="Payment for INV-1001",
    )
    score, reasons = compute_confidence_score(invoice, txn)

    assert score >= THRESHOLD_SCORE
    assert "exact_amount_match" in reasons
    assert "invoice_id_in_reference" in reasons
    assert any(r.startswith("date_proximity(") for r in reasons)


def test_confidence_is_low_when_no_signal_matches():
    invoice = MockInvoice(
        invoice_id="INV-2002",
        issue_date=date(2024, 1, 1),
        amount=Decimal("5000.00"),
    )
    txn = MockTransaction(
        amount=Decimal("100.00"),
        booked_date=date(2024, 3, 1),
        direction="CREDIT",
        reference="UNRELATED",
    )
    score, reasons = compute_confidence_score(invoice, txn)

    assert score < THRESHOLD_SCORE
    assert reasons == []
