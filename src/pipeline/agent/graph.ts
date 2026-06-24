import { END, START, StateGraph } from "@langchain/langgraph";
import { PipelineState, type PipelineStateType } from "./state.js";
import { loadTopicNode } from "./nodes/load-topic.js";
import { analyzeCoverageNode } from "./nodes/analyze-coverage.js";
import { fetchAssetsNode } from "./nodes/fetch-assets.js";
import { generateScriptNode } from "./nodes/generate-script.js";
import { synthesizeVoiceNode } from "./nodes/synthesize-voice.js";
import { finalizeNode } from "./nodes/finalize.js";

const MAX_FETCH_ATTEMPTS = Number(process.env.AGENT_MAX_FETCH_ATTEMPTS ?? "2");

// Routing after analyze_coverage:
//   sufficient   → straight to generate_script
//   gap + budget → fetch + recheck
//   gap + spent  → warn (via fetch_assets' own logging) and proceed
function routeAfterAnalyze(state: PipelineStateType): "fetch_assets" | "generate_script" {
  if (state.gap?.sufficient) return "generate_script";
  if (state.fetchAttempts >= MAX_FETCH_ATTEMPTS) return "generate_script";
  if (!state.gap?.missing_queries || state.gap.missing_queries.length === 0) {
    return "generate_script";
  }
  return "fetch_assets";
}

function routeAfterScript(state: PipelineStateType): "synthesize_voice" | "finalize" {
  return state.skipVoice ? "finalize" : "synthesize_voice";
}

export function buildGenerateGraph() {
  const graph = new StateGraph(PipelineState)
    .addNode("load_topic", loadTopicNode)
    .addNode("analyze_coverage", analyzeCoverageNode)
    .addNode("fetch_assets", fetchAssetsNode)
    .addNode("generate_script", generateScriptNode)
    .addNode("synthesize_voice", synthesizeVoiceNode)
    .addNode("finalize", finalizeNode)
    .addEdge(START, "load_topic")
    .addEdge("load_topic", "analyze_coverage")
    .addConditionalEdges("analyze_coverage", routeAfterAnalyze, {
      fetch_assets: "fetch_assets",
      generate_script: "generate_script",
    })
    .addEdge("fetch_assets", "analyze_coverage")
    .addConditionalEdges("generate_script", routeAfterScript, {
      synthesize_voice: "synthesize_voice",
      finalize: "finalize",
    })
    .addEdge("synthesize_voice", "finalize")
    .addEdge("finalize", END);

  return graph.compile();
}
