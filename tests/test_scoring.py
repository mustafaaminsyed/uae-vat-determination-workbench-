"""
Unit tests for compute_match_score().

Each test isolates a single scoring rule to make failures unambiguous.
Tests use plain-string direction values (not the Direction enum) to
verify that the scoring function is direction-agnostic.
"""
from datetime import date, timedelta
from decimal import Decimal

import pytest

from app.services.scoring import (
    AMOUNT_TOLERANCE,
    SCORE_AMOUNT_EXACT,
    SCORE_DATE_PROXIMITY,
    SCORE_IBAN_MATCH,
    SCORE_NAME_FUZZY,
    SCORE_REFERENCE_MATCH,
    THRESHOLD_SCORE,
    compute_match_score,
)
from tests.conftest import MockInvoice, MockTransaction


# ---------------------------------------------------------------------------
# Direction gate
# ---------------------------------------------------------------------------


def test_debit_direction_returns_zero_score():
    inv = MockInvoice(amount=Decimal("1000.00"))
    txn = MockTransaction(amount=Decimal("1000.00"), direction="DEBIT")
    score, reasons = compute_match_score(inv, txn)
    assert score == 0
    assert reasons == []


def test_credit_direction_is_evaluated():
    inv = MockInvoice(amount=Decimal("1000.00"))
    txn = MockTransaction(amount=Decimal("1000.00"), direction="CREDIT")
    score, _ = compute_match_score(inv, txn)
    assert score > 0


# ---------------------------------------------------------------------------
# Rule 1: Amount exact match (+50)
# ---------------------------------------------------------------------------


def test_exact_amount_match_scores_50():
    inv = MockInvoice(amount=Decimal("1500.00"))
    txn = MockTransaction(amount=Decimal("1500.00"), direction="CREDIT")
    score, reasons = compute_match_score(inv, txn)
    assert score >= SCORE_AMOUNT_EXACT
    assert "exact_amount_match" in reasons


def test_amount_within_tolerance_matches():
    inv = MockInvoice(amount=Decimal("1000.00"))
    txn = MockTransaction(amount=Decimal("1000.01"), direction="CREDIT")
    score, reasons = compute_match_score(inv, txn)
    assert "exact_amount_match" in reasons


