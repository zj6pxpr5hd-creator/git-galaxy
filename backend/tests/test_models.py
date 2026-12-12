import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.analyzer.layout import layout_galaxy
from app.main import app
from app.models import GalaxyGraph


def test_health_endpoint() -> None:
    client = TestClient(app)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_galaxy_graph_model_roundtrip() -> None:
    payload = {
        "version": "1.0.0",
        "meta": {
            "repoName": "acme/neural-mesh",
            "branch": "main",
            "headSha": "9f3e21b",
            "generatedAt": "2026-12-08T19:00:00Z",
            "languages": ["typescript"],
            "totalFiles": 1,
            "totalLoc": 120,
            "mode": "static-demo",
        },
        "clusters": [
            {
                "id": "src/core",
                "label": "src/core",
                "path": "src/core",
                "x": 0.0,
                "y": 0.0,
                "radius": 180.0,
                "role": "core",
                "color": "#38BDF8",
            }
        ],
        "nodes": [
            {
                "id": "src/core/orchestrator.ts",
                "path": "src/core/orchestrator.ts",
                "label": "orchestrator.ts",
                "clusterId": "src/core",
                "language": "typescript",
                "loc": 120,
                "complexity": 12.4,
                "churn30d": 14,
                "isHub": True,
                "isEntryPoint": True,
                "role": "hub",
                "x": 10.0,
                "y": 20.0,
            }
        ],
        "edges": [],
        "commits": [],
        "summaries": {},
    }
    graph = GalaxyGraph.model_validate(payload)
    assert graph.meta.repoName == "acme/neural-mesh"
    assert graph.nodes[0].isHub is True


def test_demo_snapshot_validates_against_schema() -> None:
    demo_path = (
        Path(__file__).resolve().parents[2]
        / "frontend"
        / "public"
        / "demos"
        / "neural-mesh.json"
    )
    data = json.loads(demo_path.read_text(encoding="utf-8"))
    graph = GalaxyGraph.model_validate(data)
    assert len(graph.nodes) == 40
    assert len(graph.clusters) == 6
    assert len(graph.commits) == 7


def test_bundled_demo_snapshots_use_current_layout() -> None:
    demo_dir = (
        Path(__file__).resolve().parents[2] / "frontend" / "public" / "demos"
    )
    for demo_path in sorted(demo_dir.glob("*.json")):
        graph = GalaxyGraph.model_validate_json(demo_path.read_text(encoding="utf-8"))
        expected = layout_galaxy(graph.model_copy(deep=True))
        assert [(cluster.x, cluster.y, cluster.radius) for cluster in graph.clusters] == [
            (cluster.x, cluster.y, cluster.radius) for cluster in expected.clusters
        ], f"{demo_path.name} clusters are stale; run `npm run refresh:demos`"
        assert [(node.x, node.y) for node in graph.nodes] == [
            (node.x, node.y) for node in expected.nodes
        ], f"{demo_path.name} nodes are stale; run `npm run refresh:demos`"
