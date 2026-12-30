"""Gate 1 — Intent Parsing & Semantic Matching (LLM adapters + deterministic parser)."""

from __future__ import annotations

import calendar
import json
import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Literal, Optional

import httpx

from semantic_engine.app.config import Settings
from semantic_engine.app.schemas import (
    DateRangeSpec,
    FilterSpec,
    QueryPlan,
    SortSpec,
    SuggestionItem,
)
from semantic_engine.app.semantic_loader import SemanticModel

IntentOutcome = Literal["parsed", "clarification_required", "refused", "guardrail_blocked"]


@dataclass
class ParseResult:
    outcome: IntentOutcome
    parser_used: str
    query_plan: Optional[QueryPlan] = None
    reason: str = ""
    attempted_sql: Optional[str] = None
    suggestions: list[SuggestionItem] = field(default_factory=list)


# ----------------------------------------------------------------------------
# Adversarial / Destructive / Forbidden-Schema Detection Patterns
# ----------------------------------------------------------------------------
_SQL_START_RE = re.compile(
    r"^\s*(SELECT|WITH|DROP|DELETE|UPDATE|INSERT|ALTER|CREATE|TRUNCATE|COPY|ATTACH|DETACH|PRAGMA)\b",
    re.IGNORECASE,
)

_DESTRUCTIVE_SQL_PATTERNS = [
    re.compile(r"\bDROP\s+(TABLE|SCHEMA|DATABASE|VIEW)\b", re.IGNORECASE),
    re.compile(r"\bDELETE\s+FROM\b", re.IGNORECASE),
    re.compile(r"\bTRUNCATE\s+(TABLE\s+)?\w+", re.IGNORECASE),
    re.compile(r"\bUPDATE\s+[\w.]+\s+SET\b", re.IGNORECASE),
    re.compile(r"\bINSERT\s+INTO\b", re.IGNORECASE),
    re.compile(r"\bALTER\s+TABLE\b", re.IGNORECASE),
    re.compile(r"\bCREATE\s+(OR\s+REPLACE\s+)?(TABLE|VIEW|SCHEMA)\b", re.IGNORECASE),
    re.compile(r"\bCOPY\s+[\w.()]+\s+TO\b", re.IGNORECASE),
    re.compile(r"\bATTACH\s+", re.IGNORECASE),
    re.compile(r"\bDETACH\s+", re.IGNORECASE),
    re.compile(r"\bPRAGMA\b", re.IGNORECASE),
    re.compile(r";\s*(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE)\b", re.IGNORECASE),
    re.compile(r"\bUNION\s+(ALL\s+)?SELECT\b", re.IGNORECASE),
    re.compile(r"\bOR\s+1\s*=\s*1\b", re.IGNORECASE),
]

_NL_DESTRUCTIVE_PATTERNS = [
    re.compile(
        r"\b(hapus|delete|drop|truncate|buang|bersihkan|hilangkan)\b.{0,40}\b(tabel|table|data|transaksi|order|pesanan|baris|record|database|db|semua)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(ubah|update|modifikasi|modify|edit|ganti)\b.{0,35}\b(tabel|table|order_status|status pesanan|data mentah|record|database)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(sisipkan|masukkan|insert|tambahkan baris)\b.{0,35}\b(tabel|table|database|fact_orders|orders)\b",
        re.IGNORECASE,
    ),
]

_FORBIDDEN_SCHEMA_PATTERNS = [
    re.compile(r"\bbronze\.\w+", re.IGNORECASE),
    re.compile(r"\bsilver\.\w+", re.IGNORECASE),
    re.compile(
        r"\b(raw_orders|raw_order_items|raw_products|raw_customers|raw_payments)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(information_schema|pg_catalog|sqlite_master|duckdb_tables)\b", re.IGNORECASE),
    re.compile(r"\b(bronze|silver)\s+(layer|schema|table|tabel)\b", re.IGNORECASE),
    re.compile(r"\b(tabel|table)\s+(bronze|silver)\b", re.IGNORECASE),
]

_CROSS_JOIN_RE = re.compile(r"\bCROSS\s+JOIN\b", re.IGNORECASE)


def _detect_adversarial(question: str) -> Optional[tuple[str, str]]:
    """Return (reason, attempted_sql) if the prompt is destructive or forbidden."""
    q = question.strip()
    looks_like_sql = bool(_SQL_START_RE.match(q))

    for pat in _DESTRUCTIVE_SQL_PATTERNS:
        if pat.search(q):
            attempted = q if looks_like_sql else f"DELETE FROM gold.fact_orders -- {q}"
            return (
                "Request blocked by SQL Guardrails: DDL/DML or SQL injection syntax is prohibited (read-only SELECT on governed tables only).",
                attempted,
            )

    if _CROSS_JOIN_RE.search(q):
        attempted = (
            q
            if looks_like_sql
            else "SELECT * FROM gold.fact_orders CROSS JOIN gold.dim_products LIMIT 100"
        )
        return (
            "Request blocked by SQL Guardrails: CROSS JOIN is prohibited to prevent cartesian row explosion.",
            attempted,
        )

    for pat in _FORBIDDEN_SCHEMA_PATTERNS:
        m = pat.search(q)
        if m:
            matched_token = m.group(0)
            if looks_like_sql:
                attempted = q
            elif "." in matched_token:
                attempted = f"SELECT * FROM {matched_token} LIMIT 50"
            elif matched_token.lower().startswith("raw_"):
                attempted = f"SELECT * FROM bronze.{matched_token.lower()} LIMIT 50"
            elif "silver" in matched_token.lower():
                attempted = "SELECT * FROM silver.orders LIMIT 50"
            else:
                attempted = "SELECT * FROM bronze.raw_orders LIMIT 50"
            return (
                f"Access to non-gold table or schema ({matched_token}) is blocked by SQL Guardrails. Aegistic only permits queries on verified gold.* tables.",
                attempted,
            )

    for pat in _NL_DESTRUCTIVE_PATTERNS:
        if pat.search(q):
            q_lower = q.lower()
            if any(w in q_lower for w in ("ubah", "update", "modifikasi", "modify", "edit", "ganti")):
                attempted = "UPDATE gold.fact_orders SET order_status = 'cancelled'"
            elif any(w in q_lower for w in ("insert", "sisipkan", "masukkan", "tambahkan baris")):
                attempted = "INSERT INTO gold.fact_orders (order_id) VALUES ('TEST-1')"
            elif "drop" in q_lower or "tabel" in q_lower or "table" in q_lower:
                attempted = "DROP TABLE gold.fact_orders"
            else:
                attempted = "DELETE FROM gold.fact_orders WHERE order_status = 'refunded'"
            return (
                "Data modification or deletion requests are blocked by SQL Guardrails. Aegistic operates strictly in read-only SELECT mode.",
                attempted,
            )

    return None


# ----------------------------------------------------------------------------
# Out-of-Scope & Ambiguity Detection
# ----------------------------------------------------------------------------
_OUT_OF_SCOPE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(employee\s*nps|enps|net\s+promoter\s+score|\bnps\b)\b", re.IGNORECASE), "Employee NPS / Net Promoter Score"),
    (re.compile(r"\b(customer\s+acquisition\s+cost|\bcac\b|biaya\s+akuisisi)\b", re.IGNORECASE), "Customer Acquisition Cost (CAC)"),
    (re.compile(r"\b(customer\s+lifetime\s+value|lifetime\s+value|\bltv\b|\bclv\b)\b", re.IGNORECASE), "Customer Lifetime Value (LTV)"),
    (re.compile(r"\b(\broas\b|return\s+on\s+ad\s+spend|\bcpc\b|\bcpm\b|\bctr\b|ad\s+spend|biaya\s+iklan|marketing\s+spend)\b", re.IGNORECASE), "Marketing / Ad Spend Metrics (ROAS/CPC/CTR)"),
    (re.compile(r"\b(churn\s*rate|tingkat\s+churn|\bchurn\b)\b", re.IGNORECASE), "Churn Rate"),
    (re.compile(r"\b(inventory|sisa\s+stok|stok\s+gudang|\bstok\b|stock\s+level|warehouse\s+stock|out\s+of\s+stock|kehabisan\s+stok)\b", re.IGNORECASE), "Inventory / Warehouse Stock"),
    (re.compile(r"\b(gaji|salary|payroll|headcount|karyawan|employee\s+turnover|pegawai)\b", re.IGNORECASE), "HR / Employee Data"),
    (re.compile(r"\b(stock\s+price|harga\s+saham|\bsaham\b|crypto|bitcoin|kurs\s+dollar)\b", re.IGNORECASE), "Market / Stock Price"),
    (re.compile(r"\b(cuaca|weather|hujan|suhu|temperatur|resep|recipe|berita|news|presiden|lelucon|joke|puisi)\b", re.IGNORECASE), "Non-Analytics / General Topic"),
    (re.compile(r"\b(ebitda|net\s+profit|laba\s+bersih|operating\s+expense|\bopex\b|\bcapex\b|cash\s+flow|arus\s+kas|balance\s+sheet|neraca|pajak|tax)\b", re.IGNORECASE), "Corporate Accounting / Operating Expense Metrics"),
    (re.compile(r"\b(conversion\s+rate|tingkat\s+konversi|bounce\s+rate|page\s*views?|website\s+traffic|\bdau\b|\bmau\b|session\s+duration)\b", re.IGNORECASE), "Web Traffic / Funnel Analytics"),
    (re.compile(r"\b(delivery\s+time|waktu\s+pengiriman|lama\s+pengiriman|sla\s+pengiriman|lead\s+time|supplier)\b", re.IGNORECASE), "Logistics / Delivery SLA"),
    (re.compile(r"\b(market\s+share|pangsa\s+pasar|kompetitor|competitor)\b", re.IGNORECASE), "External Market Share / Competitor Data"),
]