def test_amount_at_tolerance_boundary_matches():
    inv = MockInvoice(amount=Decimal("1000.00"))
    # exactly at tolerance limit
    txn = MockTransaction(amount=Decimal("1000.00") + AMOUNT_TOLERANCE, direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "exact_amount_match" in reasons


def test_amount_just_outside_tolerance_no_match():
    inv = MockInvoice(amount=Decimal("1000.00"))
    txn = MockTransaction(amount=Decimal("999.98"), direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "exact_amount_match" not in reasons


def test_zero_score_for_very_different_amount():
    inv = MockInvoice(amount=Decimal("5000.00"))
    txn = MockTransaction(amount=Decimal("100.00"), direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "exact_amount_match" not in reasons


# ---------------------------------------------------------------------------
# Rule 2: Counterparty name fuzzy match (+30)
# ---------------------------------------------------------------------------


def test_identical_supplier_name_matches():
    inv = MockInvoice(supplier_name="Gulf Supplies LLC")
    txn = MockTransaction(counterparty_name="Gulf Supplies LLC", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert any("counterparty_name_fuzzy_match" in r for r in reasons)


def test_close_supplier_name_matches():
    inv = MockInvoice(supplier_name="Acme Trading LLC")
    txn = MockTransaction(counterparty_name="Acme Trading L.L.C", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert any("counterparty_name_fuzzy_match" in r for r in reasons)


def test_completely_different_name_no_match():
    inv = MockInvoice(supplier_name="Acme Trading LLC")
    txn = MockTransaction(counterparty_name="Beta Corporation International", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert not any("counterparty_name_fuzzy_match" in r for r in reasons)


def test_missing_supplier_name_skips_rule():
    inv = MockInvoice(supplier_name=None)
    txn = MockTransaction(counterparty_name="Some Corp", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert not any("counterparty_name_fuzzy_match" in r for r in reasons)


def test_missing_counterparty_name_skips_rule():
    inv = MockInvoice(supplier_name="Some Corp")
    txn = MockTransaction(counterparty_name=None, direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert not any("counterparty_name_fuzzy_match" in r for r in reasons)


# ---------------------------------------------------------------------------
# Rule 3: Date proximity (+20)
# ---------------------------------------------------------------------------


def test_same_date_scores_date_proximity():
    d = date(2024, 1, 15)
    inv = MockInvoice(issue_date=d)
    txn = MockTransaction(booked_date=d, direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert any("date_proximity" in r for r in reasons)


def test_within_7_days_scores_date_proximity():
    inv = MockInvoice(issue_date=date(2024, 1, 15))
    txn = MockTransaction(booked_date=date(2024, 1, 21), direction="CREDIT")  # +6 days
    _, reasons = compute_match_score(inv, txn)
    assert any("date_proximity" in r for r in reasons)


def test_exactly_7_days_scores_date_proximity():
    inv = MockInvoice(issue_date=date(2024, 1, 15))
    txn = MockTransaction(booked_date=date(2024, 1, 22), direction="CREDIT")  # +7 days
    _, reasons = compute_match_score(inv, txn)
    assert any("date_proximity" in r for r in reasons)


def test_8_days_does_not_score_date_proximity():
    inv = MockInvoice(issue_date=date(2024, 1, 15))
    txn = MockTransaction(booked_date=date(2024, 1, 23), direction="CREDIT")  # +8 days
    _, reasons = compute_match_score(inv, txn)
    assert not any("date_proximity" in r for r in reasons)


def test_negative_date_difference_handled():
    """txn booked before invoice issued — still counts if within window."""
    inv = MockInvoice(issue_date=date(2024, 1, 15))
    txn = MockTransaction(booked_date=date(2024, 1, 12), direction="CREDIT")  # -3 days
    _, reasons = compute_match_score(inv, txn)
    assert any("date_proximity" in r for r in reasons)


# ---------------------------------------------------------------------------
# Rule 4: Reference / description match (+100)
# ---------------------------------------------------------------------------


def test_invoice_id_in_reference_field():
    inv = MockInvoice(invoice_id="INV-2024-001")
    txn = MockTransaction(reference="Payment for INV-2024-001", direction="CREDIT")
    score, reasons = compute_match_score(inv, txn)
    assert "invoice_id_in_reference" in reasons
    assert score >= SCORE_REFERENCE_MATCH


def test_invoice_id_in_raw_description():
    inv = MockInvoice(invoice_id="INV-2024-001")
    txn = MockTransaction(raw_description="Wire transfer INV-2024-001 cleared", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "invoice_id_in_reference" in reasons


def test_invoice_id_case_insensitive():
    inv = MockInvoice(invoice_id="inv-2024-001")
    txn = MockTransaction(reference="PAYMENT INV-2024-001", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "invoice_id_in_reference" in reasons


def test_reference_token_fallback_when_no_id_match():
    """reference_token fires only when invoice_id is NOT in the text."""
    inv = MockInvoice(invoice_id="INV-NOMATCH", reference_token="REF-ABC-123")
    txn = MockTransaction(raw_description="Transfer REF-ABC-123 done", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "reference_token_in_description" in reasons
    # invoice_id should NOT have fired
    assert "invoice_id_in_reference" not in reasons


def test_invoice_id_takes_priority_over_reference_token():
    """Both invoice_id and reference_token in text: only invoice_id rule fires."""
    inv = MockInvoice(invoice_id="INV-2024-001", reference_token="REF-ABC")
    txn = MockTransaction(
        reference="INV-2024-001 REF-ABC",
        direction="CREDIT",
    )
    _, reasons = compute_match_score(inv, txn)
    assert "invoice_id_in_reference" in reasons
    assert "reference_token_in_description" not in reasons


def test_no_reference_match_when_unrelated():
    inv = MockInvoice(invoice_id="INV-2024-XYZ", reference_token="REF-XYZ")
    txn = MockTransaction(reference="Unrelated payment", raw_description="Nothing here", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "invoice_id_in_reference" not in reasons
    assert "reference_token_in_description" not in reasons


# ---------------------------------------------------------------------------
# Rule 5: IBAN match (+40)
# ---------------------------------------------------------------------------


def test_supplier_iban_matches_counterparty():
    inv = MockInvoice(supplier_iban="AE070331234567890123456")
    txn = MockTransaction(counterparty_iban="AE070331234567890123456", direction="CREDIT")
    score, reasons = compute_match_score(inv, txn)
    assert "iban_match" in reasons
    assert score >= SCORE_IBAN_MATCH


def test_buyer_iban_also_matches():
    inv = MockInvoice(supplier_iban=None, buyer_iban="AE070331234567890123456")
    txn = MockTransaction(counterparty_iban="AE070331234567890123456", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "iban_match" in reasons


def test_iban_spaces_normalised():
    inv = MockInvoice(supplier_iban="AE07 0331 2345 6789 0123 456")
    txn = MockTransaction(counterparty_iban="AE070331234567890123456", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "iban_match" in reasons


def test_iban_case_normalised():
    inv = MockInvoice(supplier_iban="ae070331234567890123456")
    txn = MockTransaction(counterparty_iban="AE070331234567890123456", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "iban_match" in reasons


def test_different_ibans_no_match():
    inv = MockInvoice(supplier_iban="AE000000000000000000001")
    txn = MockTransaction(counterparty_iban="AE999999999999999999999", direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "iban_match" not in reasons


def test_missing_counterparty_iban_skips_rule():
    inv = MockInvoice(supplier_iban="AE070331234567890123456")
    txn = MockTransaction(counterparty_iban=None, direction="CREDIT")
    _, reasons = compute_match_score(inv, txn)
    assert "iban_match" not in reasons


# ---------------------------------------------------------------------------
# Composite / threshold tests
# ---------------------------------------------------------------------------


def test_high_confidence_full_match_exceeds_threshold():
    """All rules fire — score should be well above THRESHOLD_SCORE."""
    inv = MockInvoice(
        invoice_id="INV-2024-100",
        issue_date=date(2024, 1, 10),
        amount=Decimal("2500.00"),
        supplier_name="Gulf Supplies LLC",
        supplier_iban="AE070331234567890123456",
    )
    txn = MockTransaction(
        amount=Decimal("2500.00"),
        booked_date=date(2024, 1, 12),
        direction="CREDIT",
        counterparty_name="Gulf Supplies LLC",
        counterparty_iban="AE070331234567890123456",
        reference="Payment INV-2024-100",
    )
    score, reasons = compute_match_score(inv, txn)
    assert score >= THRESHOLD_SCORE
    assert "exact_amount_match" in reasons
    assert "iban_match" in reasons
    assert "invoice_id_in_reference" in reasons


def test_low_similarity_invoice_stays_below_threshold():
    """No shared attributes — score must stay below match threshold."""
    inv = MockInvoice(
        invoice_id="INV-XYZ-999",
        issue_date=date(2024, 1, 1),
        amount=Decimal("5000.00"),
        supplier_name="Alpha Corp",
        supplier_iban="AE000000000000000000001",
    )
    txn = MockTransaction(
        amount=Decimal("100.00"),
        booked_date=date(2024, 6, 1),  # far out of window
        direction="CREDIT",
        counterparty_name="Totally Different Entity",
        counterparty_iban="AE999999999999999999999",
        reference="UNRELATED-REF",
    )
    score, _ = compute_match_score(inv, txn)
    assert score < THRESHOLD_SCORE
