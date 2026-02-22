"""Multi-transaction matching — add match_result_transactions, drop single txn FK

Revision ID: 002
Revises: 001
Create Date: 2025-01-02 00:00:00.000000
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "002"
down_revision = "001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create the per-transaction junction table
    op.create_table(
        "match_result_transactions",
        sa.Column("id", UUID(as_uuid=True), nullable=False),
        sa.Column("match_result_id", UUID(as_uuid=True), nullable=False),
        sa.Column("transaction_id", sa.String(), nullable=False),
        sa.Column("attributed_amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("confidence_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("match_reasons", sa.JSON(), nullable=True),
        sa.ForeignKeyConstraint(
            ["match_result_id"],
            ["match_results.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["transaction_id"],
            ["bank_transactions.transaction_id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_mrt_match_result_id",
        "match_result_transactions",
        ["match_result_id"],
    )

    # Drop the now-replaced single-transaction FK column from match_results.
    # PostgreSQL automatically drops the FK constraint when the column is dropped.
    op.execute("ALTER TABLE match_results DROP COLUMN IF EXISTS transaction_id")


def downgrade() -> None:
    op.drop_index("ix_mrt_match_result_id", table_name="match_result_transactions")
    op.drop_table("match_result_transactions")

    # Restore the single-transaction FK column (data is lost — acceptable for rollback)
    op.add_column(
        "match_results",
        sa.Column(
            "transaction_id",
            sa.String(),
            sa.ForeignKey("bank_transactions.transaction_id"),
            nullable=True,
        ),
    )
