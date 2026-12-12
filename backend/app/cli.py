from __future__ import annotations

import argparse
from pathlib import Path

from app.analyzer.builder import analyze_repository
from app.analyzer.layout import layout_galaxy
from app.models import GalaxyGraph


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="git-explorer-cli",
        description="Analyze a local git repository and export a GalaxyGraph JSON snapshot.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    analyze_p = sub.add_parser("analyze", help="Analyze a local repository")
    analyze_p.add_argument("repo_path", type=Path, help="Path to the target repository")
    analyze_p.add_argument("-o", "--output", type=Path, required=True, help="Output JSON file path")
    analyze_p.add_argument("--max-commits", type=int, default=50, help="Max commits to include")
    analyze_p.add_argument(
        "--mode",
        choices=["static-demo", "live-local"],
        default="static-demo",
        help="Snapshot mode metadata",
    )

    demos_p = sub.add_parser(
        "refresh-demos",
        help="Re-layout bundled demo snapshots using the current galaxy layout",
    )
    demos_p.add_argument(
        "--demo-dir",
        type=Path,
        help="Directory containing demo snapshot JSON files",
    )

    args = parser.parse_args()
    if args.command == "analyze":
        graph = analyze_repository(
            args.repo_path, max_commits=args.max_commits, mode=args.mode
        )
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(graph.model_dump_json(indent=2), encoding="utf-8")
        print(
            f"Wrote {args.output} ({graph.meta.totalFiles} files, "
            f"{len(graph.edges)} edges, {len(graph.clusters)} clusters, "
            f"{len(graph.commits)} commits)"
        )
    elif args.command == "refresh-demos":
        demo_dir = args.demo_dir or (
            Path(__file__).resolve().parents[2] / "frontend" / "public" / "demos"
        )
        demo_files = sorted(demo_dir.glob("*.json"))
        if not demo_files:
            raise FileNotFoundError(f"No demo snapshot JSON files found in {demo_dir}")

        for path in demo_files:
            graph = GalaxyGraph.model_validate_json(path.read_text(encoding="utf-8"))
            layout_galaxy(graph)
            path.write_text(
                graph.model_dump_json(indent=2, exclude_unset=True),
                encoding="utf-8",
            )
            print(
                f"Re-laid out {path} ({len(graph.nodes)} files, "
                f"{len(graph.clusters)} clusters)"
            )


if __name__ == "__main__":
    main()
