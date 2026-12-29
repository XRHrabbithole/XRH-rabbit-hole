#!/usr/bin/env python3
"""Fetch delayed index and equity quotes for the XRH Media stocks tape."""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

SYMBOLS = [
    ("^GSPC", "S&P 500"),
    ("^IXIC", "Nasdaq"),
    ("^DJI", "Dow"),
    ("AAPL", "AAPL"),
    ("MSFT", "MSFT"),
    ("NVDA", "NVDA"),
    ("TSLA", "TSLA"),
    ("AMZN", "AMZN"),
    ("GOOGL", "GOOGL"),
    ("META", "META"),
]

OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "stocks.json")
NY = ZoneInfo("America/New_York")
CT = ZoneInfo("America/Chicago")


def market_is_open(now: datetime | None = None) -> bool:
    current = now or datetime.now(NY)
    if current.weekday() >= 5:
        return False
    minutes = current.hour * 60 + current.minute
    return (9 * 60 + 30) <= minutes <= (16 * 60)


def fetch_symbol(symbol: str) -> dict:
    encoded = urllib.parse.quote(symbol)
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?interval=1d&range=1d"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 XRHMedia/1.0"})
    with urllib.request.urlopen(req, timeout=20) as response:
        payload = json.load(response)
    meta = payload["chart"]["result"][0]["meta"]
    price = meta.get("regularMarketPrice")
    change = meta.get("regularMarketChangePercent")
    as_of = meta.get("regularMarketTime")
    if price is None:
        raise RuntimeError(f"No price for {symbol}")
    return {
        "symbol": symbol,
        "price": float(price),
        "changePercent": None if change is None else float(change),
        "asOf": int(as_of) if as_of else None,
    }


def main() -> int:
    force = "--force" in sys.argv or os.environ.get("FORCE_STOCKS") == "1"
    if not force and not market_is_open():
        print("US cash market is closed; skipping stocks refresh.")
        return 0

    quotes = []
    errors = []
    for symbol, label in SYMBOLS:
        try:
            row = fetch_symbol(symbol)
            row["label"] = label
            quotes.append(row)
        except (urllib.error.URLError, TimeoutError, KeyError, RuntimeError, json.JSONDecodeError) as exc:
            errors.append(f"{symbol}: {exc}")
        time.sleep(0.35)

    if not quotes:
        print("No quotes fetched:", "; ".join(errors), file=sys.stderr)
        return 1

    as_of_unix = max((q["asOf"] or 0) for q in quotes) or int(time.time())
    as_of_ct = datetime.fromtimestamp(as_of_unix, CT).strftime("%Y-%m-%d %H:%M CT")
    payload = {
        "source": "Yahoo Finance chart API",
        "delayed": True,
        "asOf": as_of_ct,
        "asOfUnix": as_of_unix,
        "updatedAt": datetime.now(CT).strftime("%Y-%m-%d %H:%M CT"),
        "quotes": quotes,
        "errors": errors,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2)
        handle.write("\n")
    print(f"Wrote {len(quotes)} quotes to {OUT_PATH} as of {as_of_ct}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
