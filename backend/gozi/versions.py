"""Atomic version selection. Windows uses a text pointer without symlink privileges."""
from contextlib import contextmanager
import os
from pathlib import Path
import re


def private(root):
    return os.name == "nt" or not root.stat().st_mode & 0o077


def active(root):
    link = root / "current"
    marker = root / "current.txt"
    if marker.is_file():
        name = marker.read_text().strip()
        if not re.fullmatch(r"snapshot-[a-zA-Z0-9_-]+", name):
            raise ValueError("unexpected version")
        link = root / name
        if not link.is_dir():
            raise ValueError("missing selected version")
    elif link.exists() and not link.is_symlink():
        raise ValueError("invalid current pointer")
    if link.resolve().parent != root:
        raise ValueError("outside store")
    return link


def publish(stage):
    root = stage.parent
    version = root / ("snapshot-" + stage.name)
    stage.rename(version)
    pointer = root / (version.name + ".link")
    if os.name == "nt" or (root / "current.txt").exists():
        pointer.write_text(version.name)
        pointer.replace(root / "current.txt")
    else:
        pointer.symlink_to(version.name)
        pointer.replace(root / "current")
    return active(root) / "data"


@contextmanager
def locked(root):
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not private(root):
        raise ValueError("dedicated private folder required (0700)")
    with (root / ".import.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
