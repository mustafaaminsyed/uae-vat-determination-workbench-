# Settlement Intelligence Engine (SIE) — MVP

Matches eInvoices to bank transactions using rule-based scoring and exposes settlement status via a REST API.  Built for the **supplier (AR) perspective**: a successful settlement is a CREDIT into the supplier's account.

---

## Architecture

```
CSV Upload
    │
    ▼
Ingestion Service  ──► PostgreSQL (invoices, bank_transactions)
                                │
                       Matching Engine
                    (rule-based scoring)
                                │
                       match_results table
                                │
                       FastAPI Status API
```

---

## Tech stack

| Layer | Choice |
|---|---|
| API | FastAPI 0.111 |
| ORM | SQLAlchemy 2.0 + Alembic |
| DB | PostgreSQL 15 |
| Fuzzy match | rapidfuzz |
| Runtime | Python 3.11 |
| Infra | Docker + docker-compose |
| Tests | pytest |

---

## Quick start

### 1. Prerequisites

- Docker Desktop running

### 2. Configure

```bash
cp .env.example .env
# Edit .env if you want to change DB credentials or set an API key
```

### 3. Build and start

```bash
docker-compose up --build
```

- API: http://localhost:8000
- Interactive docs (Swagger): http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc
- Web UI: http://localhost:8000/

### Web UI workflow

The built-in frontend covers the core flow:

1. Upload invoices CSV
2. Upload transactions CSV
3. Run matching (optional date range)
4. Check invoice settlement status
5. Export settlement CSV (optional filters)

If API key auth is enabled, enter the same key in the UI's `API Key` field.

### 4. Load sample data

```bash
# Upload invoices
curl -X POST http://localhost:8000/ingest/invoices \
  -F "file=@scripts/sample_invoices.csv"

# Upload transactions
curl -X POST http://localhost:8000/ingest/transactions \
  -F "file=@scripts/sample_transactions.csv"
```

### 5. Run the matching engine

```bash
curl -X POST http://localhost:8000/match/run
```

Optional date range filter:

```bash
curl -X POST "http://localhost:8000/match/run?date_from=2024-01-01&date_to=2024-01-31"
```

### 6. Query settlement status

```bash
curl http://localhost:8000/invoice/INV-2024-001/status
```

Example response:

```json
{
  "invoice": {
    "invoice_id": "INV-2024-001",
    "issue_date": "2024-01-15",
    "amount": "5250.00",
    "currency": "AED",
    "supplier_name": "Gulf Supplies LLC",
    ...
  },
  "match_result": {
    "status": "PAID",
    "confidence_score": 190,
    "matched_amount": "5250.00",
    "match_reasons": [
      "exact_amount_match",
      "counterparty_name_fuzzy_match(similarity=100)",
      "date_proximity(days=1)",
      "invoice_id_in_reference",
      "iban_match"
    ]
  },
  "matched_transaction": {
    "transaction_id": "TXN-20240116-001",
    "booked_date": "2024-01-16",
    "amount": "5250.00",
    "direction": "CREDIT",
    ...
  }
}
```

---

## API endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/ingest/invoices` | Upload invoices CSV (multipart) |
| POST | `/ingest/transactions` | Upload bank transactions CSV (multipart) |
| POST | `/match/run` | Run matching engine (optional `?date_from=&date_to=`) |
| GET | `/invoice/{invoice_id}/status` | Get settlement status for an invoice |

---

## CSV formats

### Invoices (`sample_invoices.csv`)

| Column | Required | Notes |
|---|---|---|
| `invoice_id` | Yes | Unique key; upsert on re-upload |
| `issue_date` | Yes | Formats: `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY` |
| `amount` | Yes | Positive decimal, 2dp |
| `currency` | No | Default: `AED` |
| `supplier_name` | No | Used for fuzzy name matching |
| `buyer_name` | No | |
| `supplier_iban` | No | Normalised (spaces stripped) for IBAN matching |
| `buyer_iban` | No | |
| `reference_token` | No | Fallback reference looked up in txn description |

### Transactions (`sample_transactions.csv`)

