"""Offline, reviewed BEI announcements for the Personal snapshot only."""
import argparse
from datetime import date, datetime
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from . import daily, personal, production, versions

FIXED = {"IDX30": 30, "LQ45": 45, "IDX80": 80, "KOMPAS100": 100,
         "JII": 30, "JII70": 70, "IDXHIDIV20": 20, "IDXV30": 30,
         "IDXG30": 30, "IDXQ30": 30, "IDXBUMN20": 20}
KNOWN = {"IDX30": "broad", "LQ45": "broad", "IDX80": "broad", "KOMPAS100": "broad",
         "ISSI": "syariah", "JII": "syariah", "JII70": "syariah", "IDX-MES BUMN 17": "syariah",
         "IDXSHAGROW": "syariah", "IDXHIDIV20": "dividend", "IDXESGL": "esg",
         "IDXV30": "value", "IDXG30": "growth", "IDXQ30": "quality", "IDXBUMN20": "bumn"}
FAMILIES = {"broad", "thematic", "syariah", "dividend", "esg", "value", "growth", "quality", "bumn"}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def day(value):
    check(date.fromisoformat(value).isoformat() == value, "expected YYYY-MM-DD")
    return value


def unique(pairs):
    result = dict(pairs)
    check(len(result) == len(pairs), "duplicate JSON key")
    return result


def constituents(item, code):
    members = item["members"]
    check(isinstance(members, list) and members and all(
        s != "IHSG" and re.fullmatch("[A-Z0-9]{4}", s) for s in members), "invalid constituent")
    check(type(item["count"]) is int and len(set(members)) == len(members) == item["count"]
          == FIXED.get(code, item["count"]), "duplicate or incorrect constituent count")
    return set(members)


def coverage(rows, members, session):
    return dict(total=len(members), missing=sorted(members - rows.keys()),
                aligned=sum(rows[s].get("last_date") == session for s in members if s in rows))


def preliminary(path, screen):
    """Count overlaps only. Never creates verified records or touches personal storage."""
    doc = json.loads(personal.outside_git(path).read_bytes(), object_pairs_hook=unique)
    rows = screen["1d"]["all_data"]
    session = day(rows["IHSG"]["last_date"])
    result = {}
    for code, record in doc["indices"].items():
        notice = record["notices"][-1]
        members = constituents(notice, code)
        result[code] = dict(coverage(rows, members, session), active=False,
                            in_period=day(notice["announced"]) <= day(notice["effective"]) <= session <= day(notice["through"]))
    return dict(as_of=session, preliminary=True, indices=result)


def resolve(folder, chain, session, code, checked):
    """A review contains a full base list and full replacements, in effective order."""
    check(isinstance(chain, list) and chain, "missing evaluation")
    seen = set()
    previous = None
    for item in chain:
        ref = item["notice"]
        check(isinstance(ref, str) and ref.strip() and ref not in seen, "duplicate or empty notice")
        seen.add(ref)
        url = urlsplit(item["source"])
        check(url.scheme == "https" and url.netloc in ("idx.co.id", "www.idx.co.id")
              and url.path.lower().endswith(".pdf"), "expected direct BEI PDF")
        digest = item["sha256"]
        check(re.fullmatch("[a-f0-9]{64}", digest), "invalid document digest")
        if digest not in checked:
            path = folder / (digest + ".pdf")
            check(not path.is_symlink() and path.is_file(), "missing notice PDF")
            content = path.read_bytes()
            check(content.startswith(b"%PDF-") and hashlib.sha256(content).hexdigest() == digest,
                  "notice PDF mismatch")
            checked.add(digest)
        check(day(item["announced"]) <= day(item["effective"]) <= session <= day(item["through"]),
              "notice outside effective period")
        check(item.get("supersedes") == (previous["notice"] if previous else None),
              "broken revision chain")
        if previous:
            check(previous["effective"] <= item["effective"] and previous["announced"] <= item["announced"],
                  "out-of-order revision")
        members = constituents(item, code)
        previous = item
    return members


def review(root, screen):
    folder = root / "indices"
    manifest = folder / "manifest.json"
    check(not folder.is_symlink() and not manifest.is_symlink(), "unsafe index folder")
    check(versions.private(root) and screen["metadata"]["scope"] == "personal", "private snapshot required")
    rows = screen["1d"]["all_data"]
    session = day(rows["IHSG"]["last_date"])
    doc = json.loads(manifest.read_bytes(), object_pairs_hook=unique)
    check(doc["reviewed_through"] == session == screen["metadata"]["as_of"]
          and session <= datetime.now(daily.WIB).date().isoformat(), "review does not cover IHSG session")
    check(doc["verified"] is True and isinstance(doc["private_use_reference"], str)
          and doc["private_use_reference"].strip(), "missing manual review or private rights reference")
    indices = doc["indices"]
    check(isinstance(indices, dict) and indices, "no indices")
    report, overlay, checked = {}, {}, set()
    for code, record in indices.items():
        check(re.fullmatch("[A-Z0-9][A-Z0-9 .&-]{0,47}", code) and code == code.strip(), "invalid index code")
        family = record["family"]
        check(family in FAMILIES and family == KNOWN.get(code, family)
              and (family != "syariah" or code in KNOWN), "unsupported index family")
        chain = record["notices"]
        members = resolve(folder, chain, session, code, checked)
        stats = coverage(rows, members, session)
        report[code] = dict(stats, family=record["family"], notices=[n["notice"] for n in chain],
                            active=not stats["missing"])
        # Never shrink an official basket to fit the available price universe.
        if stats["missing"]:
            continue
        for symbol in members:
            entry = overlay.setdefault(symbol, dict(verified=True, source="Bursa Efek Indonesia",
                                                    as_of=session, indices=[], notices={}))
            entry["indices"].append(code)
            entry["notices"][code] = [{k: n[k] for k in ("notice", "source", "announced", "effective", "through")}
                                      for n in chain]
            if record["family"] == "syariah":
                entry["syariah"] = True
    return overlay, report


def attach(root, content):
    """Overlay only the loopback response. A bad optional review must not block prices."""
    if not (root / "indices" / "manifest.json").is_file():
        return content
    screen = json.loads(content)
    try:
        overlay, _ = review(root, screen)
    except (ValueError, TypeError, AttributeError, KeyError, OSError):
        return content
    for symbol, entry in overlay.items():
        screen["1d"]["all_data"][symbol]["membership"] = entry
    return json.dumps(screen, separators=(",", ":"), allow_nan=False).encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--coverage-only", type=Path, metavar="PRIVATE_MANIFEST",
                        help="Read screener_idx.json from the given data directory, no activation")
    args = parser.parse_args()
    if args.coverage_only:
        print(json.dumps(preliminary(args.coverage_only, production.load(args.root / "screener_idx.json")), indent=2))
        raise SystemExit()
    root = personal.outside_git(args.root)
    snapshot = versions.active(root).resolve(strict=True)
    check(snapshot.parent == root, "invalid snapshot")
    screen = production.load(snapshot / "data/screener_idx.json")
    _, report = review(root, screen)
    print(json.dumps(dict(as_of=screen["metadata"]["as_of"], indices=report), indent=2))
