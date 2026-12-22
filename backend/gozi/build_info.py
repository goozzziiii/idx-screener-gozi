"""Stamp the actual app assembly, including git archives without a .git directory."""
from datetime import datetime, timezone
from pathlib import Path
import re
import subprocess

VERSION = "1.6.0-rc4"
ROOT = Path(__file__).resolve().parents[2]


def metadata():
    revision = "$Format:%H$"
    if (ROOT / ".git").exists():
        try:
            revision = subprocess.check_output(
                ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
            if subprocess.check_output(["git", "status", "--porcelain", "--", "src", "index.html", "backend", "vendor"],
                                       cwd=ROOT, text=True).strip():
                revision += "-modified"
        except (OSError, subprocess.CalledProcessError):
            revision = ""
    if not re.fullmatch(r"[a-f0-9]{40}(-modified)?", revision):
        revision = "unversioned"
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return f'<meta name="gozi-build" content="{VERSION}" data-sha="{revision}" data-at="{timestamp}">'


def stamp(html, tag):
    key = re.search(r'data-sha="([^"]+)"', tag).group(1)
    # Keep all local scripts and styles on the same release key.
    return re.sub(r'((?:src|href)="(?:(?:src|vendor)/[^"?]+|search-filter-ui)\.(?:css|js))"', rf'\1?v={key}"',
                  html.replace("<head>", "<head>" + tag, 1))
