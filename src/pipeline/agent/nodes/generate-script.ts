import { generateScript } from "../../../providers/openai.js";
import { resolveLocalReferences, persistScript } from "../../generate.js";
import {
  incrementUsageForScript,
  loadAssetUsage,
  saveAssetUsage,
} from "../../asset-usage.js";
import { findSongById } from "../../songs-library.js";
import { emit } from "../streaming.js";
import type { PipelineStateType } from "../state.js";

export async function generateScriptNode(
  state: PipelineStateType,
): Promise<Partial<PipelineStateType>> {
  if (!state.topic) throw new Error("generate_script: topic missing");

  // Reload usage in case fetch_assets happened (cataloguer is a subprocess
  // and could have done nothing of consequence for usage, but stay safe).
  const usage = state.usage ?? loadAssetUsage();

  const raw = await generateScript(state.topic, usage, state.brief);
  const { script, errors } = resolveLocalReferences(raw);
  if (errors.length > 0) {
    const detail = errors.slice(0, 5).join("; ");
    throw new Error(
      `Script references unknown local asset(s): ${detail}. Add the missing assets and rerun.`,
    );
  }

  await persistScript(script);
  incrementUsageForScript(usage, script);
  await saveAssetUsage(usage);

  const words = script.full_narration.split(/\s+/).length;
  const visualMix = new Map<string, number>();
  for (const s of script.scenes) {
    visualMix.set(s.visual.kind, (visualMix.get(s.visual.kind) ?? 0) + 1);
  }
  const mix = [...visualMix.entries()].map(([k, n]) => `${k}:${n}`).join(", ");

  const event = emit({
    node: "generate_script",
    level: "info",
    message: `${script.scenes.length} scenes, ${words} words — visuals: ${mix}`,
  });

  const events = [event];
  if (script.music) {
    const song = findSongById(script.music.song_id);
    const gain = script.music.gain_db ?? song?.default_gain_db ?? -22;
    events.push(
      emit({
        node: "generate_script",
        level: "info",
        message: `music bed → "${script.music.song_id}" @ ${gain} dB`,
      }),
    );
  }

  return { script, usage, status: events };
}
