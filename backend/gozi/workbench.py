"""Bounded read-only research requests on the private loopback server."""
from datetime import date
import re

from . import quant, study

KINDS = {"momentum", "relativeVolume", "harmonic", "structure", "chartPattern", "breakout",
         "fibonacci", "kde", "crt", "bullCRT", "fvgVolume", "div_rsi", "div_macd", "fvg", "sweep", "builder", *study.PRESETS}


def research(root, config):
    kind, frame = config["event"], config["frame"]
    horizon = config["horizon"]
    symbols = config["symbols"]
    if (kind not in KINDS or frame not in ("1d","1w","1m") or type(horizon) is not int
            or horizon not in quant.HORIZONS or config["regime"] not in ("any","up","down")):
        raise ValueError("invalid study")
    if symbols != "all" and (not isinstance(symbols,list) or not 1<=len(symbols)<=1000
                              or not all(re.fullmatch("[A-Z][A-Z0-9]{3}",s) and s!="IHSG" for s in symbols)):
        raise ValueError("invalid universe")
    if (frame!="1d" or kind not in ("momentum","relativeVolume")) and (symbols=="all" or len(symbols)>5):
        raise ValueError("limit complex studies to five symbols")
    start, end = (date.fromisoformat(config[k]) for k in ("start","end"))
    if start>=end:
        raise ValueError("invalid period")
    rules = config.get("rules") if kind=="builder" else None
    if kind=="builder" and (not isinstance(rules,dict) or not rules.get("rules")):
        raise ValueError("missing builder rules")
    return study.run(root,end.isoformat(),kind,frame,None if symbols=="all" else symbols,
                     rules=rules, start=start.isoformat(), regime=config["regime"], detail=horizon)
