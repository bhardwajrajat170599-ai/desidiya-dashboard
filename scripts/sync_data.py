#!/usr/bin/env python3
"""
DesiDiya E-Commerce & Quick-Commerce ETL & Pre-Aggregated Metrics Engine (Part 1)

Ingests 5 platform trackers (~125 MB combined) using memory-safe streaming parsers
and outputs compact, pre-aggregated JSON files into public/data/.

Usage:
    python scripts/sync_data.py --source local
    python scripts/sync_data.py --source drive
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import tempfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

try:
    import openpyxl
except ImportError:
    openpyxl = None  # type: ignore

try:
    from python_calamine import CalamineWorkbook  # type: ignore
except ImportError:
    CalamineWorkbook = None  # type: ignore

IST = timezone(timedelta(hours=5, minutes=30))

# Standardized column alias candidates (lowercased, stripped, non-alnum collapsed to space)
DATE_ALIASES = [
    "order date", "ordered date", "date", "sale date", "sales date", "day",
    "invoice date", "order_date", "report date", "txn date", "transaction date",
]
CITY_ALIASES = [
    "source city name", "city name", "city", "city_name", "location",
    "hub city", "darkstore city", "region", "area",
]
CATEGORY_ALIASES = [
    "category", "sku category", "l2 category", "l1 category", "top slug",
    "mid slug", "sub category", "subcategory", "product category",
    "vertical", "department", "cat",
]
SKU_ALIASES = [
    "dd sku", "master sku", "internal sku", "sku name", "sku", "sku_name",
    "sku code", "sku id", "item id", "item code", "merchant sku", "seller sku",
]
FALLBACK_SKU_ALIASES = [
    "fsn", "source sku id", "product id", "item id", "asin", "style id",
]
ITEM_NAME_ALIASES = [
    "item name", "product name", "sku description", "item_name",
    "product title", "title", "description", "product", "item",
]
BRAND_ALIASES = [
    "brand", "brand slug", "brand name",
]
QTY_ALIASES_FLIPKART = [
    "unit sold", "units sold", "qty sold", "quantity", "qty", "units", "unit",
    "net units", "gross units", "orders",
]
QTY_ALIASES_QCOM = [
    "qty sold", "qty_sold", "units sold", "total quantity", "quantity", "qty",
    "unit sold", "units", "unit", "sold qty", "net qty", "sales qty",
]
GMV_ALIASES_FLIPKART = [
    "gmv", "gross merchandise value", "gross sales", "sales value",
    "revenue", "net sales", "order value", "total value", "mrp",
]
GMV_ALIASES_QCOM = [
    "mrp", "total mrp", "gmv", "total sales", "gross merchandise value",
    "mrp value", "gross sales", "sales value", "revenue", "mrp sales", "net sales",
]

# Explicit per-platform header priority overrides (matches verified tracker schemas)
PLATFORM_COLUMN_OVERRIDES: Dict[str, Dict[str, List[str]]] = {
    "blinkit": {
        "order_date": ["order date"],
        "city_name": ["city name"],
        "category": ["category"],
        "sku_name": ["sku name"],
        "fallback_sku": ["item id"],
        "item_name": ["item name"],
        "brand": ["brand"],
        "qty_sold": ["qty sold"],
        "gmv": ["mrp"],
    },
    "zepto": {
        "order_date": ["sales date"],
        "city_name": ["city"],
        "category": ["sku category"],
        "sku_name": ["item name"],      # Zepto stores master DD SKU in 'Item Name'
        "fallback_sku": ["sku id"],
        "item_name": ["sku name"],      # Zepto stores product title in 'SKU Name'
        "brand": ["brand name", "brand"],
        "qty_sold": ["quantity"],
        "gmv": ["gmv"],
    },
    "swiggy": {
        "order_date": ["ordered date"],
        "city_name": ["city"],
        "category": ["l2 category", "l1 category", "l3 category"],
        "sku_name": ["sku name"],
        "fallback_sku": ["item code"],
        "item_name": ["product name"],
        "brand": ["brand"],
        "qty_sold": ["units sold"],
        "gmv": ["gmv", "base mrp"],
    },
    "bigbasket": {
        "order_date": ["order date"],   # Matches 'Order DAte'
        "city_name": ["source city name"],
        "category": ["top slug", "mid slug", "leaf slug"],
        "sku_name": ["item id"],        # BigBasket stores master DD SKU in 'Item ID'
        "fallback_sku": ["source sku id"],
        "item_name": ["sku description"],
        "brand": ["brand slug", "brand"],
        "qty_sold": ["total quantity"],
        "gmv": ["total mrp", "total sales"],
    },
    "flipkart": {
        "order_date": ["order date"],
        "city_name": [],
        "category": ["category"],
        "sku_name": ["dd sku"],
        "fallback_sku": ["fsn"],
        "item_name": ["product name", "item name"],
        "brand": ["brand"],
        "qty_sold": ["unit sold"],
        "gmv": ["gmv"],
    },
}

EXCEL_ERRORS = {"#n/a", "#ref!", "#value!", "#div/0!", "#name?", "#null!", "n/a", "na", "null", "none", "-"}


def normalize_header(val: Any) -> str:
    if val is None:
        return ""
    s = str(val).strip().lower()
    s = re.sub(r"[_\-/]+", " ", s)
    s = re.sub(r"\s+", " ", s)
    return s


def is_blank_or_error(val: Any) -> bool:
    if val is None:
        return True
    if isinstance(val, str):
        s = val.strip().lower()
        return s == "" or s in EXCEL_ERRORS
    return False


def parse_number(val: Any) -> float:
    if is_blank_or_error(val):
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip()
    s = s.replace(",", "").replace("₹", "").replace("INR", "").replace("Rs.", "").replace("Rs", "").strip()
    if s in ("", "-", "."):
        return 0.0
    try:
        return float(s)
    except ValueError:
        # Handle parentheses negative numbers e.g. (123.45)
        if s.startswith("(") and s.endswith(")"):
            try:
                return -float(s[1:-1].strip())
            except ValueError:
                return 0.0
        return 0.0


def parse_date(val: Any, epoch: date = date(1899, 12, 30)) -> Optional[date]:
    if is_blank_or_error(val):
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    if isinstance(val, (int, float)):
        # Excel serial date sanity check (1990-01-01 to 2100-01-01 approx)
        if 32874 <= val <= 73050:
            try:
                return epoch + timedelta(days=int(val))
            except (OverflowError, ValueError):
                return None
        return None

    s = str(val).strip()
    # Try common string formats first (fast path)
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        try:
            return date.fromisoformat(s[:10])
        except ValueError:
            pass

    for fmt in (
        "%Y-%m-%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%d-%b-%Y",
        "%d-%b-%y",
        "%d %b %Y",
        "%d %B %Y",
        "%m/%d/%Y",
        "%d.%m.%Y",
    ):
        try:
            return datetime.strptime(s[:20], fmt).date()
        except ValueError:
            continue

    # Fallback to dateutil if available
    try:
        from dateutil import parser as date_parser  # type: ignore
        return date_parser.parse(s, dayfirst=True).date()
    except Exception:
        return None


def extract_brand(item_name: str, sku_name: str, raw_brand: str = "") -> str:
    combined = f"{raw_brand} {item_name} {sku_name}".lower()
    if "desidiya" in combined or "desi diya" in combined:
        return "DesiDiya"
    if "hashwow" in combined or "hash wow" in combined:
        return "HashWOW"
    return "Other"


def find_col_index(headers_norm: List[str], aliases: List[str]) -> Optional[int]:
    # Exact match in priority order of aliases
    for alias in aliases:
        if alias in headers_norm:
            return headers_norm.index(alias)
    # Substring match fallback
    for alias in aliases:
        for idx, h in enumerate(headers_norm):
            if alias in h and len(alias) >= 3:
                return idx
    return None


def map_columns(raw_headers: List[Any], platform: str) -> Tuple[Dict[str, Optional[int]], List[str]]:
    headers_norm = [normalize_header(h) for h in raw_headers]
    pkey = platform.strip().lower()
    is_flipkart = pkey == "flipkart"
    overrides = PLATFORM_COLUMN_OVERRIDES.get(pkey, {})

    def pick(field: str, fallback: List[str]) -> Optional[int]:
        ov = overrides.get(field)
        if ov is not None:
            if len(ov) == 0:
                return None
            idx = find_col_index(headers_norm, ov)
            if idx is not None:
                return idx
        return find_col_index(headers_norm, fallback)

    mapping: Dict[str, Optional[int]] = {
        "order_date": pick("order_date", DATE_ALIASES),
        "city_name": None if is_flipkart else pick("city_name", CITY_ALIASES),
        "category": pick("category", CATEGORY_ALIASES),
        "sku_name": pick("sku_name", SKU_ALIASES),
        "fallback_sku": pick("fallback_sku", FALLBACK_SKU_ALIASES),
        "item_name": pick("item_name", ITEM_NAME_ALIASES),
        "brand": pick("brand", BRAND_ALIASES),
        "qty_sold": pick("qty_sold", QTY_ALIASES_FLIPKART if is_flipkart else QTY_ALIASES_QCOM),
        "gmv": pick("gmv", GMV_ALIASES_FLIPKART if is_flipkart else GMV_ALIASES_QCOM),
    }

    mapped_indices = {v for v in mapping.values() if v is not None}
    unmapped = [
        str(h).strip()
        for i, h in enumerate(raw_headers)
        if i not in mapped_indices and not is_blank_or_error(h)
    ]
    return mapping, unmapped


def detect_sales_sheet(wb: Any, preferred_tabs: List[str]) -> str:
    sheet_names = wb.sheetnames
    if not sheet_names:
        raise ValueError("Workbook has no sheets.")

    # 1. Exact case-insensitive match with preferred_tabs
    lower_map = {name.strip().lower(): name for name in sheet_names}
    for pref in preferred_tabs:
        if pref.strip().lower() in lower_map:
            return lower_map[pref.strip().lower()]

    # 2. Substring match for sales tab
    for name in sheet_names:
        nl = name.strip().lower()
        if "sales data" in nl or "sale data" in nl:
            return name
    for name in sheet_names:
        nl = name.strip().lower()
        if "sale" in nl or "order" in nl or "raw" in nl:
            return name

    # 3. Fallback to first sheet
    return sheet_names[0]


def detect_url_kind(url: str) -> Tuple[str, str]:
    """Return ('gsheet', id) or ('gdrive_file', id)."""
    m_sheet = re.search(r"docs\.google\.com/spreadsheets/d/([a-zA-Z0-9_-]+)", url)
    if m_sheet:
        return "gsheet", m_sheet.group(1)
    m_file = re.search(r"drive\.google\.com/file/d/([a-zA-Z0-9_-]+)", url)
    if m_file:
        return "gdrive_file", m_file.group(1)
    m_id = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", url)
    if m_id:
        return "gdrive_file", m_id.group(1)
    raise ValueError(f"Unable to detect Google Sheets/Drive ID from URL: {url}")


def build_google_credentials():
    from google.oauth2.service_account import Credentials  # type: ignore

    scopes = [
        "https://www.googleapis.com/auth/drive.readonly",
        "https://www.googleapis.com/auth/spreadsheets.readonly",
    ]
    creds_json = os.environ.get("GOOGLE_CREDENTIALS_JSON")
    if creds_json:
        info = json.loads(creds_json)
        return Credentials.from_service_account_info(info, scopes=scopes)

    local_creds = Path("credentials.json")
    if local_creds.exists():
        return Credentials.from_service_account_file(str(local_creds), scopes=scopes)

    raise RuntimeError(
        "GOOGLE_CREDENTIALS_JSON environment variable (or a local credentials.json file) is required for --source drive mode."
    )


def iter_rows_from_xlsx(
    xlsx_path: Path, platform: str, preferred_tabs: List[str]
) -> Tuple[Iterable[Tuple[Any, ...]], List[str], List[str], str, date, Any]:
    if CalamineWorkbook is not None:
        wb = CalamineWorkbook.from_path(str(xlsx_path))
        class _CalWB:
            sheetnames = wb.sheet_names
        sheet_name = detect_sales_sheet(_CalWB(), preferred_tabs)
        rows = wb.get_sheet_by_name(sheet_name).to_python()
        row_iter = iter(rows)
        epoch = date(1899, 12, 30)
        raw_headers: List[Any] = []
        best_headers: List[Any] = []
        best_score = -1
        for _ in range(10):
            try:
                row = next(row_iter)
            except StopIteration:
                break
            if not row or all(is_blank_or_error(c) for c in row):
                continue
            candidate = list(row)
            mapping, _ = map_columns(candidate, platform)
            score = sum(1 for v in mapping.values() if v is not None)
            if score > best_score:
                best_score = score
                best_headers = candidate
            if mapping["order_date"] is not None and (mapping["qty_sold"] is not None or mapping["gmv"] is not None):
                raw_headers = candidate
                break
        if not raw_headers:
            raw_headers = best_headers
        return row_iter, raw_headers, [], sheet_name, epoch, None

    if openpyxl is None:
        raise RuntimeError("Neither python-calamine nor openpyxl is installed. Run: pip install -r requirements.txt")

    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    sheet_name = detect_sales_sheet(wb, preferred_tabs)
    ws = wb[sheet_name]
    epoch = date(1904, 1, 1) if getattr(wb, "epoch", None) == datetime(1904, 1, 1) else date(1899, 12, 30)

    row_iter = ws.iter_rows(values_only=True)
    raw_headers: List[Any] = []
    # Scan first 10 rows to find the real header row
    best_headers: List[Any] = []
    best_score = -1
    for _ in range(10):
        try:
            row = next(row_iter)
        except StopIteration:
            break
        if not row or all(is_blank_or_error(c) for c in row):
            continue
        candidate = list(row)
        mapping, _ = map_columns(candidate, platform)
        score = sum(1 for v in mapping.values() if v is not None)
        if score > best_score:
            best_score = score
            best_headers = candidate
        if mapping["order_date"] is not None and (mapping["qty_sold"] is not None or mapping["gmv"] is not None):
            raw_headers = candidate
            break

    if not raw_headers:
        raw_headers = best_headers

    return row_iter, raw_headers, [], sheet_name, epoch, wb


def iter_rows_from_gsheet_csv(creds: Any, file_id: str, platform: str, preferred_tabs: List[str]):
    """Export native Google Sheet tab as CSV via Drive API (or gspread) to avoid timeouts."""
    import gspread  # type: ignore
    from googleapiclient.discovery import build  # type: ignore
    from googleapiclient.http import MediaIoBaseDownload  # type: ignore

    gc = gspread.authorize(creds)
    spreadsheet = gc.open_by_key(file_id)
    titles = [ws.title for ws in spreadsheet.worksheets()]

    class _DummyWB:
        sheetnames = titles

    sheet_name = detect_sales_sheet(_DummyWB(), preferred_tabs)
    ws = spreadsheet.worksheet(sheet_name)

    # Try fast CSV export via Drive API for the selected sheet gid
    drive_service = build("drive", "v3", credentials=creds)
    try:
        request = drive_service.files().export_media(fileId=file_id, mimeType="text/csv")
        buf = io.BytesIO()
        downloader = MediaIoBaseDownload(buf, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()
        buf.seek(0)
        text_stream = io.TextIOWrapper(buf, encoding="utf-8-sig", errors="replace")
        reader = csv.reader(text_stream)
        raw_headers = next(reader, [])
        return reader, raw_headers, sheet_name, date(1899, 12, 30)
    except Exception:
        # Fallback to gspread get_all_values
        values = ws.get_all_values()
        if not values:
            return iter([]), [], sheet_name, date(1899, 12, 30)
        return iter(values[1:]), values[0], sheet_name, date(1899, 12, 30)


def download_gdrive_file(creds: Any, file_id: str, suffix: str = ".xlsx") -> Path:
    from googleapiclient.discovery import build  # type: ignore
    from googleapiclient.http import MediaIoBaseDownload  # type: ignore

    drive_service = build("drive", "v3", credentials=creds)
    request = drive_service.files().get_media(fileId=file_id)
    fd, tmp_path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as fh:
            downloader = MediaIoBaseDownload(fh, request, chunksize=8 * 1024 * 1024)
            done = False
            while not done:
                _, done = downloader.next_chunk()
        return Path(tmp_path)
    except Exception:
        try:
            os.remove(tmp_path)
        except OSError:
            pass
        raise


def pct_change(current: float, previous: float) -> Optional[float]:
    if previous == 0:
        return None
    return round(((current - previous) / previous) * 100.0, 2)


def run_pipeline(args: argparse.Namespace) -> None:
    config_path = Path(args.config)
    data_dir = Path(args.data_dir)
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    with config_path.open("r", encoding="utf-8") as fh:
        config = json.load(fh)

    sources = config.get("sources", [])
    if not sources:
        raise ValueError(f"No sources found in {config_path}")

    creds = build_google_credentials() if args.source == "drive" else None

    # Aggregation stores (kept compact in memory)
    # daily_summary key: (date_str, platform, brand, category)
    daily_agg: Dict[Tuple[str, str, str, str], Dict[str, Any]] = {}
    # city_summary key: (date_str, platform, city_name)
    city_agg: Dict[Tuple[str, str, str], Dict[str, float]] = {}
    # sku_daily key: (sku_name, platform, date_str) -> [qty, gmv]
    sku_daily: Dict[Tuple[str, str, str], List[float]] = defaultdict(lambda: [0.0, 0.0])
    # sku metadata: (sku_name, platform) -> info
    sku_meta: Dict[Tuple[str, str], Dict[str, str]] = {}
    # sku active cities per date: (sku_name, platform) -> set(cities) (filtered later to 30d window)
    sku_city_dates: Dict[Tuple[str, str], Dict[str, set]] = defaultdict(lambda: defaultdict(set))

    # Global sets for metadata.json
    platforms_set = set()
    brands_set = set()
    categories_set = set()
    cities_set = set()
    skus_set = set()
    global_min_date: Optional[date] = None
    global_max_date: Optional[date] = None

    stats: List[Dict[str, Any]] = []

    for src in sources:
        platform = src["platform"]
        channel_type = src.get("channel_type", "Quick-Commerce")
        preferred_tabs = src.get("preferred_tabs", ["Sales Data", "Sale Data", "Sales"])
        local_file = src.get("local_file", f"{platform} Tracker.xlsx")
        url = src.get("url", "")

        tmp_file: Optional[Path] = None
        wb = None
        platform_stat = {
            "platform": platform,
            "sheet": "",
            "rows_parsed": 0,
            "rows_skipped": 0,
            "min_date": None,
            "max_date": None,
            "total_qty": 0.0,
            "total_gmv": 0.0,
            "unmapped_columns": [],
            "status": "OK",
        }

        try:
            if args.source == "local":
                xlsx_path = data_dir / local_file
                if not xlsx_path.exists():
                    platform_stat["status"] = f"MISSING ({xlsx_path})"
                    stats.append(platform_stat)
                    continue
                row_iter, raw_headers, _, sheet_name, epoch, wb = iter_rows_from_xlsx(
                    xlsx_path, platform, preferred_tabs
                )
            else:
                kind, file_id = detect_url_kind(url)
                if kind == "gsheet":
                    row_iter, raw_headers, sheet_name, epoch = iter_rows_from_gsheet_csv(
                        creds, file_id, platform, preferred_tabs
                    )
                else:
                    tmp_file = download_gdrive_file(creds, file_id, suffix=".xlsx")
                    row_iter, raw_headers, _, sheet_name, epoch, wb = iter_rows_from_xlsx(
                        tmp_file, platform, preferred_tabs
                    )

            platform_stat["sheet"] = sheet_name
            mapping, unmapped = map_columns(raw_headers, platform)
            platform_stat["unmapped_columns"] = unmapped

            idx_date = mapping["order_date"]
            idx_city = mapping["city_name"]
            idx_cat = mapping["category"]
            idx_sku = mapping["sku_name"]
            idx_fb_sku = mapping["fallback_sku"]
            idx_item = mapping["item_name"]
            idx_brand = mapping["brand"]
            idx_qty = mapping["qty_sold"]
            idx_gmv = mapping["gmv"]

            if idx_date is None:
                platform_stat["status"] = "ERROR: Could not detect order_date column"
                stats.append(platform_stat)
                continue

            is_flipkart = platform.lower() == "flipkart"
            p_min: Optional[date] = None
            p_max: Optional[date] = None

            for row in row_iter:
                if not row:
                    continue
                n_cols = len(row)

                # Date
                d = parse_date(row[idx_date] if idx_date < n_cols else None, epoch=epoch)
                if d is None:
                    platform_stat["rows_skipped"] += 1
                    continue

                # Qty & GMV
                qty = parse_number(row[idx_qty] if idx_qty is not None and idx_qty < n_cols else 0)
                gmv = parse_number(row[idx_gmv] if idx_gmv is not None and idx_gmv < n_cols else 0)

                # Skip completely empty metric rows
                if qty == 0 and gmv == 0:
                    platform_stat["rows_skipped"] += 1
                    continue

                # SKU & fallback
                raw_sku = row[idx_sku] if idx_sku is not None and idx_sku < n_cols else None
                if is_blank_or_error(raw_sku) and idx_fb_sku is not None and idx_fb_sku < n_cols:
                    raw_sku = row[idx_fb_sku]
                sku_name = "UNKNOWN_SKU" if is_blank_or_error(raw_sku) else str(raw_sku).strip()

                # Item name
                raw_item = row[idx_item] if idx_item is not None and idx_item < n_cols else None
                item_name = sku_name if is_blank_or_error(raw_item) else str(raw_item).strip()

                # Category
                raw_cat = row[idx_cat] if idx_cat is not None and idx_cat < n_cols else None
                category = "Uncategorized" if is_blank_or_error(raw_cat) else str(raw_cat).strip()

                # City
                if is_flipkart or idx_city is None or idx_city >= n_cols:
                    city_name = "Pan-India / N/A"
                else:
                    raw_city = row[idx_city]
                    if is_blank_or_error(raw_city):
                        city_name = "Pan-India / N/A"
                    else:
                        city_name = str(raw_city).strip().title()

                # Brand
                raw_brand_val = row[idx_brand] if idx_brand is not None and idx_brand < n_cols else None
                raw_brand = "" if is_blank_or_error(raw_brand_val) else str(raw_brand_val).strip()
                brand = extract_brand(item_name, sku_name, raw_brand)

                d_str = d.isoformat()
                if p_min is None or d < p_min:
                    p_min = d
                if p_max is None or d > p_max:
                    p_max = d
                if global_min_date is None or d < global_min_date:
                    global_min_date = d
                if global_max_date is None or d > global_max_date:
                    global_max_date = d

                platforms_set.add(platform)
                brands_set.add(brand)
                categories_set.add(category)
                if city_name != "Pan-India / N/A":
                    cities_set.add(city_name)
                skus_set.add(sku_name)

                # Daily summary
                dkey = (d_str, platform, brand, category)
                entry = daily_agg.get(dkey)
                if entry is None:
                    daily_agg[dkey] = {
                        "qty_sold": qty,
                        "gmv": gmv,
                        "cities": {city_name} if city_name != "Pan-India / N/A" else set(),
                        "skus": {sku_name},
                    }
                else:
                    entry["qty_sold"] += qty
                    entry["gmv"] += gmv
                    if city_name != "Pan-India / N/A":
                        entry["cities"].add(city_name)
                    entry["skus"].add(sku_name)

                # City summary (exclude Pan-India / N/A)
                if city_name != "Pan-India / N/A":
                    ckey = (d_str, platform, city_name)
                    centry = city_agg.get(ckey)
                    if centry is None:
                        city_agg[ckey] = {"qty_sold": qty, "gmv": gmv}
                    else:
                        centry["qty_sold"] += qty
                        centry["gmv"] += gmv

                # SKU daily
                skey = (sku_name, platform, d_str)
                sku_daily[skey][0] += qty
                sku_daily[skey][1] += gmv

                # SKU meta
                spkey = (sku_name, platform)
                if spkey not in sku_meta:
                    sku_meta[spkey] = {
                        "item_name": item_name,
                        "brand": brand,
                        "category": category,
                        "channel_type": channel_type,
                    }
                if city_name != "Pan-India / N/A":
                    sku_city_dates[spkey][d_str].add(city_name)

                platform_stat["rows_parsed"] += 1
                platform_stat["total_qty"] += qty
                platform_stat["total_gmv"] += gmv

            platform_stat["min_date"] = p_min.isoformat() if p_min else None
            platform_stat["max_date"] = p_max.isoformat() if p_max else None

        except Exception as exc:
            platform_stat["status"] = f"ERROR: {exc}"
        finally:
            if wb is not None:
                try:
                    wb.close()
                except Exception:
                    pass
            if tmp_file is not None and tmp_file.exists():
                try:
                    tmp_file.unlink()
                except OSError:
                    pass
            stats.append(platform_stat)

    # Build JSON outputs
    min_date_str = global_min_date.isoformat() if global_min_date else None
    max_date_str = global_max_date.isoformat() if global_max_date else None

    metadata = {
        "last_updated": datetime.now(IST).isoformat(),
        "min_date": min_date_str,
        "max_date": max_date_str,
        "platforms": sorted(platforms_set),
        "brands": sorted(brands_set),
        "categories": sorted(categories_set),
        "cities": sorted(cities_set),
        "skus": sorted(skus_set),
    }

    daily_summary = [
        {
            "order_date": d_str,
            "platform": platform,
            "brand": brand,
            "category": category,
            "qty_sold": round(vals["qty_sold"], 2),
            "gmv": round(vals["gmv"], 2),
            "active_cities": len(vals["cities"]),
            "active_skus": len(vals["skus"]),
        }
        for (d_str, platform, brand, category), vals in sorted(daily_agg.items())
    ]

    city_summary = [
        {
            "order_date": d_str,
            "platform": platform,
            "city_name": city_name,
            "qty_sold": round(vals["qty_sold"], 2),
            "gmv": round(vals["gmv"], 2),
        }
        for (d_str, platform, city_name), vals in sorted(city_agg.items())
    ]

    sku_metrics = compute_sku_metrics(sku_daily, sku_meta, sku_city_dates, global_max_date)

    # Write JSON files compactly
    outputs = {
        "metadata.json": metadata,
        "daily_summary.json": daily_summary,
        "city_summary.json": city_summary,
        "sku_metrics.json": sku_metrics,
    }
    for filename, payload in outputs.items():
        out_path = output_dir / filename
        with out_path.open("w", encoding="utf-8") as fh:
            json.dump(payload, fh, separators=(",", ":"), ensure_ascii=False)

    print_summary(stats, output_dir, metadata)


def compute_sku_metrics(
    sku_daily: Dict[Tuple[str, str, str], List[float]],
    sku_meta: Dict[Tuple[str, str], Dict[str, str]],
    sku_city_dates: Dict[Tuple[str, str], Dict[str, set]],
    max_d: Optional[date],
) -> List[Dict[str, Any]]:
    if max_d is None:
        return []

    start_7d = max_d - timedelta(days=6)
    start_prev_7d = max_d - timedelta(days=13)
    end_prev_7d = max_d - timedelta(days=7)
    start_30d = max_d - timedelta(days=29)

    mtd_start = max_d.replace(day=1)
    prev_month_end = mtd_start - timedelta(days=1)
    lmtd_start = prev_month_end.replace(day=1)
    lmtd_end = prev_month_end.replace(day=min(max_d.day, prev_month_end.day))

    def new_bucket() -> Dict[str, Any]:
        return {
            "qty_7d": 0.0, "qty_prev_7d": 0.0,
            "gmv_7d": 0.0, "gmv_prev_7d": 0.0,
            "qty_mtd": 0.0, "qty_lmtd": 0.0,
            "gmv_mtd": 0.0, "gmv_lmtd": 0.0,
            "qty_30d": 0.0, "gmv_30d": 0.0,
            "total_qty": 0.0, "total_gmv": 0.0,
            "active_days_30d": set(),
            "active_days_all": set(),
            "active_cities_30d": set(),
        }

    by_sku_plat: Dict[Tuple[str, str], Dict[str, Any]] = defaultdict(new_bucket)
    by_sku_all: Dict[str, Dict[str, Any]] = defaultdict(new_bucket)
    sku_all_meta: Dict[str, Dict[str, str]] = {}

    for (sku_name, platform, d_str), (qty, gmv) in sku_daily.items():
        d = date.fromisoformat(d_str)
        sp_b = by_sku_plat[(sku_name, platform)]
        all_b = by_sku_all[sku_name]

        if sku_name not in sku_all_meta and (sku_name, platform) in sku_meta:
            sku_all_meta[sku_name] = sku_meta[(sku_name, platform)]

        for b in (sp_b, all_b):
            b["total_qty"] += qty
            b["total_gmv"] += gmv
            if qty > 0:
                b["active_days_all"].add(d_str)
            if start_7d <= d <= max_d:
                b["qty_7d"] += qty
                b["gmv_7d"] += gmv
            elif start_prev_7d <= d <= end_prev_7d:
                b["qty_prev_7d"] += qty
                b["gmv_prev_7d"] += gmv
            if mtd_start <= d <= max_d:
                b["qty_mtd"] += qty
                b["gmv_mtd"] += gmv
            if lmtd_start <= d <= lmtd_end:
                b["qty_lmtd"] += qty
                b["gmv_lmtd"] += gmv
            if start_30d <= d <= max_d:
                b["qty_30d"] += qty
                b["gmv_30d"] += gmv
                if qty > 0:
                    b["active_days_30d"].add(d_str)

    # Active cities in 30d window
    for (sku_name, platform), date_cities in sku_city_dates.items():
        sp_b = by_sku_plat.get((sku_name, platform))
        all_b = by_sku_all.get(sku_name)
        for d_str, cset in date_cities.items():
            d = date.fromisoformat(d_str)
            if start_30d <= d <= max_d:
                if sp_b is not None:
                    sp_b["active_cities_30d"].update(cset)
                if all_b is not None:
                    all_b["active_cities_30d"].update(cset)

    # Compute cross-platform stockout flag per SKU
    # True if a SKU dropped >50% WoW on one platform while staying within ±20% (or growing) on another
    sku_plat_wow: Dict[str, Dict[str, Optional[float]]] = defaultdict(dict)
    for (sku_name, platform), b in by_sku_plat.items():
        sku_plat_wow[sku_name][platform] = pct_change(b["qty_7d"], b["qty_prev_7d"])

    cross_stockout_skus = set()
    for sku_name, pmap in sku_plat_wow.items():
        if len(pmap) < 2:
            continue
        has_sharp_drop = any(v is not None and v < -50.0 for v in pmap.values())
        has_stable_or_up = any(v is not None and v >= -20.0 for v in pmap.values())
        if has_sharp_drop and has_stable_or_up:
            cross_stockout_skus.add(sku_name)

    def finalize_row(sku_name: str, platform: str, meta: Dict[str, str], b: Dict[str, Any]) -> Dict[str, Any]:
        qty_7d = b["qty_7d"]
        qty_prev_7d = b["qty_prev_7d"]
        gmv_7d = b["gmv_7d"]
        gmv_prev_7d = b["gmv_prev_7d"]
        qty_mtd = b["qty_mtd"]
        qty_lmtd = b["qty_lmtd"]
        gmv_mtd = b["gmv_mtd"]
        gmv_lmtd = b["gmv_lmtd"]
        qty_30d = b["qty_30d"]
        gmv_30d = b["gmv_30d"]

        asp = (gmv_30d / qty_30d) if qty_30d > 0 else ((b["total_gmv"] / b["total_qty"]) if b["total_qty"] > 0 else 0.0)
        drr_7d = qty_7d / 7.0
        drr_30d = qty_30d / 30.0
        momentum_ratio = round(drr_7d / drr_30d, 3) if drr_30d > 0 else None

        active_days_30d = len(b["active_days_30d"])
        active_days_all = len(b["active_days_all"])
        hist_active_drr = (b["total_qty"] / active_days_all) if active_days_all > 0 else 0.0

        est_lost_sales_30d = 0.0
        if drr_30d >= 1.0 and active_days_30d < 30:
            est_lost_sales_30d = (30 - active_days_30d) * hist_active_drr * asp

        return {
            "sku_name": sku_name,
            "platform": platform,
            "item_name": meta.get("item_name", sku_name),
            "brand": meta.get("brand", "Other"),
            "category": meta.get("category", "Uncategorized"),
            "qty_7d": round(qty_7d, 2),
            "qty_prev_7d": round(qty_prev_7d, 2),
            "wow_qty_pct": pct_change(qty_7d, qty_prev_7d),
            "gmv_7d": round(gmv_7d, 2),
            "gmv_prev_7d": round(gmv_prev_7d, 2),
            "wow_gmv_pct": pct_change(gmv_7d, gmv_prev_7d),
            "qty_mtd": round(qty_mtd, 2),
            "qty_lmtd": round(qty_lmtd, 2),
            "mtd_vs_lmtd_pct": pct_change(qty_mtd, qty_lmtd),
            "gmv_mtd": round(gmv_mtd, 2),
            "gmv_lmtd": round(gmv_lmtd, 2),
            "qty_30d": round(qty_30d, 2),
            "gmv_30d": round(gmv_30d, 2),
            "asp": round(asp, 2),
            "drr_7d": round(drr_7d, 2),
            "drr_30d": round(drr_30d, 2),
            "momentum_ratio": momentum_ratio,
            "active_cities_30d": len(b["active_cities_30d"]),
            "active_selling_days_30d": active_days_30d,
            "estimated_lost_sales_30d": round(est_lost_sales_30d, 2),
            "cross_platform_stockout_flag": sku_name in cross_stockout_skus,
        }

    results: List[Dict[str, Any]] = []
    # Per-SKU ("ALL")
    for sku_name in sorted(by_sku_all.keys()):
        results.append(finalize_row(sku_name, "ALL", sku_all_meta.get(sku_name, {}), by_sku_all[sku_name]))
    # Per-(SKU x Platform)
    for (sku_name, platform) in sorted(by_sku_plat.keys()):
        results.append(finalize_row(sku_name, platform, sku_meta.get((sku_name, platform), {}), by_sku_plat[(sku_name, platform)]))

    return results


def print_summary(stats: List[Dict[str, Any]], output_dir: Path, metadata: Dict[str, Any]) -> None:
    print("\n" + "=" * 78)
    print("DesiDiya ETL Verification Summary")
    print("=" * 78)
    for st in stats:
        print(
            f"\n[{st['platform']}] Status: {st['status']}"
            + (f" | Sheet: {st['sheet']}" if st["sheet"] else "")
        )
        print(f"  Rows parsed   : {st['rows_parsed']:,}")
        print(f"  Rows skipped  : {st['rows_skipped']:,}")
        print(f"  Date range    : {st['min_date']} -> {st['max_date']}")
        print(f"  Total Qty     : {st['total_qty']:,.2f}")
        print(f"  Total GMV (₹) : {st['total_gmv']:,.2f}")
        if st["unmapped_columns"]:
            print(f"  Unmapped cols : {', '.join(st['unmapped_columns'])}")

    print("\n" + "-" * 78)
    print(f"Global Date Range : {metadata['min_date']} -> {metadata['max_date']}")
    print(f"Last Updated (IST): {metadata['last_updated']}")
    print(f"Outputs written to: {output_dir.resolve()}")
    for fn in ("metadata.json", "daily_summary.json", "city_summary.json", "sku_metrics.json"):
        p = output_dir / fn
        if p.exists():
            print(f"  - {fn}: {p.stat().st_size:,} bytes")
    print("=" * 78 + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="DesiDiya E-Commerce & Quick-Commerce ETL Pipeline")
    parser.add_argument(
        "--source",
        choices=["local", "drive"],
        default="local",
        help="Input source mode: 'local' reads from data/ folder, 'drive' fetches from Google Drive/Sheets.",
    )
    parser.add_argument("--config", default="config/sources.json", help="Path to sources.json")
    parser.add_argument("--data-dir", default="data", help="Local directory containing .xlsx tracker files")
    parser.add_argument("--output-dir", default="public/data", help="Output directory for pre-aggregated JSON files")
    args = parser.parse_args()

    run_pipeline(args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