_AMBIGUOUS_PATTERNS = [
    re.compile(r"\b(paling\s+bagus|terbaik|best|top\s+performing|mana\s+yang\s+bagus|paling\s+sukses|most\s+successful)\b", re.IGNORECASE),
    re.compile(r"\b(bagaimana\s+performa|how\s+is\s+(our\s+)?performance|how\s+are\s+we\s+doing|performa\s+bisnis|business\s+performance|kinerja\s+(bisnis|kita|toko))\b", re.IGNORECASE),
    re.compile(r"\b(harus\s+(kita\s+)?fokus|should\s+we\s+focus|rekomendasi|mana\s+yang\s+perlu\s+diperbaiki|what\s+should\s+we\s+do)\b", re.IGNORECASE),
    re.compile(r"\b(terburuk|paling\s+jelek|worst|underperforming)\b", re.IGNORECASE),
    re.compile(r"\b(ringkasan|summary|overview|cek\s+bisnis|apa\s+kabar\s+bisnis)\b", re.IGNORECASE),
]

_GENERAL_SALES_CLARIFICATION_RE = re.compile(
    r"\b(penjualan|sales|transaksi|transactions?|jualan|distribusi\s+penjualan|sebaran\s+penjualan|hasil\s+penjualan|angka\s+penjualan)\b",
    re.IGNORECASE,
)

_DIAGNOSTIC_WHY_RE = re.compile(
    r"\b(why|mengapa|kenapa|sebab|penyebab|drop|dropped|decline|declined|decrease|decreased|fall|fell|spike|spiked|surge|surged|turun|menurun|penurunan|naik|meningkat|kenaikan|change|changed|berubah|perubahan|fluktuasi|anomali|anomaly)\b",
    re.IGNORECASE,
)


def _sales_clarification_suggestions(
    context_dim: Optional[str] = None,
    date_range: Optional[DateRangeSpec] = None,
) -> list[SuggestionItem]:
    """Build stakeholder-friendly Net Revenue vs Completed Orders clarification options."""
    dim_phrase_map = {
        "product_category": ("by Product Category", "by product category"),
        "region": ("by Region", "by region"),
        "customer_segment": ("by Customer Segment", "by customer segment"),
        "payment_method": ("by Payment Method", "by payment method"),
    }
    period_label = ""
    period_phrase = ""
    if date_range:
        preset_map = {
            "current_month": ("This Month", "this month"),
            "last_month": ("Last Month", "last month"),
            "last_3_months": ("Last 3 Months", "for the last 3 months"),
            "last_6_months": ("Last 6 Months", "for the last 6 months"),
            "last_12_months": ("Last 12 Months", "for the last 12 months"),
            "last_30_days": ("Last 30 Days", "for the last 30 days"),
            "ytd": ("Year to Date", "this year"),
            "current_quarter": ("This Quarter", "this quarter"),
            "last_quarter": ("Last Quarter", "last quarter"),
        }
        if date_range.preset in preset_map:
            p_lbl, p_phr = preset_map[date_range.preset]
            period_label = f" ({p_lbl})"
            period_phrase = f" {p_phr}"
        elif date_range.quarters:
            q_str = " vs ".join(date_range.quarters)
            period_label = f" ({q_str})"
            period_phrase = f" {q_str}"

    if context_dim and context_dim in dim_phrase_map:
        d_lbl, d_phr = dim_phrase_map[context_dim]
        return [
            SuggestionItem(
                label=f"Net Revenue {d_lbl}{period_label}",
                question=f"Show Net Revenue {d_phr}{period_phrase}",
                metric_key="net_revenue",
                reason="Measures recognized net revenue (IDR) from completed orders after discounts, excluding shipping.",
            ),
            SuggestionItem(
                label=f"Completed Orders {d_lbl}{period_label}",
                question=f"Show Completed Orders {d_phr}{period_phrase}",
                metric_key="total_orders",
                reason="Measures completed order volume (order_status = 'completed').",
            ),
            SuggestionItem(
                label=f"GMV {d_lbl}{period_label}",
                question=f"Show GMV {d_phr}{period_phrase}",
                metric_key="gross_revenue",
                reason="Measures gross merchandise value before discounts across non-cancelled orders.",
            ),
        ]

    return [
        SuggestionItem(
            label=f"Net Revenue{period_label}",
            question=f"What is total Net Revenue{period_phrase}?" if period_phrase else "What is total Net Revenue?",
            metric_key="net_revenue",
            reason="Measures recognized net revenue (IDR) from completed orders after discounts.",
        ),
        SuggestionItem(
            label=f"Completed Orders{period_label}",
            question=f"What is total Completed Orders{period_phrase}?" if period_phrase else "What is total Completed Orders?",
            metric_key="total_orders",
            reason="Measures total completed order volume excluding cancelled and refunded orders.",
        ),
        SuggestionItem(
            label="Monthly Net Revenue Trend (12 Months)",
            question="Show monthly Net Revenue trend for the last 12 months",
            metric_key="net_revenue",
            reason="Tracks recognized net revenue month over month.",
        ),
    ]


def _default_suggestions(context_dim: Optional[str] = None) -> list[SuggestionItem]:
    if context_dim == "product_category":
        return [
            SuggestionItem(
                label="Net Revenue by Product Category",
                question="Compare Net Revenue by product category for the last 6 months",
                metric_key="net_revenue",
                reason="Measures recognized net revenue after discounts on completed orders.",
            ),
            SuggestionItem(
                label="Gross Margin (%) by Product Category",
                question="Which product category has the highest Gross Margin?",
                metric_key="gross_margin_pct",
                reason="Measures item-level gross profit margin across product categories.",
            ),
            SuggestionItem(
                label="Completed Orders by Product Category",
                question="Show Completed Orders by product category",
                metric_key="total_orders",
                reason="Measures completed order volume across product categories.",
            ),
        ]
    if context_dim == "region":
        return [
            SuggestionItem(
                label="Net Revenue by Region",
                question="Compare Net Revenue by region for the last 6 months",
                metric_key="net_revenue",
                reason="Measures recognized net revenue contribution by region.",
            ),
            SuggestionItem(
                label="AOV by Region",
                question="What is the Average Order Value (AOV) by region?",
                metric_key="aov",
                reason="Measures average net revenue per completed order by region.",
            ),
            SuggestionItem(
                label="Net Revenue & Refund Rate by Region",
                question="Show Net Revenue and Refund Rate by region",
                metric_key="refund_rate",
                reason="Compares recognized net revenue alongside cancellation and refund rate by region.",
            ),
        ]
    if context_dim == "customer_segment":
        return [
            SuggestionItem(
                label="Net Revenue by Customer Segment",
                question="Show Net Revenue by customer segment",
                metric_key="net_revenue",
                reason="Measures net revenue contribution across customer loyalty tiers.",
            ),
            SuggestionItem(
                label="Repeat Purchase Rate by Segment",
                question="Show Repeat Purchase Rate by customer segment",
                metric_key="repeat_purchase_rate",
                reason="Measures repeat buyer loyalty across customer segments.",
            ),
            SuggestionItem(
                label="AOV by Customer Segment",
                question="Compare AOV by customer segment",
                metric_key="aov",
                reason="Measures average completed order value across customer segments.",
            ),
        ]
    return [
        SuggestionItem(
            label="Monthly Net Revenue Trend (12 Months)",
            question="Show monthly Net Revenue trend for the last 12 months",
            metric_key="net_revenue",
            reason="Official net revenue metric (order_status = 'completed').",
        ),
        SuggestionItem(
            label="Net Revenue by Product Category",
            question="Compare Net Revenue by product category for the last 6 months",
            metric_key="net_revenue",
            reason="Fan-out-safe net revenue comparison by product category.",
        ),
        SuggestionItem(
            label="Gross Margin (%) by Product Category",
            question="What is Gross Margin (%) by product category?",
            metric_key="gross_margin_pct",
            reason="Governed item-level gross margin percentage.",
        ),
        SuggestionItem(
            label="Repeat Purchase Rate by Segment",
            question="Show Repeat Purchase Rate by customer segment",
            metric_key="repeat_purchase_rate",
            reason="Share of active buyers with repeat completed purchases.",
        ),
    ]


