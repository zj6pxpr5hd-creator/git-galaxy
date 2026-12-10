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


def _layout_cluster_centers(
    cluster_names: list[str],
    cluster_radii: dict[str, float],
    cluster_links: dict[tuple[str, str], int],
    cluster_scores: dict[str, float],
) -> dict[str, tuple[float, float]]:
    if not cluster_names:
        return {}

    ordered = sorted(cluster_names)
    core = min(ordered, key=lambda name: (-cluster_scores[name], name))
    if len(ordered) == 1:
        return {core: (0.0, 0.0)}

    order_index = {name: idx for idx, name in enumerate(ordered)}
    max_radius = max(cluster_radii.values())
    core_radius = cluster_radii[core]
    positions: dict[str, tuple[float, float]] = {core: (0.0, 0.0)}
    for idx, name in enumerate(name for name in ordered if name != core):
        angle = idx * 2.399963229728653
        distance = core_radius + cluster_radii[name] + 150.0 + math.sqrt(idx + 1) * max_radius * 0.7
        positions[name] = (
            math.cos(angle) * distance,
            math.sin(angle) * distance,
        )

    links = [
        (source, target, weight)
        for (source, target), weight in sorted(cluster_links.items())
        if source in positions and target in positions
    ]
    max_score = max(cluster_scores.values(), default=0.0)
    iterations = max(35, min(100, round(800 / math.sqrt(len(ordered)))))

    for iteration in range(iterations):
        forces = {name: [0.0, 0.0] for name in ordered}

        for i, first in enumerate(ordered):
            ax, ay = positions[first]
            for second in ordered[i + 1 :]:
                bx, by = positions[second]
                dx = bx - ax
                dy = by - ay
                distance = math.hypot(dx, dy)
                if distance < 1e-6:
                    angle = (i + order_index[second]) * 2.399963229728653
                    dx, dy = math.cos(angle), math.sin(angle)
                    distance = 1.0

                min_distance = cluster_radii[first] + cluster_radii[second] + 105.0
                if distance < min_distance:
                    push = (min_distance - distance) * 0.08
                    fx = dx / distance * push
                    fy = dy / distance * push
                    forces[first][0] -= fx
                    forces[first][1] -= fy
                    forces[second][0] += fx
                    forces[second][1] += fy

        for source, target, weight in links:
            sx, sy = positions[source]
            tx, ty = positions[target]
            dx = tx - sx
            dy = ty - sy
            distance = math.hypot(dx, dy)
            if distance < 1e-6:
                continue
            ideal_distance = cluster_radii[source] + cluster_radii[target] + 145.0
            if distance > ideal_distance:
                pull = min((distance - ideal_distance) * 0.012 * math.sqrt(weight), 8.0)
                fx = dx / distance * pull
                fy = dy / distance * pull
                forces[source][0] += fx
                forces[source][1] += fy
                forces[target][0] -= fx
                forces[target][1] -= fy

        cooling = 1.0 - 0.55 * iteration / iterations
        max_step = 16.0 * cooling
        updated = {core: (0.0, 0.0)}
        for name in ordered:
            if name == core:
                continue

            x, y = positions[name]
            distance = math.hypot(x, y)
            score_ratio = cluster_scores[name] / max_score if max_score > 0 else 0.0
            target_radius = (
                core_radius
                + 80.0
                + (1.0 - score_ratio) * (max_radius * 1.5 + 220.0)
            )
            if distance > 1e-6:
                radial_force = (distance - target_radius) * 0.012
                forces[name][0] -= x / distance * radial_force
                forces[name][1] -= y / distance * radial_force

            fx, fy = forces[name]
            magnitude = math.hypot(fx, fy)
            if magnitude > max_step:
                scale = max_step / magnitude
                fx *= scale
                fy *= scale
            updated[name] = (x + fx, y + fy)
        positions = updated

    return {
        name: (round(positions[name][0], 1), round(positions[name][1], 1))
        for name in ordered
    }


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
    is_entry_by_path: dict[str, bool] = {}
    is_hub_by_path: dict[str, bool] = {}
    file_scores: dict[str, float] = {}
    for f in scanned:
        indeg = in_degree[f.rel_path]
        outdeg = out_degree[f.rel_path]
        fname = posixpath.basename(f.rel_path)
        is_entry = fname in _ENTRY_POINT_NAMES or (indeg == 0 and outdeg >= 2)
        is_hub = indeg >= 3 or (indeg + outdeg) >= 4
        is_entry_by_path[f.rel_path] = is_entry
        is_hub_by_path[f.rel_path] = is_hub
        file_scores[f.rel_path] = indeg + outdeg + (2.0 if is_entry else 0.0)

    cluster_radii: dict[str, float] = {}
    cluster_scores: dict[str, float] = {}
    for cname, cfiles in files_by_cluster.items():
        total_loc = sum(f.loc for f in cfiles)
        cluster_radii[cname] = max(
            85.0,
            45.0 + math.sqrt(len(cfiles)) * 25.0 + math.log1p(total_loc) * 3.0,
        )
        cluster_scores[cname] = sum(file_scores[f.rel_path] for f in cfiles) + len(cfiles) * 0.01

    cluster_links: dict[tuple[str, str], int] = defaultdict(int)
    for source, target, _kind in raw_edges:
        source_cluster = posixpath.dirname(source) or "."
        target_cluster = posixpath.dirname(target) or "."
        if source_cluster == target_cluster:
            continue
        key = tuple(sorted((source_cluster, target_cluster)))
        cluster_links[key] += 1

    centers = _layout_cluster_centers(
        cluster_names,
        cluster_radii,
        dict(cluster_links),
        cluster_scores,
    )

    # Place directory clusters by dependency, centrality, and relative size.
    clusters: list[ClusterNode] = []
    cluster_centers: dict[str, tuple[float, float, float]] = {}

    for cname in cluster_names:
        cfiles = files_by_cluster[cname]
        cx, cy = centers[cname]
        radius = cluster_radii[cname]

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
        cfiles = sorted(
            files_by_cluster[cname],
            key=lambda f: (-file_scores[f.rel_path], f.rel_path),
        )
        cx, cy, radius = cluster_centers[cname]
        cluster_role, _ = _infer_cluster_role(cname)
        n_count = len(cfiles)

        for rank, f in enumerate(cfiles):
            if n_count == 1:
                nx, ny = cx, cy
            else:
                r = radius * 0.68 * math.sqrt((rank + 0.5) / n_count)
                theta = rank * 2.399963229728653
                nx = round(cx + math.cos(theta) * r, 1)
                ny = round(cy + math.sin(theta) * r, 1)

            parsed = parsed_by_path[f.rel_path]
            fname = posixpath.basename(f.rel_path)
            is_entry = is_entry_by_path[f.rel_path]
            is_hub = is_hub_by_path[f.rel_path]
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
