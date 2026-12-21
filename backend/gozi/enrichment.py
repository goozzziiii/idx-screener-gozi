"""Owner-supplied private observations. No network or edits to price snapshots."""
import argparse
from contextlib import closing
import csv
from datetime import date, datetime
import json
import math
from pathlib import Path
import sqlite3

from . import personal, quant, versions, store

HEADER = "category,symbol,field,effective,available_at,value,unit,source"
CATEGORIES = {"sector","industry","theme","corporate_action","dividend","economic_calendar",
              "financial","news","benchmark","intermarket","session","holiday"}
NUMERIC = {"dividend","financial","benchmark","intermarket"}


def stamp(value):
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        raise ValueError("include explicit UTC offset")
    return parsed


def location(directory):
    root = personal.outside_git(directory)
    path = root/"supplement.sqlite3"
    if not versions.private(root) or path.is_symlink():
        raise ValueError("private store required")
    return path


def read_csv(path):
    with personal.outside_git(path).open(encoding="utf-8-sig",newline="") as stream:
        reader = csv.reader(stream)
        if next(reader, []) != HEADER.split(","):
            raise ValueError("unexpected CSV header")
        seen = set()
        for row in reader:
            category,symbol,field,effective,available,value,unit,source = row
            if category not in CATEGORIES or any(not x.strip() or len(x)>1024 for x in row):
                raise ValueError("missing field or unknown category")
            stamp(available)
            if category in NUMERIC and not math.isfinite(float(value)):
                raise ValueError("invalid numeric observation")
            if category=="session":
                start,end = stamp(effective),stamp(value)
                if symbol!="IDX" or start>=end or start.date()!=end.date() or any(
                        d.utcoffset().total_seconds()!=25200 for d in (start,end)):
                    raise ValueError("invalid Jakarta interval")
            elif category=="holiday":
                if symbol!="IDX" or date.fromisoformat(effective).isoformat()!=effective:
                    raise ValueError("invalid holiday")
            elif category in {"economic_calendar","news","benchmark","intermarket"}:
                stamp(effective)
            else:
                date.fromisoformat(effective)
            key=tuple(row[:5])
            if key in seen:
                raise ValueError("duplicate key")
            seen.add(key)
            yield row


def ingest(directory, path):
    records=list(read_csv(path))
    if not records:
        raise ValueError("empty input")
    with closing(sqlite3.connect(location(directory))) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS observations(
            category TEXT,symbol TEXT,field TEXT,effective TEXT,available_at TEXT,value TEXT,unit TEXT,source TEXT,
            PRIMARY KEY(category,symbol,field,effective,available_at)) WITHOUT ROWID""")
        for row in records:
            old=db.execute("SELECT * FROM observations WHERE (category,symbol,field,effective,available_at)=(?,?,?,?,?)",
                           row[:5]).fetchone()
            if old and old!=tuple(row):
                raise ValueError("conflicting revision requires a new availability timestamp")
            db.execute("INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?,?,?,?)",row)


def status(directory, calendar=False):
    path=location(directory)
    result=dict(counts={key:0 for key in sorted(CATEGORIES)},sessions=[],holidays=[])
    if not calendar:
        audit=audit_status(path)
        audit["sessionsCount"]=audit.pop("sessions")
        result.update(audit)
    if path.is_file():
        with closing(sqlite3.connect(path.as_uri()+"?mode=ro",uri=True)) as db:
            for key,n in db.execute("SELECT category,count(*) FROM observations GROUP BY category"):
                result["counts"][key]=n
            rows=db.execute("SELECT category,effective,value,available_at FROM observations WHERE category IN ('session','holiday') ORDER BY effective")
            for kind,start,end,available in rows:
                if stamp(available)>datetime.now().astimezone():
                    continue
                if kind=="session":
                    result["sessions"].append([start,end])
                else:
                    result["holidays"].append(start)
    return result


def audit_status(path):
    snapshot=versions.active(path.parent).resolve(strict=True)
    db_path=snapshot/store.NAME
    if db_path.is_symlink():
        raise ValueError("unsafe database")
    with closing(sqlite3.connect(db_path.as_uri()+"?mode=ro",uri=True)) as db:
        last,=db.execute("SELECT max(time) FROM bars WHERE frame='1d' AND symbol='IHSG'").fetchone()
        integrity=db.execute("PRAGMA quick_check").fetchone()[0]=="ok"
    audit=snapshot/"audit.json"
    info=json.loads(audit.read_text()) if audit.is_file() and not audit.is_symlink() else {}
    return dict(quant.coverage(path.parent,last),integrity=integrity,
                excluded=len(info["invalid"]) if "invalid" in info else None)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("root",type=Path)
    parser.add_argument("csv",type=Path)
    args=parser.parse_args()
    ingest(args.root,args.csv)
