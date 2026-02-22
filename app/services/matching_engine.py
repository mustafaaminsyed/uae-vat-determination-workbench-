"""
Invoice-bank matching engine.

This module performs matching using three core signals:
- amount similarity
- date proximity
- reference match

It writes results into existing ORM tables (MatchResult and
MatchResultTransaction) without changing schema shape.
"""
import logging
import uuid
from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy.orm import Session

from app.db.models import (
    BankTransaction,
    Direction,
    Invoice,
    MatchResult,
    MatchResultTransaction,
    MatchStatus,
)

logger = logging.getLogger(__name__)

# Confidence scoring weights (max score = 100)
SCORE_AMOUNT_EXACT = 50
SCORE_AMOUNT_CLOSE = 30
SCORE_DATE_MAX = 20
SCORE_REFERENCE_MATCH = 30

# Matching behavior
AMOUNT_TOLERANCE = Decimal("0.01")
THRESHOLD_SCORE = 60
DATE_WINDOW_DAYS = 14


def _direction_str(direction) -> str:
    return direction.value if hasattr(direction, "value") else str(direction)


def compute_confidence_score(invoice: Invoice, txn: BankTransaction) -> tuple[int, list[str]]:
    """
    Compute confidence score for one invoice/transaction pair.

    Rules:
    - Amount: exact (+50) or close percentage (+30)
    - Date proximity: linear score up to +20 within DATE_WINDOW_DAYS
    - Reference: invoice_id/reference_token in reference text (+30)
    """
    if _direction_str(txn.direction) != Direction.CREDIT.value:
        return 0, []

    score = 0
    reasons: list[str] = []

    inv_amount = Decimal(str(invoice.amount))
    txn_amount = Decimal(str(txn.amount))
    amount_diff = abs(inv_amount - txn_amount)

    if amount_diff <= AMOUNT_TOLERANCE:
        score += SCORE_AMOUNT_EXACT
        reasons.append("exact_amount_match")
    elif inv_amount > 0:
        pct_diff = amount_diff / inv_amount
        if pct_diff <= Decimal("0.02"):
            score += SCORE_AMOUNT_CLOSE
            reasons.append("close_amount_match")

    try:
        diff_days = abs((txn.booked_date - invoice.issue_date).days)
        if diff_days <= DATE_WINDOW_DAYS:
            date_points = max(1, SCORE_DATE_MAX - diff_days)
            score += date_points
            reasons.append(f"date_proximity(days={diff_days})")
    except Exception:
        pass

    ref_haystack = " ".join(filter(None, [txn.reference or "", txn.raw_description or ""])).lower()
    if ref_haystack:
        inv_id = (invoice.invoice_id or "").lower()
        ref_token = (invoice.reference_token or "").lower()
        if inv_id and inv_id in ref_haystack:
            score += SCORE_REFERENCE_MATCH
            reasons.append("invoice_id_in_reference")
        elif ref_token and ref_token in ref_haystack:
            score += SCORE_REFERENCE_MATCH
            reasons.append("reference_token_in_reference")

    return min(score, 100), reasons


def _select_matched_transactions(
    invoice_amount: Decimal,
    candidates: list[tuple],  # [(txn, score, reasons), ...] sorted by score desc
) -> tuple[list[tuple], Decimal, MatchStatus]:
    """Greedily select candidate transactions until invoice coverage is reached."""
    remaining = invoice_amount
    selected: list[tuple] = []

    for txn, score, reasons in candidates:
        if remaining <= AMOUNT_TOLERANCE:
            break
        selected.append((txn, score, reasons))
        remaining -= Decimal(str(txn.amount))

    if not selected:
        return [], Decimal("0.00"), MatchStatus.UNPAID

    total_matched = sum(Decimal(str(t[0].amount)) for t in selected)
    matched_amount = min(total_matched, invoice_amount)

    if abs(total_matched - invoice_amount) <= AMOUNT_TOLERANCE or total_matched > invoice_amount:
        return selected, matched_amount, MatchStatus.PAID

    return selected, matched_amount, MatchStatus.PARTIAL


def run_matching_engine(
    db: Session,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
) -> dict:
    """
    Run the invoice-bank matching process and upsert one MatchResult per invoice.

    Returns:
        {"total": int, "paid": int, "partial": int, "unpaid": int}
    """
    invoice_q = db.query(Invoice)
    if date_from:
        invoice_q = invoice_q.filter(Invoice.issue_date >= date_from)
    if date_to:
        invoice_q = invoice_q.filter(Invoice.issue_date <= date_to)
    invoices = invoice_q.all()

    transactions = (
        db.query(BankTransaction)
        .filter(BankTransaction.direction == Direction.CREDIT)
        .all()
    )

    counts = {"total": len(invoices), "paid": 0, "partial": 0, "unpaid": 0}

    for invoice in invoices:
        inv_amount = Decimal(str(invoice.amount))

        candidates: list[tuple] = []
        for txn in transactions:
            score, reasons = compute_confidence_score(invoice, txn)
            if score >= THRESHOLD_SCORE:
                candidates.append((txn, score, reasons))

        candidates.sort(key=lambda x: x[1], reverse=True)
        selected, matched_amount, status = _select_matched_transactions(inv_amount, candidates)
        counts[status.value.lower()] += 1

        all_reasons: list[str] = []
        seen: set[str] = set()
        best_score = selected[0][1] if selected else 0
        for _, _, reasons in selected:
            for reason in reasons:
                if reason not in seen:
                    seen.add(reason)
                    all_reasons.append(reason)

        existing: Optional[MatchResult] = (
            db.query(MatchResult)
            .filter(MatchResult.invoice_id == invoice.invoice_id)
            .first()
        )

        if existing:
            mr = existing
            mr.status = status
            mr.matched_amount = matched_amount if matched_amount > 0 else None
            mr.confidence_score = best_score
            mr.match_reasons = all_reasons
            db.query(MatchResultTransaction).filter(
                MatchResultTransaction.match_result_id == mr.id
            ).delete(synchronize_session=False)
        else:
            mr = MatchResult(
                id=uuid.uuid4(),
                invoice_id=invoice.invoice_id,
                status=status,
                matched_amount=matched_amount if matched_amount > 0 else None,
                confidence_score=best_score,
                match_reasons=all_reasons,
            )
            db.add(mr)
            db.flush()

        for txn, score, reasons in selected:
            db.add(
                MatchResultTransaction(
                    id=uuid.uuid4(),
                    match_result_id=mr.id,
                    transaction_id=txn.transaction_id,
                    attributed_amount=Decimal(str(txn.amount)),
                    confidence_score=score,
                    match_reasons=reasons,
                )
            )

    db.commit()
    logger.info("Matching complete: %s", counts)
    return counts
