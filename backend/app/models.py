from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

ClusterRole = Literal["core", "api", "worker", "data", "auth", "ui", "config", "test", "other"]
NodeLanguage = Literal["typescript", "javascript", "python", "json", "other"]
NodeRole = Literal["module", "hub", "data", "alert", "external"]


class RepoMeta(BaseModel):
    repoName: str
    branch: str
    headSha: str
    generatedAt: str
    languages: list[str]
    totalFiles: int = Field(ge=0)
    totalLoc: int = Field(ge=0)
    mode: Literal["static-demo", "live-local"] = "static-demo"


class ClusterNode(BaseModel):
    id: str
    label: str
    path: str
    x: float
    y: float
    radius: float = Field(ge=0)
    role: ClusterRole
    color: str
    hasAlert: bool = False


class GraphNode(BaseModel):
    id: str
    path: str
    label: str
    clusterId: str
    language: NodeLanguage
    sha256: str | None = None
    loc: int = Field(ge=0)
    complexity: float = Field(ge=0)
    churn30d: int = Field(ge=0)
    isHub: bool
    isEntryPoint: bool = False
    inCycle: bool = False
    role: NodeRole
    x: float
    y: float
    exports: list[str] = Field(default_factory=list)


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    kind: Literal["import", "dynamic-import", "co-change"]
    weight: float = Field(default=1.0, ge=0)
    isCircular: bool = False
    symbols: list[str] = Field(default_factory=list)


class CommitEntry(BaseModel):
    sha: str
    shortSha: str
    message: str
    author: str
    timestamp: str
    relativeTime: str | None = None
    insertions: int = Field(default=0, ge=0)
    deletions: int = Field(default=0, ge=0)
    filesChanged: list[str]


class NodeSummary(BaseModel):
    summary: str
    riskNote: str
    model: str
    cachedAt: str | None = None


class GalaxyGraph(BaseModel):
    version: Literal["1.0.0"] = "1.0.0"
    meta: RepoMeta
    clusters: list[ClusterNode]
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    commits: list[CommitEntry]
    summaries: dict[str, NodeSummary] = Field(default_factory=dict)


class AnalyzeRequest(BaseModel):
    repoPath: str
    maxCommits: int = Field(default=50, ge=1, le=500)


class SummarizeRequest(BaseModel):
    repoPath: str
    filePath: str
    sha256: str | None = None
    callers: list[str] = Field(default_factory=list)
    callees: list[str] = Field(default_factory=list)
