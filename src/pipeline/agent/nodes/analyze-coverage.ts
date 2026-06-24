import { bucketizeUsage } from "../../asset-usage.js";
import { VIDEO_LIBRARY } from "../../video-library.js";
import { SOURCE_IMAGE_LIBRARY } from "../../source-image-library.js";
import { callOpenAIJson } from "../../../providers/openai.js";
import { emit } from "../streaming.js";
import {
  COVERAGE_ANALYSIS_SYSTEM,
  CoverageGapSchema,
  buildCoverageUserPrompt,
} from "../prompts.js";
import type { PipelineStateType } from "../state.js";

const AGENT_MODEL = process.env.OPENAI_AGENT_MODEL ?? "gpt-5-mini";

export async function analyzeCoverageNode(
  state: PipelineStateType,
): Promise<Partial<PipelineStateType>> {
  if (!state.topic || !state.usage) {
    throw new Error("analyze_coverage: topic and usage must be loaded first");
  }

  const videoIds = VIDEO_LIBRARY.map((v) => v.id);
  const imageIds = SOURCE_IMAGE_LIBRARY.map((i) => i.id);
  const videoBuckets = bucketizeUsage(state.usage, "videos", videoIds);
  const imageBuckets = bucketizeUsage(state.usage, "images", imageIds);

  // Show unused first, then light. Cap inside the prompt builder.
  const videoCandidates = [
    ...videoBuckets.unused.map((id) => VIDEO_LIBRARY.find((v) => v.id === id)!),
    ...videoBuckets.light.map((id) => VIDEO_LIBRARY.find((v) => v.id === id)!),
  ];
  const imageCandidates = [
    ...imageBuckets.unused.map((id) => SOURCE_IMAGE_LIBRARY.find((i) => i.id === id)!),
    ...imageBuckets.light.map((id) => SOURCE_IMAGE_LIBRARY.find((i) => i.id === id)!),
  ];

  const prompt = buildCoverageUserPrompt({
    topic: state.topic,
    videoBuckets,
    imageBuckets,
    videoCandidates,
    imageCandidates,
    previousFetchAttempts: state.fetchAttempts,
  });

  const gap = await callOpenAIJson(
    COVERAGE_ANALYSIS_SYSTEM,
    prompt,
    CoverageGapSchema,
    { model: AGENT_MODEL },
  );

  const event = emit({
    node: "analyze_coverage",
    level: "thinking",
    message: gap.rationale,
  });

  return { gap, status: [event] };
}
