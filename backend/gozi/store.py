"""Versioned private SQLite cache. Publish only with the matching JSON snapshot."""
from contextlib import closing
import sqlite3
from dataclasses import asdict

from backend.gozi.daily import normalize

NAME = "market.sqlite3"


def read(snapshot):
    with closing(sqlite3.connect((snapshot / NAME).as_uri() + "?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        source, = db.execute("select source from feed").fetchone()
        bars = {}
        for row in db.execute("select symbol,time,open,high,low,close,volume from bars "
                              "where frame='1d' order by symbol,time"):
            bars.setdefault(row["symbol"], []).append(asdict(normalize(row)))
        return dict(source=source, bars=bars)


def save(stage, current, source, history, stamp, actions=(), verify=True):
    with closing(sqlite3.connect(stage / NAME)) as db:
        if (current / NAME).is_file():
            with closing(sqlite3.connect((current / NAME).as_uri() + "?mode=ro", uri=True)) as old:
                old.backup(db)
        db.executescript("""
            CREATE TABLE IF NOT EXISTS feed(source TEXT PRIMARY KEY,retrieved INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS bars(symbol TEXT,frame TEXT,time TEXT,
                open REAL,high REAL,low REAL,close REAL,volume REAL,
                PRIMARY KEY(symbol,frame,time)) WITHOUT ROWID;
            CREATE TABLE IF NOT EXISTS actions(symbol TEXT,time TEXT,kind TEXT,value REAL,
                PRIMARY KEY(symbol,time,kind)) WITHOUT ROWID;
        """)
        with db:
            db.execute("insert or replace into feed values(?,?)", (source, stamp))
            for symbol, rows in history.items():
                existing = {t for t, in db.execute(
                    "select time from bars where symbol=? and frame='1d'", (symbol,))}
                db.executemany("insert into bars values(?,'1d',?,?,?,?,?,?)",
                               ((symbol, r["time"], r["open"], r["high"], r["low"], r["close"], r["volume"])
                                for r in rows if r["time"] not in existing))
            db.executemany("insert or ignore into actions values(?,?,?,?)", actions)
    if verify and read(stage) != dict(source=source, bars=history):
        raise ValueError("SQLite reconciliation failed")
