from __future__ import annotations

import math
import posixpath
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from app.analyzer.parser import parse_module
from app.analyzer.resolver import find_circular_edges, load_path_aliases, resolve_import
from app.analyzer.scanner import extract_git_metadata, scan_repository
from app.models import (
    ClusterNode,
    ClusterRole,
    GalaxyGraph,
    GraphEdge,
    GraphNode,
    NodeRole,
    RepoMeta,
)

_ENTRY_POINT_NAMES = {
    "main.jsx",
    "main.tsx",
    "main.ts",
    "main.js",
    "main.py",
    "index.ts",
    "index.tsx",
    "index.js",
    "index.jsx",
    "server.js",
    "server.ts",
    "app.js",
    "app.ts",
    "app.py",
}


def _infer_cluster_role(cluster_path: str) -> tuple[ClusterRole, str]:
    lower = cluster_path.lower()
    if any(k in lower for k in ("auth", "guard", "session", "oauth")):
        return "auth", "#A78BFA"
    if any(k in lower for k in ("data", "db", "model", "schema", "migration", "cache")):
        return "data", "#A78BFA"
    if any(k in lower for k in ("config", "util", "lib", "helper")):
        return "config", "#A78BFA"
    if any(k in lower for k in ("api", "route", "controller", "endpoint")):
        return "api", "#38BDF8"
    if any(k in lower for k in ("worker", "queue", "job")):
        return "worker", "#38BDF8"
    if any(k in lower for k in ("ui", "component", "page", "view", "styling")):
        return "ui", "#38BDF8"
    if any(k in lower for k in ("core", "engine", "src")):
        return "core", "#38BDF8"
    if "test" in lower:
        return "test", "#A78BFA"
    return "other", "#38BDF8"