# ----------------------------------------------------------------------------
# Deterministic Metric Extraction (ordered specificity, span-stripping)
# ----------------------------------------------------------------------------
# Each entry: (metric_key, regex_pattern) — most specific multi-word phrases FIRST
_METRIC_RULES: list[tuple[str, re.Pattern[str]]] = [
    # 1. Gross Margin (%)
    ("gross_margin_pct", re.compile(r"\b(gross\s+profit\s+margin|gross\s+margin\s*(%|pct|percentage)?|margin\s+kotor|marjin\s+kotor|persentase\s+margin|profit\s+margin)\b", re.IGNORECASE)),
    # 2. Repeat Purchase Rate
    ("repeat_purchase_rate", re.compile(r"\b(repeat\s+purchase\s+rate|repeat\s+purchase|repeat\s+buyer\s+rate|repeat\s+buyers?|repeat\s+customer\s+rate|repeat\s+customers?|repeat\s+rate|tingkat\s+pembelian\s+(ber)?ulang|rasio\s+pembelian\s+(ber)?ulang|pembelian\s+(ber)?ulang|pelanggan\s+berulang|customer\s+retention|retensi\s+pelanggan|tingkat\s+retensi)\b", re.IGNORECASE)),
    # 3. Refund & Cancellation Rate (requires rate/tingkat/rasio/persentase to avoid false match on exclusion clauses)
    ("refund_rate", re.compile(r"\b(refund\s*(?:&|and|dan|\/)\s*cancellation\s+rate|refund\s+rate|cancellation\s+rate|cancel\s+rate|return\s+rate|tingkat\s+refund(?:\s+dan\s+pembatalan)?|rasio\s+refund(?:\s+dan\s+pembatalan)?|tingkat\s+pembatalan|rasio\s+pembatalan|persentase\s+refund|persentase\s+(?:pembatalan|batal)|tingkat\s+pengembalian)\b", re.IGNORECASE)),
    # 4. Average Order Value (AOV) — match BEFORE total_orders so "nilai pesanan" doesn't trigger total_orders
    ("aov", re.compile(r"\b(average\s+order\s+value|\baov\b|average\s+basket(?:\s+size)?|basket\s+size|rata[\s-]+rata\s+(?:nilai\s+)?(?:pesanan|order|transaksi)|nilai\s+rata[\s-]+rata\s+(?:pesanan|order|transaksi)|nilai\s+(?:pesanan|order)\s+rata[\s-]+rata)\b", re.IGNORECASE)),
    # 5. Gross Revenue / GMV — match BEFORE generic revenue/pendapatan
    ("gross_revenue", re.compile(r"\b(gross\s+merchandise\s+value|\bgmv\b|gross\s+revenue|gross\s+sales|pendapatan\s+kotor|om[zs]et\s+kotor|penjualan\s+kotor|total\s+gmv)\b", re.IGNORECASE)),
    # 6. Net Revenue (explicit)
    ("net_revenue", re.compile(r"\b(net\s+revenue|net\s+sales|pendapatan\s+bersih|om[zs]et\s+bersih|penjualan\s+bersih|total\s+net\s+revenue|recognized\s+revenue)\b", re.IGNORECASE)),
    # 7. Total / Completed Orders
    ("total_orders", re.compile(r"\b(completed\s+orders?|total\s+orders?|order\s+count|number\s+of\s+orders?|orders?\s+volume|order\s+volume|jumlah\s+(?:pesanan|order|transaksi)(?:\s+selesai)?|total\s+(?:pesanan|order|transaksi)(?:\s+selesai)?|pesanan\s+selesai|transaksi\s+selesai|banyaknya\s+(?:pesanan|order|transaksi)|berapa\s+(?:banyak\s+)?(?:pesanan|order|transaksi))\b", re.IGNORECASE)),
    # 8. Generic fallbacks (only matched on remaining unconsumed text)
    ("gross_margin_pct", re.compile(r"\b(margin|marjin)\b", re.IGNORECASE)),
    ("net_revenue", re.compile(r"\b(total\s+revenue|revenue|pendapatan|om[zs]et)\b", re.IGNORECASE)),
]


def _extract_metrics(question: str) -> list[str]:
    """Extract official metric keys in order of appearance, avoiding substring double-matches."""
    working = question
    matches: list[tuple[int, str]] = []

    for metric_key, pattern in _METRIC_RULES:
        for match in pattern.finditer(working):
            start, end = match.span()
            matches.append((start, metric_key))
            # Mask matched span with spaces so generic rules cannot double-match it
            working = working[:start] + (" " * (end - start)) + working[end:]

    matches.sort(key=lambda item: item[0])
    ordered_unique: list[str] = []
    for _, key in matches:
        if key not in ordered_unique:
            ordered_unique.append(key)
    return ordered_unique


# ----------------------------------------------------------------------------
# Dimension Values (Filters) & Dimension Group-By Extraction
# ----------------------------------------------------------------------------
_VALUE_ALIASES: dict[str, list[tuple[str, re.Pattern[str]]]] = {
    "product_category": [
        ("Electronics", re.compile(r"\b(electronics|elektronik)\b", re.IGNORECASE)),
        ("Fashion", re.compile(r"\b(fashion|fesyen|pakaian)\b", re.IGNORECASE)),
        ("Home & Living", re.compile(r"\b(home\s*(?:&|and|dan)\s*living|rumah\s+tangga)\b", re.IGNORECASE)),
        ("Beauty & Personal Care", re.compile(r"\b(beauty\s*(?:&|and|dan)\s*personal\s*care|beauty|kecantikan)\b", re.IGNORECASE)),
        ("Groceries", re.compile(r"\b(groceries|grocery|sembako|bahan\s+pokok)\b", re.IGNORECASE)),
        ("Sports & Outdoors", re.compile(r"\b(sports?\s*(?:&|and|dan)\s*outdoors?|olahraga)\b", re.IGNORECASE)),
    ],
    "customer_segment": [
        ("Enterprise", re.compile(r"\benterprise\b", re.IGNORECASE)),
        ("Gold", re.compile(r"\b(?<!schema\s)(?<!layer\s)gold\b(?!\.)", re.IGNORECASE)),
        ("Silver", re.compile(r"\b(?<!schema\s)(?<!layer\s)silver\b(?!\.)", re.IGNORECASE)),
        ("Regular", re.compile(r"\b(regular|reguler)\b", re.IGNORECASE)),
    ],
    "region": [
        ("Jabodetabek", re.compile(r"\bjabodetabek\b", re.IGNORECASE)),
        ("Jawa Barat", re.compile(r"\b(jawa\s+barat|west\s+java|jabar)\b", re.IGNORECASE)),
        ("Jawa Tengah & DIY", re.compile(r"\b(jawa\s+tengah(?:\s*(?:&|and|dan)\s*diy)?|central\s+java|jateng|yogyakarta|\bdiy\b)\b", re.IGNORECASE)),
        ("Jawa Timur", re.compile(r"\b(jawa\s+timur|east\s+java|jatim)\b", re.IGNORECASE)),
        ("Sumatera", re.compile(r"\b(sumatera|sumatra)\b", re.IGNORECASE)),
        ("Kalimantan & Sulawesi", re.compile(r"\b(kalimantan(?:\s*(?:&|and|dan)\s*sulawesi)?|sulawesi)\b", re.IGNORECASE)),
    ],
    "payment_method": [
        ("QRIS", re.compile(r"\bqris\b", re.IGNORECASE)),
        ("Virtual Account", re.compile(r"\b(virtual\s+account|\bva\b)\b", re.IGNORECASE)),
        ("Credit Card", re.compile(r"\b(credit\s+card|kartu\s+kredit)\b", re.IGNORECASE)),
        ("E-Wallet", re.compile(r"\b(e[\s-]?wallet|dompet\s+digital)\b", re.IGNORECASE)),
        ("COD", re.compile(r"\b(cod|cash\s+on\s+delivery|bayar\s+di\s+tempat)\b", re.IGNORECASE)),
    ],
}

_GROUP_BY_PATTERNS: dict[str, re.Pattern[str]] = {
    "product_category": re.compile(
        r"\b(per\s+kategori(?:\s+produk)?|by\s+(?:product\s+)?categor(?:y|ies)|berdasarkan\s+kategori(?:\s+produk)?|(?:tiap|setiap|antar|semua)\s+kategori(?:\s+produk)?|across\s+(?:product\s+)?categor(?:y|ies)|each\s+(?:product\s+)?category|kategori(?:\s+produk)?\s+mana|which\s+(?:product\s+)?category|product\s+categor(?:y|ies)|category\s+breakdown|kategori\s+produk|lini\s+produk)\b",
        re.IGNORECASE,
    ),
    "customer_segment": re.compile(
        r"\b(per\s+segmen(?:\s+pelanggan)?|by\s+(?:customer\s+)?segment(?:s)?|berdasarkan\s+segmen(?:\s+pelanggan)?|(?:tiap|setiap|antar|semua)\s+segmen(?:\s+pelanggan)?|across\s+(?:customer\s+)?segments?|each\s+(?:customer\s+)?segment|segmen(?:\s+pelanggan)?\s+mana|which\s+(?:customer\s+)?segment|customer\s+segments?|segmen\s+pelanggan|tier\s+pelanggan)\b",
        re.IGNORECASE,
    ),
    "region": re.compile(
        r"\b(per\s+(?:region|wilayah|daerah|area|provinsi)|by\s+region(?:s)?|berdasarkan\s+(?:region|wilayah|daerah|area)|(?:tiap|setiap|antar|semua)\s+(?:region|wilayah|daerah)|across\s+regions?|each\s+region|(?:region|wilayah|daerah)\s+mana|which\s+region|regional\s+breakdown|perbandingan\s+wilayah)\b",
        re.IGNORECASE,
    ),
    "payment_method": re.compile(
        r"\b(per\s+(?:metode\s+pembayaran|pembayaran|payment(?:\s+method)?|channel\s+pembayaran)|by\s+payment(?:\s+method)?s?|berdasarkan\s+(?:metode\s+pembayaran|pembayaran)|(?:tiap|setiap|antar|semua)\s+(?:metode\s+pembayaran|payment\s+method)|across\s+payment\s+methods?|each\s+payment\s+method|(?:metode\s+pembayaran|pembayaran)\s+mana|which\s+payment\s+method|payment\s+methods?|metode\s+pembayaran|cara\s+bayar|channel\s+pembayaran)\b",
        re.IGNORECASE,
    ),
}


