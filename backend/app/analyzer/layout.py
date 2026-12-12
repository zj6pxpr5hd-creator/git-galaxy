from __future__ import annotations

import math
from collections import defaultdict

from app.models import GalaxyGraph, GraphNode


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
        distance = (
            core_radius
            + cluster_radii[name]
            + 150.0
            + math.sqrt(idx + 1) * max_radius * 0.7
        )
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


def layout_galaxy(graph: GalaxyGraph) -> GalaxyGraph:
    """Recalculate all cluster and file positions from graph structure."""
    nodes_by_cluster: dict[str, list[GraphNode]] = {cluster.id: [] for cluster in graph.clusters}
    node_by_id = {node.id: node for node in graph.nodes}
    in_degree: dict[str, int] = defaultdict(int)
    out_degree: dict[str, int] = defaultdict(int)
    cluster_links: dict[tuple[str, str], int] = defaultdict(int)

    for node in graph.nodes:
        nodes_by_cluster.setdefault(node.clusterId, []).append(node)

    for edge in graph.edges:
        source = node_by_id.get(edge.source)
        target = node_by_id.get(edge.target)
        if source is None or target is None:
            continue
        out_degree[source.id] += 1
        in_degree[target.id] += 1
        if source.clusterId != target.clusterId:
            key = tuple(sorted((source.clusterId, target.clusterId)))
            cluster_links[key] += 1

    node_scores = {
        node.id: (
            in_degree[node.id]
            + out_degree[node.id]
            + (2.0 if node.isEntryPoint else 0.0)
            + (1.0 if node.isHub else 0.0)
        )
        for node in graph.nodes
    }
    cluster_radii: dict[str, float] = {}
    cluster_scores: dict[str, float] = {}
    for cluster_id, nodes in nodes_by_cluster.items():
        total_loc = sum(node.loc for node in nodes)
        cluster_radii[cluster_id] = max(
            85.0,
            45.0 + math.sqrt(len(nodes)) * 25.0 + math.log1p(total_loc) * 3.0,
        )
        cluster_scores[cluster_id] = (
            sum(node_scores[node.id] for node in nodes) + len(nodes) * 0.01
        )

    cluster_names = sorted(nodes_by_cluster)
    centers = _layout_cluster_centers(
        cluster_names,
        cluster_radii,
        dict(cluster_links),
        cluster_scores,
    )
    cluster_by_id = {cluster.id: cluster for cluster in graph.clusters}
    for cluster_id, cluster in cluster_by_id.items():
        cluster.x, cluster.y = centers[cluster_id]
        cluster.radius = round(cluster_radii[cluster_id], 1)

    for cluster_id, nodes in nodes_by_cluster.items():
        cluster_x, cluster_y = centers[cluster_id]
        radius = cluster_radii[cluster_id]
        ranked_nodes = sorted(nodes, key=lambda node: (-node_scores[node.id], node.id))
        node_count = len(ranked_nodes)
        for rank, node in enumerate(ranked_nodes):
            if node_count == 1:
                node.x, node.y = cluster_x, cluster_y
                continue
            distance = radius * 0.68 * math.sqrt((rank + 0.5) / node_count)
            angle = rank * 2.399963229728653
            node.x = round(cluster_x + math.cos(angle) * distance, 1)
            node.y = round(cluster_y + math.sin(angle) * distance, 1)

    return graph
