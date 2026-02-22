"""
CSV ingestion service for invoices and bank transactions.

Design choices:
- Uses stdlib csv module (no pandas dependency).
- Headers are normalised: stripped, lowercased, spaces→underscores.
- Dates: tries multiple common formats before failing.
- Amounts: stripped of commas, quantised to 2dp.
- Upsert: update all fields on re-upload; primary key stays fixed.
- Errors per row are collected and returned; they do not abort the batch.
"""
import csv
import io
import logging
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Optional

from sqlalchemy.orm import Session

from app.db.models import BankTransaction, Direction, Invoice

logger = logging.getLogger(__name__)

_DATE_FORMATS = ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%Y/%m/%d"]


# ---------------------------------------------------------------------------
# Parsing helpers
# ---------------------------------------------------------------------------


def _parse_date(val: str) -> date:
    raw = val.strip()
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Unrecognised date format: '{raw}'")


def _parse_decimal(val: str) -> Decimal:
    cleaned = val.strip().replace(",", "")
    try:
        return Decimal(cleaned).quantize(Decimal("0.01"))
    except InvalidOperation:
        raise ValueError(f"Invalid decimal value: '{val}'")


def _norm_headers(fieldnames: list[str]) -> list[str]:
    return [h.strip().lower().replace(" ", "_") for h in fieldnames]


def _str_or_none(val: str) -> Optional[str]:
    v = val.strip()
    return v if v else None


# ---------------------------------------------------------------------------
# Invoice ingestion
# ---------------------------------------------------------------------------


def ingest_invoices_csv(content: bytes, db: Session) -> dict:
    """
    Parse CSV bytes and upsert Invoice rows.
    Returns {"inserted": N, "updated": N, "errors": [...]}
    """
    text = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))

    if not reader.fieldnames:
        raise ValueError("CSV file is empty or missing headers")

    reader.fieldnames = _norm_headers(list(reader.fieldnames))

    inserted = 0
    updated = 0
    errors: list[str] = []

    for i, row in enumerate(reader, start=2):
        try:
            invoice_id = row.get("invoice_id", "").strip()
            if not invoice_id:
                errors.append(f"Row {i}: invoice_id is required")
                continue

            issue_date_raw = row.get("issue_date", "").strip()
            if not issue_date_raw:
                errors.append(f"Row {i}: issue_date is required")
                continue
            issue_date = _parse_date(issue_date_raw)

            amount_raw = row.get("amount", "").strip()
            if not amount_raw:
                errors.append(f"Row {i}: amount is required")
                continue
            amount = _parse_decimal(amount_raw)
            if amount <= 0:
                errors.append(f"Row {i}: amount must be positive, got {amount}")
                continue

            data = {
                "issue_date": issue_date,
                "amount": amount,
                "currency": (row.get("currency", "AED").strip().upper() or "AED"),
                "supplier_name": _str_or_none(row.get("supplier_name", "")),
                "buyer_name": _str_or_none(row.get("buyer_name", "")),
                "supplier_iban": _str_or_none(row.get("supplier_iban", "")),
                "buyer_iban": _str_or_none(row.get("buyer_iban", "")),
                "reference_token": _str_or_none(row.get("reference_token", "")),
            }

            existing = (
                db.query(Invoice).filter(Invoice.invoice_id == invoice_id).first()
            )
            if existing:
                for k, v in data.items():
                    setattr(existing, k, v)
                updated += 1
            else:
                db.add(Invoice(invoice_id=invoice_id, **data))
                inserted += 1

        except Exception as exc:
            errors.append(f"Row {i}: {exc}")

    db.commit()
    logger.info(
        "Invoice ingestion: inserted=%d updated=%d errors=%d",
        inserted,
        updated,
        len(errors),
    )
    return {"inserted": inserted, "updated": updated, "errors": errors}


# ---------------------------------------------------------------------------
# Bank transaction ingestion
# ---------------------------------------------------------------------------


def ingest_transactions_csv(content: bytes, db: Session) -> dict:
    """
    Parse CSV bytes and upsert BankTransaction rows.
    Returns {"inserted": N, "updated": N, "errors": [...]}
    """
    text = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))

    if not reader.fieldnames:
        raise ValueError("CSV file is empty or missing headers")

    reader.fieldnames = _norm_headers(list(reader.fieldnames))

    inserted = 0
    updated = 0
    errors: list[str] = []

    for i, row in enumerate(reader, start=2):
        try:
            transaction_id = row.get("transaction_id", "").strip()
            if not transaction_id:
                errors.append(f"Row {i}: transaction_id is required")
                continue

            booked_date_raw = row.get("booked_date", "").strip()
            if not booked_date_raw:
                errors.append(f"Row {i}: booked_date is required")
                continue
            booked_date = _parse_date(booked_date_raw)

            amount_raw = row.get("amount", "").strip()
            if not amount_raw:
                errors.append(f"Row {i}: amount is required")
                continue
            amount = _parse_decimal(amount_raw)
            if amount <= 0:
                errors.append(f"Row {i}: amount must be positive, got {amount}")
                continue

            direction_raw = row.get("direction", "").strip().upper()
            if direction_raw not in ("CREDIT", "DEBIT"):
                errors.append(
                    f"Row {i}: direction must be CREDIT or DEBIT, got '{direction_raw}'"
                )
                continue
            direction = Direction(direction_raw)

            data = {
                "booked_date": booked_date,
                "amount": amount,
                "currency": (row.get("currency", "AED").strip().upper() or "AED"),
                "direction": direction,
                "counterparty_name": _str_or_none(row.get("counterparty_name", "")),
                "counterparty_iban": _str_or_none(row.get("counterparty_iban", "")),
                "reference": _str_or_none(row.get("reference", "")),
                "raw_description": _str_or_none(row.get("raw_description", "")),
            }

            existing = (
                db.query(BankTransaction)
                .filter(BankTransaction.transaction_id == transaction_id)
                .first()
            )
            if existing:
                for k, v in data.items():
                    setattr(existing, k, v)
                updated += 1
            else:
                db.add(BankTransaction(transaction_id=transaction_id, **data))
                inserted += 1

        except Exception as exc:
            errors.append(f"Row {i}: {exc}")

    db.commit()
    logger.info(
        "Transaction ingestion: inserted=%d updated=%d errors=%d",
        inserted,
        updated,
        len(errors),
    )
    return {"inserted": inserted, "updated": updated, "errors": errors}