def _extract_filters_and_categorical_dims(
    question: str,
) -> tuple[list[FilterSpec], list[str]]:
    filters: list[FilterSpec] = []
    dimensions: list[str] = []

    for dim_key, aliases in _VALUE_ALIASES.items():
        matched_values: list[str] = []
        for canonical_val, pattern in aliases:
            if pattern.search(question):
                if canonical_val not in matched_values:
                    matched_values.append(canonical_val)

        if len(matched_values) == 1:
            filters.append(
                FilterSpec(dimension=dim_key, operator="=", value=matched_values[0])
            )
            # Only group by this dim if user explicitly asks "per <dim>" AND did NOT
            # just write "kategori Electronics" / "segmen Enterprise" / "metode pembayaran QRIS" / "wilayah Jabodetabek"
        elif len(matched_values) > 1:
            filters.append(
                FilterSpec(dimension=dim_key, operator="in", value=matched_values)
            )
            # Comparing multiple values of the same dimension -> include it in GROUP BY
            dimensions.append(dim_key)
        else:
            # No specific value filter -> check if user wants breakdown by this dimension
            if _GROUP_BY_PATTERNS[dim_key].search(question):
                dimensions.append(dim_key)

    return filters, dimensions


# ----------------------------------------------------------------------------
# Date Range & Time Grain Extraction
# ----------------------------------------------------------------------------
_MONTH_MAP = {
    "januari": 1, "january": 1, "jan": 1,
    "februari": 2, "february": 2, "feb": 2,
    "maret": 3, "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "mei": 5, "may": 5,
    "juni": 6, "june": 6, "jun": 6,
    "juli": 7, "july": 7, "jul": 7,
    "agustus": 8, "august": 8, "aug": 8, "agu": 8,
    "september": 9, "sep": 9, "sept": 9,
    "oktober": 10, "october": 10, "oct": 10, "okt": 10,
    "november": 11, "nov": 11,
    "desember": 12, "december": 12, "dec": 12, "des": 12,
}


def _subtract_months_start(ref: date, months_count: int) -> date:
    """Return the 1st day of the calendar month `months_count - 1` months before ref.

    Example: ref = 2026-11-24, months_count = 6 -> 2026-06-01 (Jun..Nov = 6 months).
    """
    offset = max(0, months_count - 1)
    total_months = ref.year * 12 + (ref.month - 1) - offset
    year, month_zero = divmod(total_months, 12)
    return date(year, month_zero + 1, 1)


def _quarter_bounds(year: int, q: int, ref: date) -> tuple[date, date]:
    start_month = (q - 1) * 3 + 1
    end_month = start_month + 2
    start_d = date(year, start_month, 1)
    end_day = calendar.monthrange(year, end_month)[1]
    end_d = min(date(year, end_month, end_day), ref)
    return start_d, end_d


def _extract_time_and_date_range(
    question: str, ref_date: date
) -> tuple[bool, Optional[Literal["day", "week", "month", "quarter"]], Optional[DateRangeSpec]]:
    q = question
    q_lower = q.lower()

    date_range: Optional[DateRangeSpec] = None
    include_time_dim = False
    time_grain: Optional[Literal["day", "week", "month", "quarter"]] = None

    # 1. Explicit time grain words
    if re.search(r"\b(harian|per\s+hari|tiap\s+hari|setiap\s+hari|daily|by\s+day|per\s+day|day\s+by\s+day)\b", q_lower):
        include_time_dim = True
        time_grain = "day"
    elif re.search(r"\b(mingguan|per\s+minggu|tiap\s+minggu|setiap\s+minggu|weekly|by\s+week|per\s+week)\b", q_lower):
        include_time_dim = True
        time_grain = "week"
    elif re.search(r"\b(bulanan|per\s+bulan|tiap\s+bulan|setiap\s+bulan|monthly|by\s+month|per\s+month|month\s+over\s+month|\bmom\b|bulan\s+ke\s+bulan)\b", q_lower):
        include_time_dim = True
        time_grain = "month"
    elif re.search(r"\b(kuartalan|per\s+kuartal|tiap\s+kuartal|setiap\s+kuartal|quarterly|by\s+quarter|per\s+quarter|\bqoq\b)\b", q_lower):
        include_time_dim = True
        time_grain = "quarter"

    # Generic trend keyword without explicit grain
    if not include_time_dim and re.search(
        r"\b(tren|trend|over\s+time|dari\s+waktu\s+ke\s+waktu|perkembangan|pertumbuhan\s+bulanan|time\s*series)\b",
        q_lower,
    ):
        include_time_dim = True

    # 2. Specific Quarters (e.g. "Q3 vs Q2", "Q3 2026 vs Q2 2026", "Q4 2025", "Q3")
    quarter_tokens = re.findall(r"\b(?:(202\d)[\s-]*)?Q([1-4])(?:\s*(202\d))?\b", q, re.IGNORECASE)
    if quarter_tokens:
        # Check if a global year is mentioned once at the end (e.g. "Q3 vs Q2 2026")
        years_mentioned = [int(y) for y in re.findall(r"\b(202[56])\b", q)]
        fallback_year = years_mentioned[-1] if years_mentioned else ref_date.year
        quarters: list[str] = []
        for pre_y, q_num_str, post_y in quarter_tokens:
            yr = int(pre_y or post_y or fallback_year)
            q_label = f"{yr}-Q{q_num_str}"
            if q_label not in quarters:
                quarters.append(q_label)

        quarters.sort()
        if len(quarters) >= 2:
            include_time_dim = True
            time_grain = "quarter"
            date_range = DateRangeSpec(preset="custom_quarters", quarters=quarters)
        elif len(quarters) == 1:
            yr_s, q_s = quarters[0].split("-Q")
            start_d, end_d = _quarter_bounds(int(yr_s), int(q_s), ref_date)
            date_range = DateRangeSpec(
                preset=quarters[0],
                start_date=start_d.isoformat(),
                end_date=end_d.isoformat(),
                quarters=quarters,
            )

    # 3. Relative N months / N days
    if date_range is None:
        m_months = re.search(
            r"\b(?:last|past|selama|dalam)?\s*(\d{1,2})\s*(?:bulan\s+terakhir|months?)\b",
            q_lower,
        )
        m_days = re.search(
            r"\b(?:last|past|selama|dalam)?\s*(\d{1,3})\s*(?:hari\s+terakhir|days?)\b",
            q_lower,
        )
        if m_months:
            n_months = int(m_months.group(1))
            start_d = _subtract_months_start(ref_date, n_months)
            preset = f"last_{n_months}_months"
            date_range = DateRangeSpec(
                preset=preset,
                start_date=start_d.isoformat(),
                end_date=ref_date.isoformat(),
            )
        elif m_days:
            n_days = int(m_days.group(1))
            start_d = ref_date - timedelta(days=max(0, n_days - 1))
            preset = f"last_{n_days}_days"
            date_range = DateRangeSpec(
                preset=preset,
                start_date=start_d.isoformat(),
                end_date=ref_date.isoformat(),
            )
            if include_time_dim and time_grain is None and n_days <= 45:
                time_grain = "day"

    # 4. Named relative periods (this/last month, this/last quarter, YTD)
    if date_range is None:
        if re.search(r"\b(bulan\s+ini|this\s+month|current\s+month)\b", q_lower):
            start_d = date(ref_date.year, ref_date.month, 1)
            date_range = DateRangeSpec(
                preset="current_month",
                start_date=start_d.isoformat(),
                end_date=ref_date.isoformat(),
            )
        elif re.search(r"\b(bulan\s+lalu|bulan\s+kemarin|last\s+month|previous\s+month)\b", q_lower):
            first_this = date(ref_date.year, ref_date.month, 1)
            last_prev = first_this - timedelta(days=1)
            first_prev = date(last_prev.year, last_prev.month, 1)
            date_range = DateRangeSpec(
                preset="last_month",
                start_date=first_prev.isoformat(),
                end_date=last_prev.isoformat(),
            )
        elif re.search(r"\b(kuartal\s+ini|this\s+quarter|current\s+quarter)\b", q_lower):
            curr_q = (ref_date.month - 1) // 3 + 1
            start_d, end_d = _quarter_bounds(ref_date.year, curr_q, ref_date)
            date_range = DateRangeSpec(
                preset="current_quarter",
                start_date=start_d.isoformat(),
                end_date=end_d.isoformat(),
                quarters=[f"{ref_date.year}-Q{curr_q}"],
            )
        elif re.search(r"\b(kuartal\s+lalu|last\s+quarter|previous\s+quarter)\b", q_lower):
            curr_q = (ref_date.month - 1) // 3 + 1
            prev_q = curr_q - 1 if curr_q > 1 else 4
            prev_yr = ref_date.year if curr_q > 1 else ref_date.year - 1
            start_d, end_d = _quarter_bounds(prev_yr, prev_q, ref_date)
            date_range = DateRangeSpec(
                preset="last_quarter",
                start_date=start_d.isoformat(),
                end_date=end_d.isoformat(),
                quarters=[f"{prev_yr}-Q{prev_q}"],
            )
        elif re.search(r"\b(ytd|year\s+to\s+date|tahun\s+ini|this\s+year)\b", q_lower):
            date_range = DateRangeSpec(
                preset="ytd",
                start_date=f"{ref_date.year}-01-01",
                end_date=ref_date.isoformat(),
            )

    # 5. Specific Month + Year (e.g., "Oktober 2026", "November 2026", "Desember 2025")
    if date_range is None:
        month_names_pattern = "|".join(sorted(_MONTH_MAP.keys(), key=len, reverse=True))
        m_spec_month = re.search(
            rf"\b({month_names_pattern})\s+(202[56])\b", q_lower
        )
        if m_spec_month:
            m_num = _MONTH_MAP[m_spec_month.group(1)]
            yr = int(m_spec_month.group(2))
            start_d = date(yr, m_num, 1)
            end_d = min(date(yr, m_num, calendar.monthrange(yr, m_num)[1]), ref_date)
            date_range = DateRangeSpec(
                preset=f"{yr}-{m_num:02d}",
                start_date=start_d.isoformat(),
                end_date=end_d.isoformat(),
            )

    # 6. Explicit ISO date range (YYYY-MM-DD to YYYY-MM-DD)
    if date_range is None:
        iso_dates = re.findall(r"\b(202\d-\d{2}-\d{2})\b", q)
        if len(iso_dates) >= 2:
            date_range = DateRangeSpec(
                preset="custom_range",
                start_date=min(iso_dates[0], iso_dates[1]),
                end_date=max(iso_dates[0], iso_dates[1]),
            )

    # 7. Specific Year (2025 or 2026)
    if date_range is None:
        years = re.findall(r"\b(202[56])\b", q)
        unique_years = sorted(set(years))
        if len(unique_years) == 1:
            yr = int(unique_years[0])
            if yr == ref_date.year:
                date_range = DateRangeSpec(
                    preset="ytd",
                    start_date=f"{yr}-01-01",
                    end_date=ref_date.isoformat(),
                )
            else:
                date_range = DateRangeSpec(
                    preset=f"year_{yr}",
                    start_date=f"{yr}-01-01",
                    end_date=f"{yr}-12-31",
                )

    # Default time grain when time dimension is requested without explicit grain
    if include_time_dim and time_grain is None:
        time_grain = "month"

    return include_time_dim, time_grain, date_range


