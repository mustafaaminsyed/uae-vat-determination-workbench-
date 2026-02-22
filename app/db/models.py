import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import relationship

from app.db.base import Base


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------


class Direction(str, enum.Enum):
    """Transaction flow direction from the supplier's perspective."""

    CREDIT = "CREDIT"
    DEBIT = "DEBIT"


class MatchStatus(str, enum.Enum):
    UNPAID = "UNPAID"
    PARTIAL = "PARTIAL"
    PAID = "PAID"


# ---------------------------------------------------------------------------
# ORM models
# ---------------------------------------------------------------------------


class Invoice(Base):
    __tablename__ = "invoices"

    invoice_id = Column(String, primary_key=True)
    issue_date = Column(Date, nullable=False)
    amount = Column(Numeric(18, 2), nullable=False)
    currency = Column(String(3), nullable=False, server_default="AED")
    supplier_name = Column(String, nullable=True)
    buyer_name = Column(String, nullable=True)
    supplier_iban = Column(String, nullable=True)
    buyer_iban = Column(String, nullable=True)
    reference_token = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    match_results = relationship(
        "MatchResult",
        back_populates="invoice",
        cascade="all, delete-orphan",
    )


class BankTransaction(Base):
    __tablename__ = "bank_transactions"

    transaction_id = Column(String, primary_key=True)
    booked_date = Column(Date, nullable=False)
    amount = Column(Numeric(18, 2), nullable=False)
    currency = Column(String(3), nullable=False, server_default="AED")
    direction = Column(SAEnum(Direction, name="direction_enum"), nullable=False)
    counterparty_name = Column(String, nullable=True)
    counterparty_iban = Column(String, nullable=True)
    reference = Column(String, nullable=True)
    raw_description = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # back-ref: accessible as txn.match_result_transactions
    match_result_transactions = relationship(
        "MatchResultTransaction", back_populates="transaction"
    )


class MatchResult(Base):
    __tablename__ = "match_results"

    id = Column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    invoice_id = Column(
        String,
        ForeignKey("invoices.invoice_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # transaction_id removed — per-txn rows live in match_result_transactions
    status = Column(SAEnum(MatchStatus, name="match_status_enum"), nullable=False)
    matched_amount = Column(Numeric(18, 2), nullable=True)   # sum, capped at invoice.amount
    confidence_score = Column(Integer, nullable=False, default=0)  # best individual score
    match_reasons = Column(JSON, nullable=True)  # deduplicated union of all selected txn reasons
    created_at = Column(DateTime, default=datetime.utcnow)

    invoice = relationship("Invoice", back_populates="match_results")
    transactions = relationship(
        "MatchResultTransaction",
        back_populates="match_result",
        cascade="all, delete-orphan",
    )


class MatchResultTransaction(Base):
    """Junction row: one entry per (match_result, bank_transaction) pair."""

    __tablename__ = "match_result_transactions"

    id = Column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    match_result_id = Column(
        PGUUID(as_uuid=True),
        ForeignKey("match_results.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    transaction_id = Column(
        String,
        ForeignKey("bank_transactions.transaction_id"),
        nullable=False,
    )
    attributed_amount = Column(Numeric(18, 2), nullable=False)
    confidence_score = Column(Integer, nullable=False, default=0)
    match_reasons = Column(JSON, nullable=True)

    match_result = relationship("MatchResult", back_populates="transactions")
    transaction = relationship(
        "BankTransaction", back_populates="match_result_transactions"
    )
