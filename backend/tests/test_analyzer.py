import math
from pathlib import Path

from fastapi.testclient import TestClient

from app.analyzer.builder import analyze_repository
from app.analyzer.parser import parse_module
from app.analyzer.resolver import find_circular_edges, resolve_import
from app.main import app


def test_parse_js_imports_and_complexity() -> None:
    code = b"""
    import React from "react";
    import { AuthProvider } from "./auth/AuthProvider";
    const helper = require("../utils/helper");
    export function App() {
      if (true && false) {
        return null;
      }
      return 1;
    }
    """
    parsed = parse_module("src/App.jsx", "javascript", code)
    specs = [i.specifier for i in parsed.imports]
    assert "react" in specs
    assert "./auth/AuthProvider" in specs
    assert "../utils/helper" in specs
    assert "App" in parsed.exports
    assert parsed.complexity > 1.0


def test_parse_python_relative_and_absolute_imports() -> None:
    code = b"""
import os
from app.models import GalaxyGraph
from .utils import helper

def run(x):
    if x:
        return 1
    return 0
"""
    parsed = parse_module("app/main.py", "python", code)
    assert any(i.specifier == "app.models" and i.relative_level == 0 for i in parsed.imports)
    assert any(i.specifier == "utils" and i.relative_level == 1 for i in parsed.imports)
    assert "run" in parsed.exports


def test_resolve_barrel_and_python_imports() -> None:
    known = {"src/index.ts", "src/utils/index.ts", "app/utils.py", "app/main.py"}
    parsed = parse_module("src/index.ts", "typescript", b'import { x } from "./utils";')
    target = resolve_import("src/index.ts", "typescript", parsed.imports[0], known, [])
    assert target == "src/utils/index.ts"

    py_parsed = parse_module("app/main.py", "python", b"from .utils import x")
    py_target = resolve_import("app/main.py", "python", py_parsed.imports[0], known, [])
    assert py_target == "app/utils.py"


def test_cycle_detection() -> None:
    nodes = ["a.ts", "b.ts", "c.ts", "d.ts"]
    edges = [("a.ts", "b.ts"), ("b.ts", "c.ts"), ("c.ts", "a.ts"), ("d.ts", "a.ts")]
    cycle_nodes, cycle_edges = find_circular_edges(nodes, edges)
    assert cycle_nodes == {"a.ts", "b.ts", "c.ts"}
    assert ("d.ts", "a.ts") not in cycle_edges
    assert ("a.ts", "b.ts") in cycle_edges


def test_analyze_temp_repository_and_endpoint(tmp_path: Path) -> None:
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "index.ts").write_text('import { greet } from "./greet";\n', encoding="utf-8")
    (tmp_path / "src" / "greet.ts").write_text("export function greet() { return 'hi'; }\n", encoding="utf-8")

    graph = analyze_repository(tmp_path)
    assert graph.meta.totalFiles == 2
    assert len(graph.edges) == 1
    assert graph.edges[0].source == "src/index.ts"
    assert graph.edges[0].target == "src/greet.ts"

    client = TestClient(app)
    res = client.post("/api/analyze", json={"repoPath": str(tmp_path), "maxCommits": 10})
    assert res.status_code == 200
    assert res.json()["meta"]["totalFiles"] == 2


def test_repository_layout_anchors_hubs_and_groups_connected_directories(tmp_path: Path) -> None:
    files = {
        "core/hub.ts": 'import "./support";\nexport const hub = true;\n',
        "core/support.ts": "export const support = true;\n",
        "api/index.ts": 'import "../core/hub";\n',
        "ui/page.ts": 'import "../core/hub";\nimport "../api/index";\n',
        "worker/job.ts": 'import "../core/hub";\n',
        "orphan/lone.ts": "export const alone = true;\n",
    }
    for relative_path, content in files.items():
        file_path = tmp_path / relative_path
        file_path.parent.mkdir(parents=True, exist_ok=True)
        file_path.write_text(content, encoding="utf-8")

    graph = analyze_repository(tmp_path)
    repeat = analyze_repository(tmp_path)
    clusters = {cluster.id: cluster for cluster in graph.clusters}
    repeat_centers = {cluster.id: (cluster.x, cluster.y) for cluster in repeat.clusters}
    nodes = {node.id: node for node in graph.nodes}

    assert (clusters["core"].x, clusters["core"].y) == (0.0, 0.0)
    assert repeat_centers == {
        cluster_id: (cluster.x, cluster.y) for cluster_id, cluster in clusters.items()
    }
    assert math.hypot(clusters["api"].x, clusters["api"].y) < math.hypot(
        clusters["orphan"].x, clusters["orphan"].y
    )
    assert nodes["core/hub.ts"].isHub
    assert math.hypot(nodes["core/hub.ts"].x, nodes["core/hub.ts"].y) < math.hypot(
        nodes["core/support.ts"].x, nodes["core/support.ts"].y
    )
    cluster_list = list(clusters.values())
    for index, first in enumerate(cluster_list):
        for second in cluster_list[index + 1 :]:
            distance = math.hypot(first.x - second.x, first.y - second.y)
            assert distance >= first.radius + second.radius + 20.0