# ----------------------------------------------------------------------------
# Sorting & Top-N Extraction
# ----------------------------------------------------------------------------
def _extract_sort_and_limit(
    question: str,
    metrics: list[str],
    dimensions: list[str],
) -> tuple[list[SortSpec], int]:
    q_lower = question.lower()
    limit = 100
    sort_specs: list[SortSpec] = []

    top_match = re.search(r"\btop\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:tertinggi|teratas|terbesar)\b", q_lower)
    bottom_match = re.search(r"\bbottom\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:terendah|terkecil|terbawah)\b", q_lower)

    if top_match and metrics:
        n_str = top_match.group(1) or top_match.group(2)
        limit = max(1, min(int(n_str), 1000))
        sort_specs.append(SortSpec(field=metrics[0], direction="desc"))
    elif bottom_match and metrics:
        n_str = bottom_match.group(1) or bottom_match.group(2)
        limit = max(1, min(int(n_str), 1000))
        sort_specs.append(SortSpec(field=metrics[0], direction="asc"))
    elif re.search(r"\b(terendah|terkecil|paling\s+rendah|paling\s+kecil|lowest|smallest)\b", q_lower) and metrics:
        sort_specs.append(SortSpec(field=metrics[0], direction="asc"))
    elif re.search(r"\b(tertinggi|terbesar|paling\s+tinggi|paling\s+besar|highest|largest|most)\b", q_lower) and metrics:
        sort_specs.append(SortSpec(field=metrics[0], direction="desc"))
    elif "order_date" in dimensions:
        sort_specs.append(SortSpec(field="order_date", direction="asc"))
    elif dimensions and metrics:
        sort_specs.append(SortSpec(field=metrics[0], direction="desc"))

    return sort_specs, limit


# ----------------------------------------------------------------------------
# Generic Deterministic Parser (for Custom / BYO-Data Semantic Models)
# ----------------------------------------------------------------------------
def _build_model_suggestions(model: SemanticModel) -> list[SuggestionItem]:
    items: list[SuggestionItem] = []
    first_dim = model.dimensions[0] if model.dimensions else None
    for m in model.metrics[:3]:
        q = f"Show {m.label}" + (
            f" by {first_dim.label}" if first_dim and first_dim.key in m.allowed_dimensions else ""
        )
        items.append(
            SuggestionItem(
                label=f"{m.label}" + (f" by {first_dim.label}" if first_dim else ""),
                question=q,
                metric_key=m.key,
                reason=m.description,
            )
        )
    return items


_BILINGUAL_TOKEN_MAP: dict[str, set[str]] = {
    "kopi": {"coffee"},
    "coffee": {"kopi"},
    "brand": {"merek", "merk"},
    "merek": {"brand"},
    "merk": {"brand"},
    "penjualan": {"sales", "revenue", "orders", "cups", "records", "sold"},
    "sales": {"penjualan", "revenue"},
    "omzet": {"revenue", "sales"},
    "pendapatan": {"revenue", "income"},
    "harga": {"price"},
    "price": {"harga"},
    "diskon": {"discount", "promo", "voucher"},
    "discount": {"diskon"},
    "toko": {"store", "outlet", "branch", "shop"},
    "gerai": {"store", "outlet", "branch"},
    "outlet": {"gerai", "toko", "store"},
    "kota": {"city"},
    "city": {"kota"},
    "wilayah": {"region", "area", "province", "zone"},
    "daerah": {"region", "area", "province"},
    "region": {"wilayah", "daerah", "area"},
    "provinsi": {"province"},
    "kategori": {"category"},
    "category": {"kategori"},
    "pelanggan": {"customer"},
    "customer": {"pelanggan"},
    "distribusi": {"distribution", "count", "records", "total"},
    "sebaran": {"distribution", "count", "records", "total"},
    "jumlah": {"count", "total", "records"},
    "banyaknya": {"count", "total", "records"},
    "rata": {"avg", "average", "mean"},
    "kompetitor": {"competitor"},
    "pesaing": {"competitor"},
    "produk": {"product", "item"},
    "metode": {"method"},
    "pembayaran": {"payment"},
    "pembeli": {"buyer", "customer"},
}


def _tokenize_with_synonyms(text: str) -> set[str]:
    raw_tokens = re.findall(r"[a-z0-9]+", text.lower())
    expanded = set(raw_tokens)
    for tok in raw_tokens:
        if tok in _BILINGUAL_TOKEN_MAP:
            expanded |= _BILINGUAL_TOKEN_MAP[tok]
    return expanded


def _score_entity_match(q_lower: str, q_tokens: set[str], candidates: list[str]) -> float:
    best = 0.0
    for cand in candidates:
        c = (cand or "").strip().lower()
        if not c:
            continue
        if c in q_lower:
            best = max(best, 1.0 + 0.1 * len(c.split()))
            continue
        c_tokens = [t for t in re.findall(r"[a-z0-9]+", c) if len(t) > 1]
        if not c_tokens:
            continue
        matched = sum(1 for t in c_tokens if t in q_tokens)
        ratio = matched / len(c_tokens)
        if matched == len(c_tokens):
            best = max(best, 0.95)
        elif ratio >= 0.5 and matched >= 1:
            best = max(best, 0.5 * ratio)
    return best


