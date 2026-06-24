import { printMusicSuggestions, reportLocalAssetUsage } from "../../generate.js";
import { emit } from "../streaming.js";
import type { PipelineStateType } from "../state.js";

export async function finalizeNode(
  state: PipelineStateType,
): Promise<Partial<PipelineStateType>> {
  if (!state.script) throw new Error("finalize: script missing");

  // These two helpers print to stdout — fine; they're informational and the
  // operator wants to see them at the end of a run alongside the streamed
  // status messages.
  reportLocalAssetUsage(state.script);
  printMusicSuggestions(state.script);

  const event = emit({
    node: "finalize",
    level: "info",
    message: "script.json + asset-usage.json updated. Review via: npm run studio",
  });
  return { status: [event] };
}
