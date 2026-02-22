"""
Unit tests for matching selection logic.

Section 1 — scoring precondition tests (unchanged from v1):
  Validate the conditions that drive PAID/PARTIAL/UNPAID decisions.

Section 2 — _select_matched_transactions tests (new in v2):
  Direct tests of the pure greedy accumulation function.
  No database involved.
"""
from datetime import date
from decimal import Decimal

import pytest

from app.services.matching import _select_matched_transactions
from app.services.scoring import (
    AMOUNT_TOLERANCE,
    THRESHOLD_SCORE,
    compute_match_score,
)
from app.db.models import MatchStatus
from tests.conftest import MockInvoice, MockTransaction


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_strong_match(invoice_id="INV-001", inv_amount=Decimal("1000.00"), txn_amount=Decimal("1000.00")):
    """Return (invoice, txn) that will score well above threshold."""
    inv = MockInvoice(
        invoice_id=invoice_id,
        issue_date=date(2024, 1, 10),
        amount=inv_amount,
        supplier_name="Test Supplier LLC",
        supplier_iban="AE070331234567890123456",
    )
    txn = MockTransaction(
        amount=txn_amount,
        booked_date=date(2024, 1, 11),
        direction="CREDIT",
        counterparty_name="Test Supplier LLC",
        counterparty_iban="AE070331234567890123456",
        reference=f"Payment for {invoice_id}",
    )
    return inv, txn


def _candidate(txn_amount, score=100, reasons=None):
    """Build a minimal (txn, score, reasons) tuple for _select_matched_transactions."""
    txn = MockTransaction(amount=txn_amount, direction="CREDIT")
    return (txn, score, reasons or ["invoice_id_in_reference"])


# ---------------------------------------------------------------------------
# Section 1: Scoring precondition tests (unchanged)
# ---------------------------------------------------------------------------


def test_score_and_amounts_equal_implies_paid_outcome():
    inv, txn = _make_strong_match(inv_amount=Decimal("1000.00"), txn_amount=Decimal("1000.00"))
    score, _ = compute_match_score(inv, txn)
    assert score >= THRESHOLD_SCORE
    assert abs(Decimal(str(inv.amount)) - Decimal(str(txn.amount))) <= AMOUNT_TOLERANCE


def test_score_high_and_txn_less_than_invoice_implies_partial():
    inv, txn = _make_strong_match(inv_amount=Decimal("2000.00"), txn_amount=Decimal("1000.00"))
    score, _ = compute_match_score(inv, txn)
    assert score >= THRESHOLD_SCORE
    assert Decimal(str(txn.amount)) < Decimal(str(inv.amount))


def test_low_score_implies_unpaid():
    inv = MockInvoice(invoice_id="INV-NOPE", issue_date=date(2024, 1, 1), amount=Decimal("5000.00"))
    txn = MockTransaction(amount=Decimal("100.00"), booked_date=date(2024, 6, 1),
                          direction="CREDIT", counterparty_name="Random Corp", reference="UNRELATED")
    score, _ = compute_match_score(inv, txn)
    assert score < THRESHOLD_SCORE


def test_debit_transaction_scores_zero_regardless_of_other_fields():
    inv, _ = _make_strong_match()
    txn = MockTransaction(amount=Decimal("1000.00"), booked_date=date(2024, 1, 11),
                          direction="DEBIT", counterparty_name="Test Supplier LLC",
                          counterparty_iban="AE070331234567890123456",
                          reference="Payment for INV-001")
    score, reasons = compute_match_score(inv, txn)
    assert score == 0
    assert reasons == []


def test_higher_scoring_transaction_is_preferred():
    inv = MockInvoice(invoice_id="INV-PICK", issue_date=date(2024, 2, 1),
                      amount=Decimal("3000.00"), supplier_name="Acme LLC")
    txn_weak = MockTransaction(transaction_id="TXN-WEAK", amount=Decimal("100.00"),
                               booked_date=date(2024, 4, 1), direction="CREDIT",
                               counterparty_name="Different Entity")
    txn_strong = MockTransaction(transaction_id="TXN-STRONG", amount=Decimal("3000.00"),
                                 booked_date=date(2024, 2, 3), direction="CREDIT",
                                 counterparty_name="Acme LLC", reference="INV-PICK settlement")
    score_weak, _ = compute_match_score(inv, txn_weak)
    score_strong, _ = compute_match_score(inv, txn_strong)
    assert score_strong > score_weak
    assert score_strong >= THRESHOLD_SCORE


def test_debit_never_wins_over_credit_with_lower_score():
    inv = MockInvoice(invoice_id="INV-DEBIT-TEST", amount=Decimal("500.00"))
    txn_debit = MockTransaction(transaction_id="TXN-DEBIT", amount=Decimal("500.00"),
                                booked_date=date(2024, 1, 15), direction="DEBIT",
                                reference="INV-DEBIT-TEST")
    txn_credit = MockTransaction(transaction_id="TXN-CREDIT", amount=Decimal("500.00"),
                                 booked_date=date(2024, 1, 15), direction="CREDIT",
                                 reference="INV-DEBIT-TEST")
    score_debit, _ = compute_match_score(inv, txn_debit)
    score_credit, _ = compute_match_score(inv, txn_credit)
    assert score_debit == 0
    assert score_credit >= THRESHOLD_SCORE