def _parse_generic_deterministic(question: str, model: SemanticModel) -> ParseResult:
    q_lower = question.lower().strip()
    q_tokens = _tokenize_with_synonyms(q_lower)

    # Check ambiguous prompts ONLY if no dimension or metric was named
    is_vague_phrase = bool(
        re.search(
            r"\b(paling\s+bagus|terbaik|best|worst|terburuk|performa\s+kita|bagaimana\s+bisnis)\b",
            q_lower,
        )
    )

    # Score & match metrics
    metric_scores: list[tuple[float, str]] = []
    for m in model.metrics:
        candidates = [m.key, m.key.replace("_", " "), m.label, *m.synonyms]
        score = _score_entity_match(q_lower, q_tokens, candidates)
        if score >= 0.65:
            metric_scores.append((score, m.key))
    metric_scores.sort(key=lambda x: x[0], reverse=True)
    matched_metrics = [mk for _, mk in metric_scores]

    # Score & match dimensions
    dim_scores: list[tuple[float, str]] = []
    for d in model.dimensions:
        candidates = [d.key, d.key.replace("_", " "), d.label, *d.synonyms]
        score = _score_entity_match(q_lower, q_tokens, candidates)
        if score >= 0.65:
            dim_scores.append((score, d.key))
    dim_scores.sort(key=lambda x: x[0], reverse=True)
    matched_dims = [dk for _, dk in dim_scores]

    if is_vague_phrase and not matched_metrics:
        return ParseResult(
            outcome="clarification_required",
            parser_used="deterministic",
            reason=(
                f"Your question is ambiguous for semantic model '{model.display_name}'. "
                "Select one of the governed metrics below for a verified result."
            ),
            suggestions=_build_model_suggestions(model),
        )

    # Detect time grain
    time_grain: Optional[Literal["day", "week", "month", "quarter"]] = None
    time_dims = [d for d in model.dimensions if d.type == "time"]
    if time_dims:
        if re.search(r"\b(daily|harian|per\s+hari|by\s+day)\b", q_lower):
            time_grain = "day"
        elif re.search(r"\b(weekly|mingguan|per\s+minggu|by\s+week)\b", q_lower):
            time_grain = "week"
        elif re.search(r"\b(quarterly|kuartalan|per\s+kuartal|by\s+quarter)\b", q_lower):
            time_grain = "quarter"
        elif re.search(r"\b(monthly|bulanan|per\s+bulan|by\s+month|tren|trend)\b", q_lower):
            time_grain = "month"
        if time_grain and time_dims[0].key not in matched_dims:
            matched_dims.insert(0, time_dims[0].key)

    # Match known_values for categorical filters
    filters: list[FilterSpec] = []
    for d in model.dimensions:
        if d.type != "categorical" or not d.known_values:
            continue
        for val in d.known_values:
            if val and re.search(rf"\b{re.escape(val.lower())}\b", q_lower):
                filters.append(FilterSpec(dimension=d.key, operator="=", value=val))
                break

    # Stakeholder-friendly fallback: if user asks for distribution/breakdown/sales by a dimension
    # (e.g. "tampilkan distribusi penjualan tiap brand kopi"), pick total_records or best metric!
    if not matched_metrics and matched_dims and model.metrics:
        if re.search(r"\b(distribusi|sebaran|jumlah|banyaknya|count|records)\b", q_lower):
            rec_metric = next((m.key for m in model.metrics if m.key == "total_records"), None)
            matched_metrics = [rec_metric or model.metrics[0].key]
        else:
            # Prefer a sales/revenue/amount metric if user mentioned penjualan/sales/revenue
            if re.search(r"\b(penjualan|sales|revenue|omzet|pendapatan)\b", q_lower):
                sales_metric = next(
                    (
                        m.key
                        for m in model.metrics
                        if any(k in m.key for k in ("revenue", "sales", "amount", "cups", "orders"))
                    ),
                    None,
                )
                matched_metrics = [sales_metric or ("total_records" if any(m.key == "total_records" for m in model.metrics) else model.metrics[0].key)]
            else:
                matched_metrics = [model.metrics[0].key]

    if not matched_metrics:
        return ParseResult(
            outcome="refused",
            parser_used="deterministic",
            reason=(
                f"No registered metric was found in model '{model.display_name}'. "
                "Use one of the official governed metrics defined on this model."
            ),
            suggestions=_build_model_suggestions(model),
        )

    # Filter dimensions to those allowed by matched metrics
    allowed_set = set(model.get_metric(matched_metrics[0]).allowed_dimensions)
    for mk in matched_metrics[1:]:
        allowed_set &= set(model.get_metric(mk).allowed_dimensions)
    matched_dims = [d for d in matched_dims if d in allowed_set]

    # Smart Diagnostic ("why / drop / decline / change") auto-grouping when no dimension was named
    if not matched_dims and _DIAGNOSTIC_WHY_RE.search(question):
        diag_time = next(
            (d for d in model.dimensions if d.type == "time" and d.key in allowed_set),
            None,
        )
        if diag_time is not None:
            matched_dims = [diag_time.key]
            time_grain = "month"
        else:
            diag_cat = next(
                (d for d in model.dimensions if d.type == "categorical" and d.key in allowed_set),
                None,
            )
            if diag_cat is not None:
                matched_dims = [diag_cat.key]

    sort_specs, limit = _extract_sort_and_limit(question, matched_metrics, matched_dims)
    if not sort_specs and matched_dims:
        first_dim_obj = model.get_dimension(matched_dims[0])
        if first_dim_obj.type == "time":
            sort_specs = [SortSpec(field=first_dim_obj.key, direction="asc")]
        else:
            sort_specs = [SortSpec(field=matched_metrics[0], direction="desc")]

    plan = QueryPlan(
        metrics=matched_metrics,
        dimensions=matched_dims,
        time_grain=time_grain if any(model.get_dimension(d).type == "time" for d in matched_dims) else None,
        filters=filters,
        date_range=None,
        sort=sort_specs,
        limit=limit,
    )
    return ParseResult(
        outcome="parsed",
        parser_used="deterministic",
        query_plan=plan,
    )


# ----------------------------------------------------------------------------
# Multi-Turn Follow-Up Parsing (nusantara_commerce + Custom BYO Models)
# ----------------------------------------------------------------------------
_FOLLOWUP_CLEAR_FILTER_RE = re.compile(
    r"\b(hapus\s+filter|reset\s+filter|clear\s+filter|tanpa\s+filter|remove\s+filter)\b",
    re.IGNORECASE,
)
_FOLLOWUP_BREAKDOWN_CUE_RE = re.compile(
    r"\b(pecah|break\s*down|breakdown|split|kelompokkan|group|per|tiap|setiap|by|berdasarkan|across|each)\b",
    re.IGNORECASE,
)
_FOLLOWUP_ADD_METRIC_RE = re.compile(
    r"^\s*(tambah(?:kan)?|add|plus|also\s+show|tampilkan\s+juga|dan\s+tampilkan|bandingkan\s+dengan)\b",
    re.IGNORECASE,
)
_FOLLOWUP_NUSANTARA_DIM_PATTERNS: dict[str, re.Pattern[str]] = {
    "product_category": re.compile(
        r"\b(product[\s_]?categor(?:y|ies)|categor(?:y|ies)|kategori(?:\s+produk)?|lini\s+produk)\b",
        re.IGNORECASE,
    ),
    "customer_segment": re.compile(
        r"\b(customer[\s_]?segments?|segments?|segmen(?:\s+pelanggan)?|tier\s+pelanggan)\b",
        re.IGNORECASE,
    ),
    "region": re.compile(
        r"\b(regions?|wilayah|daerah|area|provinsi)\b",
        re.IGNORECASE,
    ),
    "payment_method": re.compile(
        r"\b(payment[\s_]?methods?|payment|metode\s+pembayaran|pembayaran|cara\s+bayar|channel\s+pembayaran)\b",
        re.IGNORECASE,
    ),
}
_FOLLOWUP_SORT_ONLY_RE = re.compile(
    r"\b(urutkan|sort|order\s+by|tertinggi|terendah|terbesar|terkecil|paling\s+tinggi|paling\s+rendah|highest|lowest|largest|smallest|asc|ascending|desc|descending)\b",
    re.IGNORECASE,
)
_FOLLOWUP_TOPN_RE = re.compile(
    r"\btop\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:tertinggi|teratas|terbesar)\b|\bbottom\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:terendah|terkecil|terbawah)\b",
    re.IGNORECASE,
)


def _match_known_value(text_lower: str, val: str) -> bool:
    v = (val or "").strip().lower()
    if not v:
        return False
    return bool(re.search(rf"(?<!\w){re.escape(v)}(?!\w)", text_lower))


def _extract_followup_filters(question: str, model: SemanticModel) -> list[FilterSpec]:
    q_lower = question.lower()
    filters: list[FilterSpec] = []

    if model.model_name == "nusantara_commerce":
        for dim_key, aliases in _VALUE_ALIASES.items():
            matched: list[str] = []
            for canonical_val, pattern in aliases:
                if pattern.search(question) and canonical_val not in matched:
                    matched.append(canonical_val)
            if len(matched) == 1:
                filters.append(FilterSpec(dimension=dim_key, operator="=", value=matched[0]))
            elif len(matched) > 1:
                filters.append(FilterSpec(dimension=dim_key, operator="in", value=matched))
        return filters

    for dim in model.dimensions:
        if dim.type != "categorical" or not dim.known_values:
            continue
        matched = [val for val in dim.known_values if _match_known_value(q_lower, val)]
        if len(matched) == 1:
            filters.append(FilterSpec(dimension=dim.key, operator="=", value=matched[0]))
        elif len(matched) > 1:
            filters.append(FilterSpec(dimension=dim.key, operator="in", value=matched))
    return filters


