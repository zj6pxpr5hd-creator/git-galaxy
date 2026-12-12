import { GalaxyCanvas } from "./components/GalaxyCanvas";
import { InspectorDrawer } from "./components/InspectorDrawer";
import { SignalsHud } from "./components/SignalsHud";
import { TimelineScrubber } from "./components/TimelineScrubber";
import { TopHud } from "./components/TopHud";
import { useGalaxyView } from "./hooks/useGalaxyView";
import { useRepositoryGraph } from "./hooks/useRepositoryGraph";

export function App() {
  const repository = useRepositoryGraph();
  const view = useGalaxyView(
    repository.graph,
    repository.initialNodeId,
    repository.activeDemoId
  );

  if (repository.error) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-obsidian font-mono text-sm text-rose-400">
        {repository.error}
      </div>
    );
  }

  if (!repository.graph) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-obsidian font-mono text-sm text-sky-400">
        Initializing Aether Observatory...
      </div>
    );
  }

  const graph = repository.graph;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-obsidian">
      <GalaxyCanvas
        data={graph}
        selectedNodeId={view.selectedNodeId}
        hopByNode={view.blast.hopByNode}
        activeEdgeIds={view.blast.activeEdgeIds}
        isolated={view.isolated}
        searchQuery={view.searchQuery}
        churnMode={view.churnMode}
        highlightedFiles={view.highlightedFiles}
        resetSignal={view.resetSignal}
        onSelectNode={view.selectNode}
      />

      <TopHud
        meta={graph.meta}
        demos={repository.snapshots}
        activeDemoId={repository.activeDemoId}
        onSelectDemo={repository.selectRepository}
        onAnalyzeRepo={repository.analyzeRepository}
        searchQuery={view.searchQuery}
        onSearchChange={view.setSearchQuery}
        churnMode={view.churnMode}
        onToggleChurnMode={view.toggleChurnMode}
        onResetGalaxy={view.reset}
      />

      <InspectorDrawer
        node={view.selectedNode}
        summary={view.selectedNode ? graph.summaries[view.selectedNode.id] : undefined}
        blastHits={view.blast.hits}
        isolated={view.isolated}
        onToggleIsolate={view.toggleIsolated}
        onSelectNode={view.selectNode}
        onClose={() => view.selectNode(null)}
      />

      <TimelineScrubber
        commits={graph.commits}
        activeIndex={view.commitIndex}
        isPlaying={view.isPlaying}
        onSelectIndex={view.selectCommit}
        onTogglePlay={view.togglePlayback}
      />

      <SignalsHud
        graph={graph}
        selectedNodeId={view.selectedNodeId}
        onSelectNode={view.selectNode}
      />
    </main>
  );
}

export default App;
