import {
  generateVoice,
  persistScript,
  retimeScenesToSpeechMarks,
} from "../../generate.js";
import { Timer } from "../../timing.js";
import { emit } from "../streaming.js";
import type { PipelineStateType } from "../state.js";

export async function synthesizeVoiceNode(
  state: PipelineStateType,
): Promise<Partial<PipelineStateType>> {
  if (!state.script) throw new Error("synthesize_voice: script missing");

  // Each invocation gets its own timer; the node-level timing log is OK
  // because synthesis is by far the longest step.
  const timer = new Timer(`voice-${state.script.slug}`);
  const { marks, durationSeconds } = await generateVoice(state.script, timer);
  const retimed = retimeScenesToSpeechMarks(state.script, marks, durationSeconds);
  await persistScript(retimed);

  const estimated = state.script.scenes.at(-1)?.end_seconds ?? 0;
  const event = emit({
    node: "synthesize_voice",
    level: "info",
    message: `voice ${durationSeconds.toFixed(1)}s (LLM estimated ${estimated.toFixed(1)}s); scenes retimed to speech marks`,
  });

  return {
    script: retimed,
    voiceDurationSeconds: durationSeconds,
    speechMarks: marks,
    status: [event],
  };
}