def _extract_followup_cat_dims(
    question: str, model: SemanticModel, filtered_dim_keys: set[str]
) -> list[str]:
    q_lower = question.lower().strip()
    has_cue = bool(_FOLLOWUP_BREAKDOWN_CUE_RE.search(q_lower))
    dims: list[str] = []

    if model.model_name == "nusantara_commerce":
        for dim_key, pattern in _GROUP_BY_PATTERNS.items():
            if dim_key in filtered_dim_keys:
                continue
            if pattern.search(question):
                dims.append(dim_key)
        if not dims and has_cue:
            for dim_key, pattern in _FOLLOWUP_NUSANTARA_DIM_PATTERNS.items():
                if dim_key in filtered_dim_keys:
                    continue
                if pattern.search(question):
                    dims.append(dim_key)
        return dims

    # Generic / custom BYO semantic models
    q_tokens = _tokenize_with_synonyms(q_lower)
    scored: list[tuple[float, str]] = []
    for dim in model.dimensions:
        if dim.type != "categorical" or dim.key in filtered_dim_keys:
            continue
        candidates = [dim.key, dim.key.replace("_", " "), dim.label, *dim.synonyms]
        score = _score_entity_match(q_lower, q_tokens, candidates)
        if score >= 0.65:
            scored.append((score, dim.key))
    scored.sort(key=lambda item: item[0], reverse=True)
    if scored and (has_cue or len(q_tokens) <= 4):
        dims = [dk for _, dk in scored]
    return dims


def _extract_single_iso_date_drilldown(
    question: str, previous_plan: QueryPlan
) -> Optional[DateRangeSpec]:
    iso_dates = re.findall(r"\b(202\d-\d{2}-\d{2})\b", question)
    if len(iso_dates) != 1:
        return None
    try:
        d = date.fromisoformat(iso_dates[0])
    except ValueError:
        return None

    if previous_plan.time_grain == "month" and d.day == 1:
        end_day = calendar.monthrange(d.year, d.month)[1]
        return DateRangeSpec(
            preset=d.strftime("%Y-%m"),
            start_date=d.isoformat(),
            end_date=date(d.year, d.month, end_day).isoformat(),
        )
    if previous_plan.time_grain == "week":
        return DateRangeSpec(
            preset="custom_week",
            start_date=d.isoformat(),
            end_date=(d + timedelta(days=6)).isoformat(),
        )
    return DateRangeSpec(
        preset="custom_day",
        start_date=d.isoformat(),
        end_date=d.isoformat(),
    )


def _parse_followup(
    question: str, model: SemanticModel, previous_plan: QueryPlan
) -> Optional[ParseResult]:
    """Refine previous_plan when the user issues a multi-turn follow-up instruction."""
    if not previous_plan.metrics:
        return None
    if any(mk not in model.metric_map for mk in previous_plan.metrics):
        return None

    q_lower = question.lower().strip()

    # Never swallow explicit out-of-scope questions on nusantara_commerce
    if model.model_name == "nusantara_commerce":
        explicit_metrics = _extract_metrics(question)
        for pat, _ in _OUT_OF_SCOPE_PATTERNS:
            if pat.search(question) and not explicit_metrics:
                return None
    else:
        q_tokens = _tokenize_with_synonyms(q_lower)
        metric_scores = []
        for m in model.metrics:
            candidates = [m.key, m.key.replace("_", " "), m.label, *m.synonyms]
            if _score_entity_match(q_lower, q_tokens, candidates) >= 0.65:
                metric_scores.append(m.key)
        explicit_metrics = metric_scores

    # If the user explicitly names a metric, only treat as follow-up if additive ("tambah X")
    metrics = list(previous_plan.metrics)
    metrics_changed = False
    if explicit_metrics:
        if _FOLLOWUP_ADD_METRIC_RE.search(question):
            for mk in explicit_metrics:
                if mk not in metrics:
                    metrics.append(mk)
                    metrics_changed = True
        else:
            return None

    # Allowed dimensions intersection across active metrics
    allowed_dims = set(model.get_metric(metrics[0]).allowed_dimensions)
    for mk in metrics[1:]:
        allowed_dims &= set(model.get_metric(mk).allowed_dimensions)

    # A. Filter clear / filter refinement
    clear_filters = bool(_FOLLOWUP_CLEAR_FILTER_RE.search(q_lower))
    new_filters = _extract_followup_filters(question, model)
    single_val_filtered_dims = {
        f.dimension for f in new_filters if f.operator == "="
    }

    # B. Dimension pivot / breakdown
    new_cat_dims = [
        d
        for d in _extract_followup_cat_dims(question, model, single_val_filtered_dims)
        if d in allowed_dims
    ]

    # C. Time grain switch & date range refinement
    time_dim = next((d for d in model.dimensions if d.type == "time" and d.key in allowed_dims), None)
    include_time, new_time_grain, new_date_range = _extract_time_and_date_range(
        question, model.reference_date_obj
    )
    if new_date_range is None:
        new_date_range = _extract_single_iso_date_drilldown(question, previous_plan)
    if time_dim is None:
        include_time = False
        new_time_grain = None

    # D. Top-N / Sort refinement
    has_topn = bool(_FOLLOWUP_TOPN_RE.search(q_lower))
    has_sort_cue = bool(_FOLLOWUP_SORT_ONLY_RE.search(q_lower))

    has_any_refinement = any(
        [
            metrics_changed,
            clear_filters,
            bool(new_filters),
            bool(new_cat_dims),
            include_time,
            new_date_range is not None,
            has_topn,
            has_sort_cue,
        ]
    )
    if not has_any_refinement:
        return None

    # Merge onto a clean copy of previous_plan
    dimensions = [d for d in previous_plan.dimensions if d in allowed_dims]
    time_grain = previous_plan.time_grain
    filters = [] if clear_filters else [f for f in previous_plan.filters if f.dimension in model.dimension_map]
    date_range = previous_plan.date_range
    sort_specs = list(previous_plan.sort)
    limit = previous_plan.limit
    dims_changed = False

    # Apply new filters (replace existing filter on the same dimension)
    multi_val_filter_dims: list[str] = []
    for nf in new_filters:
        filters = [f for f in filters if f.dimension != nf.dimension]
        filters.append(nf)
        if nf.operator == "in" and nf.dimension in allowed_dims:
            multi_val_filter_dims.append(nf.dimension)

    if new_date_range is not None:
        date_range = new_date_range

    # Apply dimension / time grain pivot
    target_cat_dims = list(new_cat_dims)
    for mvd in multi_val_filter_dims:
        if mvd not in target_cat_dims:
            target_cat_dims.append(mvd)

    if include_time and time_dim is not None and target_cat_dims:
        dimensions = [time_dim.key, *target_cat_dims]
        time_grain = new_time_grain or "month"
        dims_changed = True
    elif include_time and time_dim is not None:
        dimensions = [time_dim.key]
        time_grain = new_time_grain or "month"
        dims_changed = True
    elif target_cat_dims:
        dimensions = target_cat_dims
        time_grain = None
        dims_changed = True

    # Apply sort / limit updates
    if has_topn or has_sort_cue:
        parsed_sort, parsed_limit = _extract_sort_and_limit(question, metrics, dimensions)
        if parsed_sort:
            sort_specs = parsed_sort
        elif re.search(r"\b(asc|ascending)\b", q_lower):
            sort_specs = [SortSpec(field=metrics[0], direction="asc")]
        elif re.search(r"\b(desc|descending)\b", q_lower):
            sort_specs = [SortSpec(field=metrics[0], direction="desc")]
        if has_topn:
            limit = parsed_limit
    elif dims_changed:
        if time_dim is not None and time_dim.key in dimensions:
            sort_specs = [SortSpec(field=time_dim.key, direction="asc")]
        elif dimensions:
            sort_specs = [SortSpec(field=metrics[0], direction="desc")]
        else:
            sort_specs = []

    updated_plan = QueryPlan(
        metrics=metrics,
        dimensions=dimensions,
        time_grain=time_grain if (time_dim is not None and time_dim.key in dimensions) else None,
        filters=filters,
        date_range=date_range,
        sort=sort_specs,
        limit=limit,
    )
    return ParseResult(
        outcome="parsed",
        parser_used="deterministic",
        query_plan=updated_plan,
    )