def test_txn_greater_than_invoice_still_has_high_score():
    inv = MockInvoice(invoice_id="INV-OVER", amount=Decimal("500.00"))
    txn = MockTransaction(amount=Decimal("600.00"), booked_date=date(2024, 1, 15),
                          direction="CREDIT", reference="INV-OVER")
    score, reasons = compute_match_score(inv, txn)
    assert score >= THRESHOLD_SCORE
    assert "invoice_id_in_reference" in reasons
    assert "exact_amount_match" not in reasons


def test_amount_tolerance_is_inclusive_on_both_sides():
    inv = MockInvoice(amount=Decimal("1000.00"))
    _, r_plus = compute_match_score(inv, MockTransaction(amount=Decimal("1000.01"), direction="CREDIT"))
    _, r_minus = compute_match_score(inv, MockTransaction(amount=Decimal("999.99"), direction="CREDIT"))
    _, r_over = compute_match_score(inv, MockTransaction(amount=Decimal("1000.02"), direction="CREDIT"))
    _, r_under = compute_match_score(inv, MockTransaction(amount=Decimal("999.98"), direction="CREDIT"))
    assert "exact_amount_match" in r_plus
    assert "exact_amount_match" in r_minus
    assert "exact_amount_match" not in r_over
    assert "exact_amount_match" not in r_under


# ---------------------------------------------------------------------------
# Section 2: _select_matched_transactions — greedy accumulation (new)
# ---------------------------------------------------------------------------


def test_select_single_exact_match_is_paid():
    candidates = [_candidate(Decimal("1000.00"))]
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PAID
    assert len(selected) == 1
    assert matched_amount == Decimal("1000.00")


def test_select_two_txns_summing_to_invoice_is_paid():
    """500 + 500 = 1000 → PAID."""
    candidates = [
        _candidate(Decimal("500.00"), score=150),
        _candidate(Decimal("500.00"), score=120),
    ]
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PAID
    assert len(selected) == 2
    assert matched_amount == Decimal("1000.00")


def test_select_partial_when_one_txn_not_enough():
    """Single txn of 600 against invoice of 1000 → PARTIAL."""
    candidates = [_candidate(Decimal("600.00"))]
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PARTIAL
    assert len(selected) == 1
    assert matched_amount == Decimal("600.00")


def test_select_empty_candidates_is_unpaid():
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), [])
    assert status == MatchStatus.UNPAID
    assert len(selected) == 0
    assert matched_amount == Decimal("0.00")


def test_select_overpaying_single_txn_is_paid_capped():
    """Txn for 1500 against invoice of 1000 → PAID; matched_amount capped at 1000."""
    candidates = [_candidate(Decimal("1500.00"))]
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PAID
    assert matched_amount == Decimal("1000.00")   # capped


def test_select_accumulation_stops_once_covered():
    """300 + 400 + 300 = 1000 exactly — third txn should be included, fourth should not."""
    candidates = [
        _candidate(Decimal("300.00"), score=150),
        _candidate(Decimal("400.00"), score=130),
        _candidate(Decimal("300.00"), score=110),
        _candidate(Decimal("999.00"), score=90),   # must NOT be added
    ]
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PAID
    assert len(selected) == 3
    assert matched_amount == Decimal("1000.00")


def test_select_accumulation_stops_after_overpay():
    """First txn of 600 overshoots 500 invoice — second txn must NOT be added."""
    candidates = [
        _candidate(Decimal("600.00"), score=150),
        _candidate(Decimal("500.00"), score=100),  # must NOT be added
    ]
    selected, _, status = _select_matched_transactions(Decimal("500.00"), candidates)
    assert status == MatchStatus.PAID
    assert len(selected) == 1


def test_select_partial_with_multiple_txns_still_short():
    """200 + 300 = 500 against invoice of 1000 → PARTIAL."""
    candidates = [
        _candidate(Decimal("200.00"), score=150),
        _candidate(Decimal("300.00"), score=100),
    ]
    selected, matched_amount, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PARTIAL
    assert len(selected) == 2
    assert matched_amount == Decimal("500.00")


def test_select_preserves_candidate_order():
    """Candidates are assumed pre-sorted by score desc; selection respects that order."""
    txn_high = MockTransaction(transaction_id="HIGH", amount=Decimal("600.00"), direction="CREDIT")
    txn_low = MockTransaction(transaction_id="LOW", amount=Decimal("400.00"), direction="CREDIT")

    candidates = [
        (txn_high, 180, ["invoice_id_in_reference"]),
        (txn_low, 100, ["date_proximity(days=1)"]),
    ]
    selected, _, _ = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert selected[0][0].transaction_id == "HIGH"
    assert selected[1][0].transaction_id == "LOW"


def test_select_exact_tolerance_boundary_is_paid():
    """Invoice=1000.00, txn=1000.01 — within AMOUNT_TOLERANCE → PAID."""
    candidates = [_candidate(Decimal("1000.01"))]
    _, _, status = _select_matched_transactions(Decimal("1000.00"), candidates)
    assert status == MatchStatus.PAID
