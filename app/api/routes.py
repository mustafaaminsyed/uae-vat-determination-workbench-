import csv
import io
import logging
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Security, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.security.api_key import APIKeyHeader
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.db.models import Invoice, MatchResult, MatchResultTransaction, MatchStatus
from app.db.session import get_db
from app.schemas.match import (
    IngestionResult,
    InvoiceStatusResponse,
    MatchedTransactionDetail,
    MatchRunResult,
)
from app.services.ingestion import ingest_invoices_csv, ingest_transactions_csv
from app.services.matching import run_matching_engine

logger = logging.getLogger(__name__)
router = APIRouter()

# ---------------------------------------------------------------------------
# Optional API-key guard
# ---------------------------------------------------------------------------

_API_KEY_HEADER = APIKeyHeader(name="X-API-Key", auto_error=False)


def _verify_api_key(api_key: Optional[str] = Security(_API_KEY_HEADER)) -> None:
    """No-op when API_KEY is not configured; enforces check when it is."""
    if settings.API_KEY and api_key != settings.API_KEY:
        raise HTTPException(status_code=403, detail="Invalid or missing API key")


# ---------------------------------------------------------------------------
# Ingestion endpoints
# ---------------------------------------------------------------------------


@router.post(
    "/ingest/invoices",
    response_model=IngestionResult,
    summary="Upload invoices CSV",
    tags=["Ingestion"],
)
async def ingest_invoices(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: None = Depends(_verify_api_key),
):
    """
    Accept a CSV file and upsert Invoice rows.  Returns inserted/updated counts
    plus any per-row parse errors (rows with errors are skipped, not aborted).
    """
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted")

    content = await file.read()
    try:
        result = ingest_invoices_csv(content, db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return result


@router.post(
    "/ingest/transactions",
    response_model=IngestionResult,
    summary="Upload bank transactions CSV",
    tags=["Ingestion"],
)
async def ingest_transactions(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: None = Depends(_verify_api_key),
):
    """Accept a CSV file and upsert BankTransaction rows."""
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted")

    content = await file.read()
    try:
        result = ingest_transactions_csv(content, db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return result


# ---------------------------------------------------------------------------
# Matching endpoint
# ---------------------------------------------------------------------------


@router.post(
    "/match/run",
    response_model=MatchRunResult,
    summary="Run matching engine",
    tags=["Matching"],
)
def run_match(
    date_from: Optional[date] = Query(
        None, description="Filter invoices issued on or after this date (YYYY-MM-DD)"
    ),
    date_to: Optional[date] = Query(
        None, description="Filter invoices issued on or before this date (YYYY-MM-DD)"
    ),
    db: Session = Depends(get_db),
    _: None = Depends(_verify_api_key),
):
    """
    Run the rule-based matching engine.  Upserts one MatchResult per invoice
    (latest run always overwrites).  Supports multi-transaction matching:
    multiple CREDIT transactions may contribute to a single invoice settlement.
    Optionally filter by invoice issue_date range.
    """
    try:
        counts = run_matching_engine(db, date_from=date_from, date_to=date_to)
    except Exception as exc:
        logger.exception("Matching engine error")
        raise HTTPException(status_code=500, detail=str(exc))

    return counts


# ---------------------------------------------------------------------------
# Settlement status — single invoice
# ---------------------------------------------------------------------------


@router.get(
    "/invoice/{invoice_id}/status",
    response_model=InvoiceStatusResponse,
    summary="Get settlement status for an invoice",
    tags=["Settlement"],
)
def get_invoice_status(
    invoice_id: str,
    db: Session = Depends(get_db),
    _: None = Depends(_verify_api_key),
):
    """
    Returns invoice metadata, the latest MatchResult, and the list of matched
    transactions (may be 0, 1, or many).
    """
    invoice: Optional[Invoice] = (
        db.query(Invoice).filter(Invoice.invoice_id == invoice_id).first()
    )
    if not invoice:
        raise HTTPException(
            status_code=404, detail=f"Invoice '{invoice_id}' not found"
        )

    match_result: Optional[MatchResult] = (
        db.query(MatchResult)
        .options(
            joinedload(MatchResult.transactions).joinedload(
                MatchResultTransaction.transaction
            )
        )
        .filter(MatchResult.invoice_id == invoice_id)
        .order_by(MatchResult.created_at.desc())
        .first()
    )

    matched_txn_details: list[MatchedTransactionDetail] = []
    if match_result:
        for mrt in match_result.transactions:
            txn = mrt.transaction
            if txn:
                matched_txn_details.append(
                    MatchedTransactionDetail(
                        transaction_id=txn.transaction_id,
                        booked_date=txn.booked_date.isoformat(),
                        amount=str(txn.amount),
                        currency=txn.currency,
                        direction=txn.direction.value,
                        counterparty_name=txn.counterparty_name,
                        counterparty_iban=txn.counterparty_iban,
                        reference=txn.reference,
                        raw_description=txn.raw_description,
                        attributed_amount=str(mrt.attributed_amount),
                        confidence_score=mrt.confidence_score,
                        match_reasons=mrt.match_reasons or [],
                    )
                )

    invoice_dict = {
        "invoice_id": invoice.invoice_id,
        "issue_date": invoice.issue_date.isoformat(),
        "amount": str(invoice.amount),
        "currency": invoice.currency,
        "supplier_name": invoice.supplier_name,
        "buyer_name": invoice.buyer_name,
        "supplier_iban": invoice.supplier_iban,
        "buyer_iban": invoice.buyer_iban,
        "reference_token": invoice.reference_token,
    }

    return InvoiceStatusResponse(
        invoice=invoice_dict,
        match_result=match_result,
        matched_transactions=matched_txn_details,
    )


# ---------------------------------------------------------------------------
# Bulk settlement export
# ---------------------------------------------------------------------------

_EXPORT_HEADERS = [
    "invoice_id",
    "issue_date",
    "invoice_amount",
    "currency",
    "supplier_name",
    "buyer_name",
    "supplier_iban",
    "status",
    "confidence_score",
    "matched_amount",
    "transaction_count",
    "transaction_ids",
    "match_reasons",
    "last_matched_at",
]


@router.get(
    "/export/settlement-status",
    summary="Bulk export settlement status as CSV",
    tags=["Settlement"],
    response_class=StreamingResponse,
)
def export_settlement_status(
    status: Optional[MatchStatus] = Query(
        None, description="Filter by settlement status (PAID, PARTIAL, UNPAID)"
    ),
    date_from: Optional[date] = Query(
        None, description="Filter invoices issued on or after this date"
    ),
    date_to: Optional[date] = Query(
        None, description="Filter invoices issued on or before this date"
    ),
    db: Session = Depends(get_db),
    _: None = Depends(_verify_api_key),
):
    """
    Download a CSV of all invoices with their latest settlement status.

    Filters:
    - `status`: PAID / PARTIAL / UNPAID
    - `date_from` / `date_to`: filter by invoice issue_date

    Columns: invoice_id, issue_date, invoice_amount, currency, supplier_name,
    buyer_name, supplier_iban, status, confidence_score, matched_amount,
    transaction_count, transaction_ids (pipe-separated), match_reasons
    (pipe-separated), last_matched_at.
    """
    # Build invoice query with optional date filter
    invoice_q = db.query(Invoice)
    if date_from:
        invoice_q = invoice_q.filter(Invoice.issue_date >= date_from)
    if date_to:
        invoice_q = invoice_q.filter(Invoice.issue_date <= date_to)

    # Eager-load match results and their transactions in one round-trip
    match_q = (
        db.query(MatchResult)
        .options(
            joinedload(MatchResult.transactions).joinedload(
                MatchResultTransaction.transaction
            )
        )
    )
    if status:
        match_q = match_q.filter(MatchResult.status == status)

    # Index match results by invoice_id (keep latest by created_at)
    all_match_results: dict[str, MatchResult] = {}
    for mr in match_q.all():
        existing = all_match_results.get(mr.invoice_id)
        if existing is None or mr.created_at > existing.created_at:
            all_match_results[mr.invoice_id] = mr

    invoices = invoice_q.all()

    # When filtering by status, skip invoices with no matching result
    if status:
        invoices = [inv for inv in invoices if inv.invoice_id in all_match_results]

    def _generate() -> "Generator[str, None, None]":  # noqa: F821
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(_EXPORT_HEADERS)
        yield buf.getvalue()

        for inv in invoices:
            buf.seek(0)
            buf.truncate()

            mr = all_match_results.get(inv.invoice_id)

            txn_ids = ""
            reasons_str = ""
            txn_count = 0
            matched_amount_str = ""
            score = 0
            status_val = "UNPAID"
            matched_at = ""

            if mr:
                status_val = mr.status.value
                score = mr.confidence_score
                matched_amount_str = str(mr.matched_amount) if mr.matched_amount else ""
                matched_at = mr.created_at.isoformat() if mr.created_at else ""
                txn_ids = "|".join(mrt.transaction_id for mrt in mr.transactions)
                txn_count = len(mr.transactions)
                reasons_str = "|".join(mr.match_reasons or [])

            writer.writerow([
                inv.invoice_id,
                inv.issue_date.isoformat(),
                str(inv.amount),
                inv.currency,
                inv.supplier_name or "",
                inv.buyer_name or "",
                inv.supplier_iban or "",
                status_val,
                score,
                matched_amount_str,
                txn_count,
                txn_ids,
                reasons_str,
                matched_at,
            ])
            yield buf.getvalue()

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    filename = f"settlement_status_{timestamp}.csv"

    return StreamingResponse(
        _generate(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
