from __future__ import annotations

import hashlib
import os
import subprocess
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from app.models import CommitEntry, NodeLanguage

IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".vite",
    "coverage",
}

LANGUAGE_EXTENSIONS: dict[str, NodeLanguage] = {
    ".ts": "typescript",
    ".tsx": "typescript",
    ".mts": "typescript",
    ".cts": "typescript",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".py": "python",
}


@dataclass(frozen=True)
class ScannedFile:
    rel_path: str
    abs_path: Path
    language: NodeLanguage
    sha256: str
    loc: int
    content: bytes


def _run_git(repo_path: Path, args: list[str]) -> str | None:
    try:
        proc = subprocess.run(
            ["git", "-C", str(repo_path), *args],
            capture_output=True,
            text=True,
            check=True,
            timeout=15,
        )
        return proc.stdout
    except (subprocess.SubprocessError, FileNotFoundError):
        return None


def scan_repository(repo_path: Path) -> list[ScannedFile]:
    """Discover supported source files in `repo_path`, respecting .gitignore when in a git repo."""
    rel_paths: list[str] = []
    git_out = _run_git(repo_path, ["ls-files", "--cached", "--others", "--exclude-standard"])
    if git_out is not None:
        rel_paths = [line.strip() for line in git_out.splitlines() if line.strip()]
    else:
        for root, dirs, files in os.walk(repo_path):
            dirs[:] = [d for d in dirs if d not in IGNORED_DIRS]
            for name in files:
                full = Path(root) / name
                rel_paths.append(full.relative_to(repo_path).as_posix())

    scanned: list[ScannedFile] = []
    for rel in sorted(set(rel_paths)):
        ext = Path(rel).suffix.lower()
        lang = LANGUAGE_EXTENSIONS.get(ext)
        if lang is None:
            continue
        abs_path = repo_path / rel
        if not abs_path.is_file():
            continue
        content = abs_path.read_bytes()
        sha256 = hashlib.sha256(content).hexdigest()
        loc = content.count(b"\n") + (1 if content and not content.endswith(b"\n") else 0)
        scanned.append(
            ScannedFile(
                rel_path=rel,
                abs_path=abs_path,
                language=lang,
                sha256=sha256,
                loc=loc,
                content=content,
            )
        )
    return scanned


def extract_git_metadata(
    repo_path: Path, max_commits: int = 50
) -> tuple[str, str, str, list[CommitEntry], dict[str, int]]:
    """Return (repo_name, branch, head_sha, commits_oldest_first, churn_30d_by_file)."""
    repo_name = repo_path.name
    remote_url = _run_git(repo_path, ["config", "--get", "remote.origin.url"])
    if remote_url:
        cleaned = remote_url.strip().removesuffix(".git")
        if ":" in cleaned and not cleaned.startswith("http"):
            # git@github.com:user/repo
            repo_name = cleaned.split(":", 1)[1]
        elif "/" in cleaned:
            parts = cleaned.rstrip("/").split("/")
            if len(parts) >= 2:
                repo_name = f"{parts[-2]}/{parts[-1]}"

    branch = (_run_git(repo_path, ["rev-parse", "--abbrev-ref", "HEAD"]) or "main").strip()
    head_sha = (_run_git(repo_path, ["rev-parse", "--short", "HEAD"]) or "HEAD").strip()

    # Parse commit log with numstat
    log_raw = _run_git(
        repo_path,
        [
            "log",
            f"-n{max_commits}",
            "--numstat",
            "--format=__COMMIT__%H%x1f%h%x1f%s%x1f%an%x1f%aI%x1f%ar",
        ],
    )

    commits: list[CommitEntry] = []
    if log_raw:
        current: dict | None = None
        for line in log_raw.splitlines():
            if line.startswith("__COMMIT__"):
                if current is not None:
                    commits.append(CommitEntry(**current))
                parts = line.removeprefix("__COMMIT__").split("\x1f")
                sha, short_sha, msg, author, ts, rel_time = (parts + ["", "", "", "", "", ""])[:6]
                current = {
                    "sha": sha,
                    "shortSha": short_sha,
                    "message": msg,
                    "author": author,
                    "timestamp": ts or datetime.now(timezone.utc).isoformat(),
                    "relativeTime": rel_time,
                    "insertions": 0,
                    "deletions": 0,
                    "filesChanged": [],
                }
            elif line.strip() and current is not None:
                cols = line.split("\t")
                if len(cols) == 3:
                    ins_s, del_s, file_path = cols
                    if ins_s.isdigit():
                        current["insertions"] += int(ins_s)
                    if del_s.isdigit():
                        current["deletions"] += int(del_s)
                    current["filesChanged"].append(file_path.strip())

        if current is not None:
            commits.append(CommitEntry(**current))

    # Reverse so oldest is index 0 and HEAD is last
    commits.reverse()

    # 30-day churn per file
    churn_30d: dict[str, int] = {}
    churn_raw = _run_git(repo_path, ["log", "--since=30 days ago", "--name-only", "--format="])
    if churn_raw:
        for line in churn_raw.splitlines():
            path = line.strip()
            if path:
                churn_30d[path] = churn_30d.get(path, 0) + 1

    # Fallback: if repo has older commits (>30d) and churn_30d is empty, count across loaded commits
    if not churn_30d and commits:
        for c in commits:
            for f in c.filesChanged:
                churn_30d[f] = churn_30d.get(f, 0) + 1

    return repo_name, branch, head_sha, commits, churn_30d
