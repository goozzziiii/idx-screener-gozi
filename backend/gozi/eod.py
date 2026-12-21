"""Append verified sessions to a restored archive without truncating longer timeframes."""
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil
import sqlite3

from backend.gozi import archive, daily, production as prod, store, versions


def plan(db, symbol, sessions, review):
    dates = [d for d, in db.execute(
        "select time from bars where symbol=? and frame='1d' order by time", (symbol,))]
    if not dates:
        raise ValueError("unknown ticker")
    needed = {d for d in sessions if dates[0] <= d and d not in dates}
    if not needed:
        return None
    return min(min(needed),dates[-min(review,len(dates))]), needed


def validate(db, symbol, rows, needed, target):
    additions = {}
    seen = set()
    overlap = False
    for row in rows:
        bar = daily.normalize(row)
        if bar.time in seen or bar.time>target:
            raise ValueError("duplicate or premature observation")
        seen.add(bar.time)
        old = db.execute("select open,high,low,close,volume from bars "
                         "where symbol=? and frame='1d' and time=?",(symbol,bar.time)).fetchone()
        values = (bar.open,bar.high,bar.low,bar.close,bar.volume)
        if old:
            if old != values:
                raise ValueError("provider revision requires review")
            overlap = True
        elif bar.time in needed:
            additions[bar.time] = values
        else:
            raise ValueError("unverified session")
    if not overlap or additions.keys()!=needed:
        raise ValueError("incomplete or disjoint provider response")
    return additions


def rollup(db,symbol,days):
    df=archive.frame(db,symbol,"1d")
    for tf,freq in (("1w","W-FRI"),("1m","ME")):
        for end,part in df.resample(freq):
            if part.empty or not any(d.date().isoformat() in days for d in part.index):
                continue
            start=end.date()-timedelta(days=4) if tf=="1w" else end.date().replace(day=1)
            if start<df.index[0].date():
                raise ValueError("cannot reconstruct partial first period")
            db.execute("insert or replace into bars values(?,?,?,?,?,?,?,?)",
                       (symbol,tf,end.date().isoformat(),float(part.Open.iloc[0]),float(part.High.max()),
                        float(part.Low.min()),float(part.Close.iloc[-1]),float(part.Volume.sum())))


def update(root, cfg, days, now, fetch, pause):
    if cfg.get("archive_basis_confirmed") is not True:
        return "Archive basis needs review"
    target=max(days)
    current=versions.active(root).resolve()
    screen=prod.load(current/"data/screener_idx.json")
    meta=screen["metadata"]
    if target<meta["as_of"]:
        return "Calendar behind snapshot"
    symbols=set(cfg.get("symbols") or screen["1d"]["all_data"]) | {"IHSG"}
    if not symbols <= screen["1d"]["all_data"].keys():
        raise ValueError("unknown archive symbol")
    review=max(1,min(20,int(cfg.get("review_sessions",5))))
    requests=0
    updates={}
    errors={}
    actions=[]
    with closing(sqlite3.connect((current/store.NAME).as_uri()+"?mode=ro",uri=True)) as db:
        for symbol in ["IHSG",*sorted(symbols-{"IHSG"})]:
            pending=plan(db,symbol,days,review)
            if not pending:
                continue
            start,needed=pending
            if requests:
                pause()
            requests+=1
            try:
                rows,events=fetch(symbol,start,target)
                additions=validate(db,symbol,rows,needed,target)
                updates[symbol]=additions
                actions.extend(e for e in events if e[1] in additions)
            except Exception as exc:
                errors[symbol]=str(exc) if isinstance(exc,ValueError) else type(exc).__name__
                if symbol=="IHSG" or "rate" in str(exc).lower() or "429" in str(exc) or len(errors)>=5:
                    break
    prod.write(root/"review.json",dict(target=target,requests=requests,errors=errors))
    if not requests:
        return "Current through "+target
    if not updates or ("IHSG" in errors):
        return "Failed · retained"
    with TemporaryDirectory(dir=root) as tmp:
        stage=Path(tmp)
        data=stage/"data"
        shutil.copytree(current/"data",data)
        shutil.copyfile(current/store.NAME,stage/store.NAME)
        shutil.copyfile(current/"audit.json",stage/"audit.json")
        with closing(sqlite3.connect(stage/store.NAME)) as db,db:
            for symbol,rows in updates.items():
                db.executemany("insert into bars values(?,'1d',?,?,?,?,?,?)",
                               ((symbol,d,*v) for d,v in rows.items()))
                rollup(db,symbol,rows)
            db.executemany("insert or ignore into actions values(?,?,?,?)",actions)
            db.execute("update feed set retrieved=?",(int(now.timestamp()),))
            archive.rebuild(db,screen,data,updates)
            if db.execute("pragma integrity_check").fetchone()[0]!="ok":
                raise ValueError("failed integrity check")
        archive.finalize(data,screen,archive.SOURCE,now.astimezone(daily.WIB).isoformat())
        versions.publish(stage)
    return ("Partial" if errors else "Updated")+" · "+str(len(updates))+" symbols"
