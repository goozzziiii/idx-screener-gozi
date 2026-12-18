"""Verify static chart contracts before publication. Do not rewrite the archive."""
import hashlib
import json
from collections import Counter
from pathlib import Path

from backend.gozi.daily import normalize
from backend.gozi.production import FRAMES, chart_rows, load, report


def audit(root):
    counts, problems = Counter(), {}
    screen = load(root / "screener_idx.json")
    for path in sorted((root / "charts").glob("*.json")):
        chart = load(path)
        symbol = path.stem
        if chart.get("ticker") != symbol:
            raise ValueError(f"symbol mismatch {symbol}")
        counts["symbols"] += 1
        for tf in FRAMES:
            series = chart.get(tf)
            if not series and tf != "1d":
                continue
            for row in chart_rows(series):
                counts[tf] += 1
                try:
                    normalize(row)
                except ValueError:
                    key = f"{symbol}/{tf}/{row['time']}"
                    problems[key] = hashlib.sha256(json.dumps(row, sort_keys=True).encode()).hexdigest()
    records = screen["1d"]["all_data"]
    if not records or any(not (root / "charts" / (s+".json")).is_file() for s in records):
        raise ValueError("missing chart")
    dates = Counter(r["last_date"] for r in records.values())
    report("archive audit", **counts, dates=dates, legacy_errors=len(problems))
    return problems


if __name__ == "__main__":
    known = load(Path(__file__).with_name("legacy_errors.json"))
    errors = audit(Path("data"))
    if any(known.get(key) != digest for key, digest in errors.items()):
        raise SystemExit("new OHLCV error, publication blocked")
