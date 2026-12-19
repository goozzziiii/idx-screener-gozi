"""Verify a restored full store offline. Never upload the store or its output."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import sys

root=Path(sys.argv[1]).resolve()
report=json.loads((root/"audit.json").read_bytes())
assert not report["mismatches"]
assert set(report["invalid"])==json.loads(Path("backend/gozi/legacy_errors.json").read_bytes()).keys()
with closing(sqlite3.connect((root/"market.sqlite3").as_uri()+"?mode=ro",uri=True)) as db:
    assert db.execute("pragma integrity_check").fetchone()[0]=="ok"
    for tf,n,total,start,end in report["frames"]:
        assert total+sum(f"/{tf}/" in k for k in report["invalid"])==report["original"][tf]
    for file in (root/"data/charts").glob("*.json"):
        chart=json.loads(file.read_bytes())
        for tf in ("1d","1w","1m"):
            series=chart.get(tf) or {}
            rows=list(db.execute("select time,open,high,low,close,volume from bars where symbol=? and frame=? order by time",(file.stem,tf)))
            assert len(rows)==len(series.get("candles",[]))==len(series.get("volume",[]))
            for row,c,v in zip(rows,series.get("candles",[]),series.get("volume",[])):
                assert v["time"]==c["time"] and row==(c["time"],c["open"],c["high"],c["low"],c["close"],v["value"]), (file.stem,tf,row[0])
print("SQLite / chart parity passed")
