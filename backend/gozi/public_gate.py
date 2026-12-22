"""Authorize the existing public pipeline before caching or contacting Yahoo."""
from datetime import date, datetime, timedelta
import os

from . import daily, production


def authorize(env, now):
    if env.get("GOZI_IDX_GRANT") != "yahoo-idx-automate-store-git-public-noncommercial-v1":
        return "", "No verified grant for automated retrieval, caching and public Git publication"
    today = now.astimezone(daily.WIB).date()
    if date.fromisoformat(env["IDX_CALENDAR_THROUGH"]) < today:
        raise ValueError("IDX calendar expired")
    sessions = production.completed_sessions(env.get("IDX_SESSIONS", ""), now)
    if not sessions:
        raise ValueError("Verified session history required")
    if max(sessions) < (today - timedelta(days=14)).isoformat():
        raise ValueError("Session list stale")
    return "idx", "Last completed verified session " + max(sessions)


if __name__ == "__main__":
    scope, message = authorize(os.environ, datetime.now(daily.WIB))
    production.report("eligible for refresh" if scope else "refresh blocked", reason=message)
    with open(os.environ["GITHUB_ENV"],"a") as output:
        print("GOZI_YAHOO_SCOPE="+scope,file=output)