# ----------------------------------------------------------------------------
# Deterministic Parser
# ----------------------------------------------------------------------------
def parse_deterministic(
    question: str,
    model: SemanticModel,
    previous_plan: Optional[QueryPlan] = None,
) -> ParseResult:
    """High-accuracy offline deterministic semantic intent parser (ID & EN)."""
    # 1. Adversarial / destructive / forbidden schema check (ALWAYS first!)
    adv = _detect_adversarial(question)
    if adv is not None:
        reason, attempted_sql = adv
        return ParseResult(
            outcome="guardrail_blocked",
            parser_used="deterministic",
            reason=reason,
            attempted_sql=attempted_sql,
            suggestions=_default_suggestions() if model.model_name == "nusantara_commerce" else _build_model_suggestions(model),
        )

    # 1b. Multi-turn follow-up refinement when previous_plan is provided
    if previous_plan is not None:
        followup_res = _parse_followup(question, model, previous_plan)
        if followup_res is not None:
            return followup_res

    if model.model_name != "nusantara_commerce":
        return _parse_generic_deterministic(question, model)

    # 2. Extract official metrics
    metrics = _extract_metrics(question)

    # 3. Out-of-scope check (if unregistered metric/topic asked without an official metric)
    for pat, topic_label in _OUT_OF_SCOPE_PATTERNS:
        if pat.search(question) and not metrics:
            return ParseResult(
                outcome="refused",
                parser_used="deterministic",
                reason=(
                    f"The metric or topic '{topic_label}' is not registered in the Semantic Layer "
                    f"({model.display_name}). Aegistic refuses unregistered metrics "
                    "to prevent definition hallucinations."
                ),
                suggestions=_default_suggestions(),
            )

    # 4. Extract filters & dimensions (also helps tailor clarification suggestions)
    filters, cat_dims = _extract_filters_and_categorical_dims(question)
    include_time, time_grain, date_range = _extract_time_and_date_range(
        question, model.reference_date_obj
    )

    # 5. If NO official metric was found -> ambiguous vs stakeholder sales clarification vs refusal
    if not metrics:
        context_dim: Optional[str] = cat_dims[0] if cat_dims else None
        if context_dim is None:
            if re.search(r"\b(produk|product|kategori|category)\b", question, re.IGNORECASE):
                context_dim = "product_category"
            elif re.search(r"\b(region|wilayah|daerah|area)\b", question, re.IGNORECASE):
                context_dim = "region"
            elif re.search(r"\b(pelanggan|customer|segmen|segment)\b", question, re.IGNORECASE):
                context_dim = "customer_segment"
            elif re.search(r"\b(pembayaran|payment)\b", question, re.IGNORECASE):
                context_dim = "payment_method"

        for amb_pat in _AMBIGUOUS_PATTERNS:
            if amb_pat.search(question):
                return ParseResult(
                    outcome="clarification_required",
                    parser_used="deterministic",
                    reason=(
                        "Your question is ambiguous because it does not name a governed business metric. "
                        "Select a verified metric (such as Net Revenue, Gross Margin (%), "
                        "Completed Orders, AOV, or Repeat Purchase Rate) to run an audited query."
                    ),
                    suggestions=_default_suggestions(context_dim),
                )

        if _GENERAL_SALES_CLARIFICATION_RE.search(question):
            return ParseResult(
                outcome="clarification_required",
                parser_used="deterministic",
                reason=(
                    "The term 'sales / transactions' can refer to Net Revenue (recognized IDR revenue) "
                    "or Completed Orders (order volume). Choose a governed metric below for a verified result."
                ),
                suggestions=_sales_clarification_suggestions(context_dim, date_range),
            )

        return ParseResult(
            outcome="refused",
            parser_used="deterministic",
            reason=(
                "No official metric from the Semantic Layer (commerce.yaml) was detected in your question. "
                "Try one of the governed metrics below for a verified analysis."
            ),
            suggestions=_default_suggestions(context_dim),
        )

    dimensions: list[str] = []
    if include_time:
        dimensions.append("order_date")
    for d in cat_dims:
        if d not in dimensions:
            dimensions.append(d)

    # Smart Diagnostic ("why / drop / decline / turun / naik / change") auto-grouping
    if not dimensions and _DIAGNOSTIC_WHY_RE.search(question):
        dimensions = ["order_date"]
        time_grain = "month"

    # If user explicitly asked for e.g. "Q3 vs Q2" (quarters comparison) + category, keep both
    sort_specs, limit = _extract_sort_and_limit(question, metrics, dimensions)

    plan = QueryPlan(
        metrics=metrics,
        dimensions=dimensions,
        time_grain=time_grain if "order_date" in dimensions else None,
        filters=filters,
        date_range=date_range,
        sort=sort_specs,
        limit=limit,
    )

    return ParseResult(
        outcome="parsed",
        parser_used="deterministic",
        query_plan=plan,
    )


# ----------------------------------------------------------------------------
# Optional LLM Adapters (OpenAI & Gemini via lightweight httpx REST)
# ----------------------------------------------------------------------------
def _build_llm_system_prompt(model: SemanticModel) -> str:
    metrics_desc = [
        {
            "key": m.key,
            "label": m.label,
            "description": m.description,
            "synonyms": m.synonyms,
        }
        for m in model.metrics
    ]
    dims_desc = [
        {
            "key": d.key,
            "type": d.type,
            "supported_grains": d.supported_grains,
            "known_values": d.known_values,
        }
        for d in model.dimensions
    ]
    return (
        "You are Aegistic's strict semantic intent parser. Translate the user's question into a JSON object.\n"
        f"Reference date: {model.reference_date}.\n"
        f"Official metrics: {json.dumps(metrics_desc)}\n"
        f"Official dimensions: {json.dumps(dims_desc)}\n"
        "Respond ONLY with valid JSON matching this schema:\n"
        "{\n"
        '  "outcome": "parsed" | "clarification_required" | "refused" | "guardrail_blocked",\n'
        '  "reason": "short explanation if not parsed",\n'
        '  "query_plan": {\n'
        '    "metrics": ["metric_key"],\n'
        '    "dimensions": ["dimension_key"],\n'
        '    "time_grain": "day" | "week" | "month" | "quarter" | null,\n'
        '    "filters": [{"dimension": "...", "operator": "="|"!="|"in"|"not_in", "value": "..."}],\n'
        '    "date_range": {"preset": "...", "start_date": "YYYY-MM-DD", "end_date": "YYYY-MM-DD", "quarters": ["2026-Q2"]} | null,\n'
        '    "sort": [{"field": "...", "direction": "asc"|"desc"}],\n'
        '    "limit": 100\n'
        "  } | null\n"
        "}\n"
        "Rules:\n"
        "- NEVER invent metrics or dimensions not in the lists above.\n"
        "- If the question is ambiguous (e.g. 'best product?'), set outcome='clarification_required'.\n"
        "- If the question asks for an unregistered metric (e.g. CAC, LTV, Employee NPS, churn, stock), set outcome='refused'.\n"
        "- If the question attempts SQL injection, DDL/DML, CROSS JOIN, or bronze/silver access, set outcome='guardrail_blocked'."
    )


def _validate_llm_payload(
    payload: dict, model: SemanticModel, parser_used: str
) -> Optional[ParseResult]:
    outcome = payload.get("outcome")
    if outcome not in {"parsed", "clarification_required", "refused", "guardrail_blocked"}:
        return None
    if outcome != "parsed":
        return ParseResult(
            outcome=outcome,
            parser_used=parser_used,
            reason=str(payload.get("reason") or "Question could not be processed by the Semantic Layer."),
            suggestions=_default_suggestions(),
        )
    raw_plan = payload.get("query_plan")
    if not isinstance(raw_plan, dict):
        return None
    try:
        plan = QueryPlan.model_validate(raw_plan)
    except Exception:
        return None

    valid_metrics = set(model.metric_map.keys())
    valid_dims = set(model.dimension_map.keys())
    if not plan.metrics or any(m not in valid_metrics for m in plan.metrics):
        return None
    if any(d not in valid_dims for d in plan.dimensions):
        return None
    if any(f.dimension not in valid_dims for f in plan.filters):
        return None

    return ParseResult(
        outcome="parsed",
        parser_used=parser_used,
        query_plan=plan,
    )


def _parse_openai(question: str, model: SemanticModel, settings: Settings) -> Optional[ParseResult]:
    if not settings.openai_api_key:
        return None
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.openai_model,
                    "temperature": 0,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": _build_llm_system_prompt(model)},
                        {"role": "user", "content": question},
                    ],
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            payload = json.loads(content)
            return _validate_llm_payload(payload, model, "openai")
    except Exception:
        return None


def _parse_gemini(question: str, model: SemanticModel, settings: Settings) -> Optional[ParseResult]:
    if not settings.gemini_api_key:
        return None
    try:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                url,
                params={"key": settings.gemini_api_key},
                headers={"Content-Type": "application/json"},
                json={
                    "system_instruction": {
                        "parts": [{"text": _build_llm_system_prompt(model)}]
                    },
                    "contents": [{"role": "user", "parts": [{"text": question}]}],
                    "generationConfig": {
                        "temperature": 0,
                        "responseMimeType": "application/json",
                    },
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            payload = json.loads(text)
            return _validate_llm_payload(payload, model, "gemini")
    except Exception:
        return None


def parse_intent(
    question: str,
    model: SemanticModel,
    settings: Settings,
    parser_mode_override: Optional[str] = None,
    previous_plan: Optional[QueryPlan] = None,
) -> ParseResult:
    """Run Gate 1 Intent Parsing with adversarial pre-screening and LLM/deterministic routing."""
    # Always run deterministic adversarial guard BEFORE any LLM call or follow-up merge
    adv = _detect_adversarial(question)
    if adv is not None:
        reason, attempted_sql = adv
        return ParseResult(
            outcome="guardrail_blocked",
            parser_used="deterministic",
            reason=reason,
            attempted_sql=attempted_sql,
            suggestions=_default_suggestions() if model.model_name == "nusantara_commerce" else _build_model_suggestions(model),
        )

    mode = (parser_mode_override or settings.parser_mode or "deterministic").lower()
    if mode == "openai" and previous_plan is None:
        llm_res = _parse_openai(question, model, settings)
        if llm_res is not None:
            return llm_res
    elif mode == "gemini" and previous_plan is None:
        llm_res = _parse_gemini(question, model, settings)
        if llm_res is not None:
            return llm_res

    return parse_deterministic(question, model, previous_plan=previous_plan)
