export type ClusterRole =
  | "core"
  | "api"
  | "worker"
  | "data"
  | "auth"
  | "ui"
  | "config"
  | "test"
  | "other";

export type NodeLanguage = "typescript" | "javascript" | "python" | "json" | "other";

export type NodeRole = "module" | "hub" | "data" | "alert" | "external";

export type EdgeKind = "import" | "dynamic-import" | "co-change";

export interface RepoMeta {
  repoName: string;
  branch: string;
  headSha: string;
  generatedAt: string;
  languages: string[];
  totalFiles: number;
  totalLoc: number;
  mode: "static-demo" | "live-local";
}

export interface ClusterNode {
  id: string;
  label: string;
  path: string;
  x: number;
  y: number;
  radius: number;
  role: ClusterRole;
  color: string;
  hasAlert?: boolean;
}

export interface GraphNode {
  id: string;
  path: string;
  label: string;
  clusterId: string;
  language: NodeLanguage;
  sha256?: string;
  loc: number;
  complexity: number;
  churn30d: number;
  isHub: boolean;
  isEntryPoint?: boolean;
  inCycle?: boolean;
  role: NodeRole;
  x: number;
  y: number;
  exports?: string[];
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  weight?: number;
  isCircular?: boolean;
  symbols?: string[];
}

export interface CommitEntry {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  timestamp: string;
  relativeTime?: string;
  insertions?: number;
  deletions?: number;
  filesChanged: string[];
}

export interface NodeSummary {
  summary: string;
  riskNote: string;
  model: string;
  cachedAt?: string;
}

export interface GalaxyGraph {
  version: "1.0.0";
  meta: RepoMeta;
  clusters: ClusterNode[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  commits: CommitEntry[];
  summaries: Record<string, NodeSummary>;
}

export interface BlastRadiusHit {
  nodeId: string;
  hop: number;
  direction: "downstream" | "upstream";
}
