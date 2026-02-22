"""Initial schema — invoices, bank_transactions, match_results

Revision ID: 001
Revises:
Create Date: 2025-01-01 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Enums
    op.execute("CREATE TYPE direction_enum AS ENUM ('CREDIT', 'DEBIT')")
    op.execute("CREATE TYPE match_status_enum AS ENUM ('UNPAID', 'PARTIAL', 'PAID')")

    op.create_table(
        "invoices",
        sa.Column("invoice_id", sa.String(), nullable=False),
        sa.Column("issue_date", sa.Date(), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="AED"),
        sa.Column("supplier_name", sa.String(), nullable=True),
        sa.Column("buyer_name", sa.String(), nullable=True),
        sa.Column("supplier_iban", sa.String(), nullable=True),
        sa.Column("buyer_iban", sa.String(), nullable=True),
        sa.Column("reference_token", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.PrimaryKeyConstraint("invoice_id"),
    )

    op.create_table(
        "bank_transactions",
        sa.Column("transaction_id", sa.String(), nullable=False),
        sa.Column("booked_date", sa.Date(), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="AED"),
        sa.Column(
            "direction",
            sa.Enum("CREDIT", "DEBIT", name="direction_enum", create_type=False),
            nullable=False,
        ),
        sa.Column("counterparty_name", sa.String(), nullable=True),
        sa.Column("counterparty_iban", sa.String(), nullable=True),
        sa.Column("reference", sa.String(), nullable=True),
        sa.Column("raw_description", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.PrimaryKeyConstraint("transaction_id"),
    )

    op.create_table(
        "match_results",
        sa.Column("id", UUID(as_uuid=True), nullable=False),
        sa.Column("invoice_id", sa.String(), nullable=False),
        sa.Column("transaction_id", sa.String(), nullable=True),
        sa.Column(
            "status",
            sa.Enum(
                "UNPAID", "PARTIAL", "PAID", name="match_status_enum", create_type=False
            ),
            nullable=False,
        ),
        sa.Column("matched_amount", sa.Numeric(18, 2), nullable=True),
        sa.Column("confidence_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("match_reasons", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.ForeignKeyConstraint(
            ["invoice_id"], ["invoices.invoice_id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["transaction_id"], ["bank_transactions.transaction_id"]
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_match_results_invoice_id", "match_results", ["invoice_id"])


def downgrade() -> None:
    op.drop_index("ix_match_results_invoice_id", table_name="match_results")
    op.drop_table("match_results")
    op.drop_table("bank_transactions")
    op.drop_table("invoices")
    op.execute("DROP TYPE IF EXISTS match_status_enum")
    op.execute("DROP TYPE IF EXISTS direction_enum")
