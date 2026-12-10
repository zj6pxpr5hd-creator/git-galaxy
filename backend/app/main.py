from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.analyzer.builder import analyze_repository
from app.models import AnalyzeRequest, GalaxyGraph, NodeSummary, SummarizeRequest

app = FastAPI(
    title="git-explorer / Aether Observatory API",
    version="0.1.0",
    description="Local codebase analyzer, dependency graph builder, and Gemini Flash summary cache.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "git-explorer-backend"}


@app.post("/api/analyze", response_model=GalaxyGraph)
def analyze_repo(request: AnalyzeRequest) -> GalaxyGraph:
    try:
        return analyze_repository(
            Path(request.repoPath), max_commits=request.maxCommits, mode="live-local"
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/summarize", response_model=NodeSummary)
def summarize_node(request: SummarizeRequest) -> NodeSummary:
    raise HTTPException(
        status_code=501,
        detail=f"On-demand Gemini Flash summarization for '{request.filePath}' will be implemented in Stage 3.",
    )