def analyze_repository(
    repo_path: Path, max_commits: int = 50, mode: str = "live-local"
) -> GalaxyGraph:
    """Analyze a local repository and return a complete GalaxyGraph."""
    repo_path = repo_path.resolve()
    if not repo_path.is_dir():
        raise FileNotFoundError(f"Repository path does not exist: {repo_path}")

    scanned = scan_repository(repo_path)
    known_files = {f.rel_path for f in scanned}
    aliases = load_path_aliases(repo_path)

    repo_name, branch, head_sha, commits, churn_30d = extract_git_metadata(
        repo_path, max_commits=max_commits
    )

    parsed_by_path = {
        f.rel_path: parse_module(f.rel_path, f.language, f.content) for f in scanned
    }

    # Resolve directed import edges (deduplicated per source/target/kind)
    raw_edges: list[tuple[str, str, str]] = []
    seen_edges: set[tuple[str, str, str]] = set()
    in_degree: dict[str, int] = defaultdict(int)
    out_degree: dict[str, int] = defaultdict(int)

    for f in scanned:
        parsed = parsed_by_path[f.rel_path]
        for imp in parsed.imports:
            target = resolve_import(f.rel_path, f.language, imp, known_files, aliases)
            if target is None or target == f.rel_path:
                continue
            key = (f.rel_path, target, imp.kind)
            if key not in seen_edges:
                seen_edges.add(key)
                raw_edges.append(key)
                out_degree[f.rel_path] += 1
                in_degree[target] += 1

    node_ids = [f.rel_path for f in scanned]
    cycle_nodes, cycle_edges = find_circular_edges(
        node_ids, [(s, t) for s, t, _ in raw_edges]
    )

    # Group files into directory clusters
    files_by_cluster: dict[str, list] = defaultdict(list)
    for f in scanned:
        parent = posixpath.dirname(f.rel_path) or "."
        files_by_cluster[parent].append(f)

    cluster_names = sorted(files_by_cluster.keys())
    num_clusters = len(cluster_names)

    # Place clusters in a well-spaced golden-angle spiral so circles don't overlap
    clusters: list[ClusterNode] = []
    cluster_centers: dict[str, tuple[float, float, float]] = {}

    for idx, cname in enumerate(cluster_names):
        cfiles = files_by_cluster[cname]
        radius = max(85.0, 58.0 + math.sqrt(len(cfiles)) * 34.0)

        if num_clusters == 1:
            cx, cy = 0.0, 0.0
        else:
            angle = idx * 2.399963229728653  # golden angle in radians
            ring_dist = 190.0 + math.sqrt(idx + 1) * 165.0
            cx = round(math.cos(angle) * ring_dist, 1)
            cy = round(math.sin(angle) * ring_dist, 1)

        role, color = _infer_cluster_role(cname)
        has_alert = any(f.rel_path in cycle_nodes for f in cfiles)
        if has_alert:
            color = "#FB7185"

        cluster_centers[cname] = (cx, cy, radius)
        clusters.append(
            ClusterNode(
                id=cname,
                label="root" if cname == "." else cname,
                path=cname,
                x=cx,
                y=cy,
                radius=round(radius, 1),
                role=role,
                color=color,
                hasAlert=has_alert,
            )
        )

    # Place nodes inside their cluster using a phyllotaxis / golden-angle spiral
    nodes: list[GraphNode] = []
    for cname in cluster_names:
        cfiles = files_by_cluster[cname]
        cx, cy, radius = cluster_centers[cname]
        cluster_role, _ = _infer_cluster_role(cname)
        n_count = len(cfiles)

        for i, f in enumerate(cfiles):
            if n_count == 1:
                nx, ny = cx, cy
            else:
                r = radius * 0.68 * math.sqrt((i + 0.5) / n_count)
                theta = i * 2.399963229728653
                nx = round(cx + math.cos(theta) * r, 1)
                ny = round(cy + math.sin(theta) * r, 1)

            parsed = parsed_by_path[f.rel_path]
            fname = posixpath.basename(f.rel_path)
            indeg = in_degree[f.rel_path]
            outdeg = out_degree[f.rel_path]
            is_entry = fname in _ENTRY_POINT_NAMES or (indeg == 0 and outdeg >= 2)
            is_hub = indeg >= 3 or (indeg + outdeg) >= 4
            in_cycle = f.rel_path in cycle_nodes

            node_role: NodeRole = "module"
            if in_cycle:
                node_role = "alert"
            elif is_hub:
                node_role = "hub"
            elif cluster_role in ("data", "auth", "config"):
                node_role = "data"

            nodes.append(
                GraphNode(
                    id=f.rel_path,
                    path=f.rel_path,
                    label=fname,
                    clusterId=cname,
                    language=f.language,
                    sha256=f.sha256,
                    loc=f.loc,
                    complexity=parsed.complexity,
                    churn30d=churn_30d.get(f.rel_path, 0),
                    isHub=is_hub,
                    isEntryPoint=is_entry,
                    inCycle=in_cycle,
                    role=node_role,
                    x=nx,
                    y=ny,
                    exports=parsed.exports,
                )
            )

    edges: list[GraphEdge] = [
        GraphEdge(
            id=f"e{idx + 1}",
            source=src,
            target=tgt,
            kind=kind,  # type: ignore[arg-type]
            weight=1.0,
            isCircular=(src, tgt) in cycle_edges,
        )
        for idx, (src, tgt, kind) in enumerate(raw_edges)
    ]

    languages = sorted({f.language for f in scanned})
    total_loc = sum(f.loc for f in scanned)

    return GalaxyGraph(
        version="1.0.0",
        meta=RepoMeta(
            repoName=repo_name,
            branch=branch,
            headSha=head_sha,
            generatedAt=datetime.now(timezone.utc).isoformat(),
            languages=languages,
            totalFiles=len(nodes),
            totalLoc=total_loc,
            mode=mode,  # type: ignore[arg-type]
        ),
        clusters=clusters,
        nodes=nodes,
        edges=edges,
        commits=commits,
        summaries={},
    )