| Column | Required | Notes |
|---|---|---|
| `transaction_id` | Yes | Unique key; upsert on re-upload |
| `booked_date` | Yes | Same date format flexibility as invoices |
| `amount` | Yes | Always positive |
| `currency` | No | Default: `AED` |
| `direction` | Yes | `CREDIT` or `DEBIT` |
| `counterparty_name` | No | Fuzzy-matched against `supplier_name` |
| `counterparty_iban` | No | Exact-matched (normalised) against supplier/buyer IBAN |
| `reference` | No | Searched for invoice_id / reference_token |
| `raw_description` | No | Searched for invoice_id / reference_token |

---

## Matching engine scoring

Only **CREDIT** transactions are evaluated. DEBIT transactions score 0.

| Rule | Points | Condition |
|---|---|---|
| Exact amount | +50 | `abs(invoice.amount - txn.amount) <= 0.01` |
| Name fuzzy match | +30 | rapidfuzz ratio >= 85 |
| Date proximity | +20 | `booked_date` within 7 calendar days of `issue_date` |
| Reference match | +100 | `invoice_id` OR `reference_token` substring found in `txn.reference` / `raw_description` |
| IBAN match | +40 | `supplier_iban` or `buyer_iban` equals `counterparty_iban` (normalised) |

**Max score: 240**

### Decision rules

| Condition | Status |
|---|---|
| Best score < 80 | `UNPAID` |
| Score >= 80 AND `abs(amounts) <= 0.01` | `PAID` |
| Score >= 80 AND `txn.amount < invoice.amount` | `PARTIAL` |
| Score >= 80 AND `txn.amount > invoice.amount` | `UNPAID` (overpayment; v1 deferred) |

---

## Optional API key auth

Set `API_KEY=your-secret` in `.env`.  All endpoints then require the header:

```bash
curl -H "X-API-Key: your-secret" http://localhost:8000/invoice/INV-2024-001/status
```

Leave `API_KEY` unset (or commented out) for open access during development.

---

## Running tests

```bash
# Inside the running container
docker-compose exec app pytest tests/ -v

# Or locally (requires dependencies installed)
pip install -r requirements.txt
pytest tests/ -v
```

Tests are pure unit tests — no database connection required.

---

## Alembic migrations (advanced)

The app auto-creates tables on startup via `Base.metadata.create_all()` (MVP mode).

For production-style migration management:

```bash
# Apply migrations (instead of create_all)
docker-compose exec app alembic upgrade head

# Generate a new migration after model changes
docker-compose exec app alembic revision --autogenerate -m "add_column_xyz"

# Rollback one step
docker-compose exec app alembic downgrade -1
```

> **Note:** If you used `create_all` first, stamp Alembic so it knows the baseline:
> `docker-compose exec app alembic stamp head`

---

## Repo structure

```
/
├── app/
│   ├── main.py                  FastAPI app + lifespan
│   ├── api/
│   │   └── routes.py            All API endpoints
│   ├── core/
│   │   ├── config.py            Pydantic settings
│   │   └── logging.py           Logging configuration
│   ├── db/
│   │   ├── base.py              DeclarativeBase
│   │   ├── session.py           Engine + get_db() dependency
│   │   ├── models.py            Invoice, BankTransaction, MatchResult
│   │   └── migrations/
│   │       ├── env.py           Alembic env
│   │       ├── script.py.mako   Migration template
│   │       └── versions/
│   │           └── 001_initial_schema.py
│   ├── schemas/
│   │   ├── invoice.py
│   │   ├── transaction.py
│   │   └── match.py
│   └── services/
│       ├── ingestion.py         CSV parsing + upsert
│       ├── matching.py          Matching engine orchestration
│       └── scoring.py           compute_match_score()
├── tests/
│   ├── conftest.py              Mock model helpers
│   ├── test_scoring.py          Scoring rule unit tests
│   └── test_matching.py        Selection logic unit tests
├── scripts/
│   ├── sample_invoices.csv
│   └── sample_transactions.csv
├── docker-compose.yml
├── Dockerfile
├── requirements.txt
├── alembic.ini
├── pytest.ini
├── .env.example
└── README.md
```

---

## New Next.js frontend (marketing + app shell)

A separate Next.js 14 frontend is available in `frontend/`.

Run it with:

```bash
cd frontend
npm install
npm run dev
```

Then open `http://localhost:3000`.

---

## Development tips

```bash
# Tail app logs
docker-compose logs -f app

# Rebuild after dependency changes
docker-compose up --build

# Connect to Postgres directly
docker-compose exec db psql -U sie -d settlement_db

# Re-run matching after new transactions uploaded
curl -X POST http://localhost:8000/match/run
```
