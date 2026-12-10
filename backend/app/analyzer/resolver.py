from __future__ import annotations

import json
import posixpath
from pathlib import Path

from app.analyzer.parser import RawImport
from app.models import NodeLanguage

_JS_EXTENSIONS = (".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs", ".cjs")
_JS_INDEX_FILES = tuple(f"index{ext}" for ext in _JS_EXTENSIONS)


def load_path_aliases(repo_path: Path) -> list[tuple[str, str]]:
    """Load simple wildcard path aliases from tsconfig.json or jsconfig.json if present."""
    aliases: list[tuple[str, str]] = []
    for cfg_name in ("tsconfig.json", "jsconfig.json", "client/tsconfig.json", "client/jsconfig.json"):
        cfg_file = repo_path / cfg_name
        if not cfg_file.is_file():
            continue
        try:
            raw = json.loads(cfg_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        compiler_opts = raw.get("compilerOptions", {})
        base_url = compiler_opts.get("baseUrl", ".")
        cfg_dir = cfg_file.parent.relative_to(repo_path).as_posix()
        prefix_dir = "" if cfg_dir == "." else cfg_dir
        paths = compiler_opts.get("paths", {})
        if isinstance(paths, dict):
            for pattern, targets in paths.items():
                if not isinstance(targets, list) or not targets:
                    continue
                pat_prefix = pattern.removesuffix("*")
                tgt_prefix = str(targets[0]).removesuffix("*")
                resolved_base = posixpath.normpath(posixpath.join(prefix_dir, base_url, tgt_prefix))
                if resolved_base == ".":
                    resolved_base = ""
                elif not resolved_base.endswith("/"):
                    resolved_base += "/"
                aliases.append((pat_prefix, resolved_base))
    return aliases


def _probe_js_file(candidate: str, known_files: set[str]) -> str | None:
    norm = posixpath.normpath(candidate)
    if norm in known_files:
        return norm
    for ext in _JS_EXTENSIONS:
        with_ext = f"{norm}{ext}"
        if with_ext in known_files:
            return with_ext
    for idx in _JS_INDEX_FILES:
        with_idx = posixpath.join(norm, idx)
        if with_idx in known_files:
            return with_idx
    return None


def _probe_py_file(candidate: str, known_files: set[str]) -> str | None:
    norm = posixpath.normpath(candidate)
    if f"{norm}.py" in known_files:
        return f"{norm}.py"
    init_file = posixpath.join(norm, "__init__.py")
    if init_file in known_files:
        return init_file
    return None


def resolve_import(
    source_rel: str,
    language: NodeLanguage,
    imp: RawImport,
    known_files: set[str],
    aliases: list[tuple[str, str]],
) -> str | None:
    """Resolve an import specifier to a repo-relative file path, or None if external."""
    source_dir = posixpath.dirname(source_rel)

    if language == "python":
        if imp.relative_level > 0:
            base = source_dir
            for _ in range(imp.relative_level - 1):
                base = posixpath.dirname(base)
            mod_rel = imp.specifier.replace(".", "/") if imp.specifier else ""
            candidate = posixpath.join(base, mod_rel) if mod_rel else base
            return _probe_py_file(candidate, known_files)

        mod_path = imp.specifier.replace(".", "/")
        # Try from repo root, then common package roots (src/, backend/, app/)
        for root_prefix in ("", "src", "backend"):
            cand = posixpath.join(root_prefix, mod_path) if root_prefix else mod_path
            hit = _probe_py_file(cand, known_files)
            if hit:
                return hit
        return None

    # JS / TS
    spec = imp.specifier
    if spec.startswith("."):
        candidate = posixpath.join(source_dir, spec)
        return _probe_js_file(candidate, known_files)

    for alias_prefix, target_prefix in aliases:
        if spec.startswith(alias_prefix):
            rest = spec[len(alias_prefix) :]
            candidate = f"{target_prefix}{rest}"
            hit = _probe_js_file(candidate, known_files)
            if hit:
                return hit

    return None


def find_circular_edges(
    node_ids: list[str], edges: list[tuple[str, str]]
) -> tuple[set[str], set[tuple[str, str]]]:
    """Use Tarjan's SCC algorithm to find all nodes and edges participating in cycles."""
    adj: dict[str, list[str]] = {n: [] for n in node_ids}
    for src, tgt in edges:
        if src in adj and tgt in adj:
            adj[src].append(tgt)

    index_counter = 0
    indices: dict[str, int] = {}
    lowlink: dict[str, int] = {}
    stack: list[str] = []
    on_stack: set[str] = set()
    sccs: list[list[str]] = []

    def strongconnect(v: str) -> None:
        nonlocal index_counter
        indices[v] = index_counter
        lowlink[v] = index_counter
        index_counter += 1
        stack.append(v)
        on_stack.add(v)

        for w in adj.get(v, []):
            if w not in indices:
                strongconnect(w)
                lowlink[v] = min(lowlink[v], lowlink[w])
            elif w in on_stack:
                lowlink[v] = min(lowlink[v], indices[w])

        if lowlink[v] == indices[v]:
            comp: list[str] = []
            while True:
                w = stack.pop()
                on_stack.remove(w)
                comp.append(w)
                if w == v:
                    break
            sccs.append(comp)

    for node in node_ids:
        if node not in indices:
            strongconnect(node)

    cycle_nodes: set[str] = set()
    scc_id_by_node: dict[str, int] = {}
    for idx, comp in enumerate(sccs):
        has_self_loop = len(comp) == 1 and comp[0] in adj.get(comp[0], [])
        if len(comp) > 1 or has_self_loop:
            for n in comp:
                cycle_nodes.add(n)
                scc_id_by_node[n] = idx

    cycle_edges: set[tuple[str, str]] = set()
    for src, tgt in edges:
        if src in scc_id_by_node and scc_id_by_node.get(src) == scc_id_by_node.get(tgt):
            cycle_edges.add((src, tgt))

    return cycle_nodes, cycle_edges
