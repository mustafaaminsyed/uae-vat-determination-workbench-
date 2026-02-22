"""
Rule-based match scoring between an Invoice and a BankTransaction.

Scoring table (max = 240):
  +50   Exact amount match (abs diff <= 0.01 AED)
  +30   Counterparty name fuzzy match (rapidfuzz ratio >= 85)
  +20   Date proximity (booked_date within 7 calendar days of issue_date)
  +100  Reference match (invoice_id OR reference_token found in txn.reference
        or txn.raw_description, case-insensitive substring)
  +40   IBAN match (supplier_iban or buyer_iban == counterparty_iban, normalised)

Decision threshold: score >= 80 => candidate match.
Only CREDIT transactions are considered for supplier-side settlement.
"""
from decimal import Decimal
from typing import Optional, Protocol, runtime_checkable

from rapidfuzz import fuzz

# ---------------------------------------------------------------------------
# Scoring constants
# ---------------------------------------------------------------------------
SCORE_AMOUNT_EXACT: int = 50
SCORE_NAME_FUZZY: int = 30
SCORE_DATE_PROXIMITY: int = 20
SCORE_REFERENCE_MATCH: int = 100
SCORE_IBAN_MATCH: int = 40

THRESHOLD_SCORE: int = 80
FUZZY_NAME_THRESHOLD: int = 85
DATE_WINDOW_DAYS: int = 7
AMOUNT_TOLERANCE: Decimal = Decimal("0.01")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _normalize_iban(iban: Optional[str]) -> str:
    """Strip spaces and uppercase for comparison."""
    if not iban:
        return ""
    return iban.replace(" ", "").upper()


def _direction_str(direction) -> str:
    """Return the string value of a direction that may be an enum or a plain str."""
    return direction.value if hasattr(direction, "value") else str(direction)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def compute_match_score(invoice, txn) -> tuple[int, list[str]]:
    """
    Compute rule-based similarity score between *invoice* and *txn*.

    Both arguments are duck-typed so the function works with ORM model
    instances and lightweight mock objects in tests.

    Returns:
        (score, reasons)  where reasons is a list of human-readable strings
        explaining each contributing rule.  Returns (0, []) immediately for
        any DEBIT transaction.
    """
    # Supplier-side: only CREDIT transactions qualify for settlement.
    if _direction_str(txn.direction) != "CREDIT":
        return 0, []

    score = 0
    reasons: list[str] = []

    # ------------------------------------------------------------------
    # Rule 1: Exact amount match (+50)
    # ------------------------------------------------------------------
    try:
        inv_amt = Decimal(str(invoice.amount))
        txn_amt = Decimal(str(txn.amount))
        if abs(inv_amt - txn_amt) <= AMOUNT_TOLERANCE:
            score += SCORE_AMOUNT_EXACT
            reasons.append("exact_amount_match")
    except Exception:
        pass  # malformed amount — skip rule

    # ------------------------------------------------------------------
    # Rule 2: Counterparty name fuzzy match (+30)
    # ------------------------------------------------------------------
    if invoice.supplier_name and txn.counterparty_name:
        similarity = fuzz.ratio(
            invoice.supplier_name.strip().lower(),
            txn.counterparty_name.strip().lower(),
        )
        if similarity >= FUZZY_NAME_THRESHOLD:
            score += SCORE_NAME_FUZZY
            reasons.append(f"counterparty_name_fuzzy_match(similarity={similarity})")

    # ------------------------------------------------------------------
    # Rule 3: Date proximity (+20)
    # ------------------------------------------------------------------
    try:
        diff_days = abs((txn.booked_date - invoice.issue_date).days)
        if diff_days <= DATE_WINDOW_DAYS:
            score += SCORE_DATE_PROXIMITY
            reasons.append(f"date_proximity(days={diff_days})")
    except Exception:
        pass

    # ------------------------------------------------------------------
    # Rule 4: Reference / description match (+100)
    # Only one reference rule fires per invoice (invoice_id takes priority).
    # ------------------------------------------------------------------
    ref_haystack = " ".join(
        filter(None, [txn.reference or "", txn.raw_description or ""])
    ).lower()

    if ref_haystack:
        inv_id_lower = (invoice.invoice_id or "").lower()
        ref_token_lower = (invoice.reference_token or "").lower()

        if inv_id_lower and inv_id_lower in ref_haystack:
            score += SCORE_REFERENCE_MATCH
            reasons.append("invoice_id_in_reference")
        elif ref_token_lower and ref_token_lower in ref_haystack:
            score += SCORE_REFERENCE_MATCH
            reasons.append("reference_token_in_description")

    # ------------------------------------------------------------------
    # Rule 5: IBAN match (+40)
    # ------------------------------------------------------------------
    norm_txn_iban = _normalize_iban(txn.counterparty_iban)
    if norm_txn_iban:
        for candidate_iban in [invoice.supplier_iban, invoice.buyer_iban]:
            if _normalize_iban(candidate_iban) == norm_txn_iban:
                score += SCORE_IBAN_MATCH
                reasons.append("iban_match")
                break

    return score, reasons
