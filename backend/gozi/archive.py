"""Local historical bootstrap and per-symbol rendering from validated SQLite rows."""
import argparse
from collections import Counter
from contextlib import closing
from datetime import datetime
from pathlib import Path
import shutil
import sqlite3
from tempfile import TemporaryDirectory

import pandas as pd

from backend.gozi import coverage, daily, personal, production as prod, store, versions

SIDECARS = ("market_macro", "economic_calendar", "economic_observations",
            "market_news", "fundamentals_cache", "corporate_actions")
SOURCE = "idx_archive"


def valid_rows(series, key, issues):
    rows = []
    for row in prod.chart_rows(series):
        try:
            bar = daily.normalize(row)
        except (ValueError, TypeError):
            issues.append(key + "/" + row["time"])
            continue
        rows.append((bar.time, bar.open, bar.high, bar.low, bar.close, bar.volume))
    return rows


def frame(db, symbol, tf):
    data = db.execute("select time,open,high,low,close,volume from bars "
                      "where symbol=? and frame=? order by time", (symbol,tf)).fetchall()
    df = pd.DataFrame(data, columns=["time", *prod.COLS]).set_index("time")
    df.index = pd.to_datetime(df.index)
    return df


def rebuild(db, screen, data, symbols):
    import screener
    import harmonic_vwap
    bench = frame(db, "IHSG", "1d")
    returns = bench.Close.pct_change().dropna()
    for symbol in sorted(symbols):
        chart = {"ticker":symbol}
        df = frame(db, symbol, "1d")
        last = df.index[-1]
        metrics = screener.compute_institutional_metrics(df, returns.loc[:last], {})
        if symbol == "IHSG":
            metrics["beta"] = 1.
        for tf in prod.FRAMES:
            prices = df if tf=="1d" else frame(db,symbol,tf)
            records = screen[tf]["all_data"]
            if len(prices)<2:
                chart[tf] = None
                records.pop(symbol,None)
                continue
            chart[tf], row = screener.process_timeframe(
                prices,symbol,tf,last,min_bars=2,inst_metrics=metrics,
                ihsg_chg=round(100*returns.get(last,0),2))
            chart[tf]["inst_vwap"] = harmonic_vwap.compute_institutional_vwap(prices)
            chart[tf]["auto_harmonics"] = harmonic_vwap.detect_harmonic_patterns(prices)
            records[symbol] = {**records.get(symbol,{}),**row}
        prod.write(data/"charts"/(symbol+".json"), chart)


def finalize(data, screen, source, refreshed=None):
    import screener
    records = screen["1d"]["all_data"]
    bench = records["IHSG"]
    day = bench["last_date"]
    fresh = [r for k,r in records.items() if k!="IHSG" and r["last_date"]==day]
    screen["metadata"] = dict(scope="personal",source=source,as_of=day,
        current=len(fresh),total=len(records)-1,stale=len(records)-1-len(fresh),refreshed=refreshed)
    screen["ihsg_change_pct"] = bench["change_pct"]
    if refreshed:
        screen["last_updated"]=refreshed
    screener.set_breadth(screen,fresh,bench["change_pct"],bench["close"])
    prod.write(data/"screener_idx.json",screen)
    screener.build_multi_tf_screener(screen,data)
    coverage.summarize(data)


def restore(directory, source=Path("data")):
    root = personal.outside_git(directory)
    with versions.locked(root):
        if versions.active(root).exists():
            raise ValueError("store exists, choose an empty directory")
        with TemporaryDirectory(dir=root) as tmp:
            stage=Path(tmp)
            data=stage/"data"
            (data/"charts").mkdir(parents=True)
            for name in SIDECARS:
                shutil.copyfile(source/(name+".json"),data/(name+".json"))
            screen=prod.load(source/"screener_idx.json")
            records=screen["1d"]["all_data"]
            members=set(records)
            files={p.stem:p for p in (source/"charts").glob("*.json")}
            if "IHSG" not in files or members-files.keys():
                raise ValueError("missing charts "+str(members-files.keys()))
            extra=files.keys()-members
            repair=set(extra)
            issues=[]
            counts=Counter()
            short=[]
            dates=[]
            store.save(stage,root/"current",SOURCE,{},0,verify=False)
            with closing(sqlite3.connect(stage/store.NAME)) as db, db:
                for symbol,path in sorted(files.items()):
                    chart=prod.load(path)
                    if chart["ticker"]!=symbol:
                        raise ValueError("ticker mismatch "+symbol)
                    for tf in prod.FRAMES:
                        series=chart.get(tf)
                        if not series:
                            if tf=="1d":
                                raise ValueError("missing daily "+symbol)
                            continue
                        rows=valid_rows(series,symbol+"/"+tf,issues)
                        counts[tf]+=len(series["candles"])
                        if len(rows)!=len(series["candles"]):
                            repair.add(symbol)
                        if tf=="1d":
                            if len(rows)<40:
                                short.append(symbol)
                            if symbol in members and series["candles"][-1]["time"]!=records[symbol]["last_date"]:
                                dates.append(symbol)
                                repair.add(symbol)
                        db.executemany("insert into bars values(?,?,?,?,?,?,?,?)",
                                       ((symbol,tf,*row) for row in rows))
                    if symbol not in repair:
                        shutil.copyfile(path,data/"charts"/path.name)
                rebuild(db,screen,data,repair)
                summary=db.execute("select frame,count(distinct symbol),count(*),min(time),max(time) "
                                   "from bars group by frame").fetchall()
                gaps=db.execute("""with limits as (select symbol,min(time) a,max(time) b from bars
                  where frame='1d' group by symbol)
                  select l.symbol,count(*) from limits l join bars i on i.symbol='IHSG' and i.frame='1d'
                  and i.time between l.a and l.b left join bars s on s.symbol=l.symbol and s.frame='1d'
                  and s.time=i.time where s.time is null group by l.symbol""").fetchall()
                if db.execute("pragma integrity_check").fetchone()[0]!="ok":
                    raise ValueError("SQLite integrity check")
            finalize(data,screen,SOURCE)
            report=dict(original=counts,frames=summary,extras=sorted(extra),invalid=issues,
                        short=short,mismatches=dates,gaps=dict(gaps),metadata=screen["metadata"],
                        missing_profiles=sorted(files.keys()-prod.load(data/"fundamentals_cache.json").keys()))
            prod.write(stage/"audit.json",report)
            versions.publish(stage)
            return report


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    result=restore(parser.parse_args().directory)
    print({**result,"gaps":(len(result["gaps"]),sum(result["gaps"].values()))})
