import { Annotation } from "@langchain/langgraph";
import type { Script, SpeechMark, Topic } from "../types.js";
import type { AssetUsage } from "../asset-usage.js";

export type CoverageGap = {
  sufficient: boolean;
  missing_queries: string[];
  rationale: string;
};

export type StatusEvent = {
  node: string;
  level: "info" | "thinking" | "warn";
  message: string;
};

// Channels with no `reducer` use a LastValue channel: the latest write wins.
// `status` uses a concat reducer so every node's emitted messages accumulate
// into a final run transcript (handy for the closing summary).
export const PipelineState = Annotation.Root({
  // Inputs (set once at graph start).
  topicSlug: Annotation<string>,
  brief: Annotation<string | undefined>,
  skipVoice: Annotation<boolean>,

  // Loaded once, mutated as we fetch.
  topic: Annotation<Topic | null>,
  usage: Annotation<AssetUsage | null>,

  // Coverage analysis output.
  gap: Annotation<CoverageGap | null>,
  fetchAttempts: Annotation<number>({
    reducer: (_left: number, right: number) => right,
    default: () => 0,
  }),

  // Downstream artifacts.
  script: Annotation<Script | null>,
  voiceDurationSeconds: Annotation<number | null>,
  speechMarks: Annotation<SpeechMark[] | null>,

  // Streamed messages — also accumulated for the closing summary.
  status: Annotation<StatusEvent[]>({
    reducer: (left: StatusEvent[], right: StatusEvent[]) => [...left, ...right],
    default: () => [],
  }),
});

export type PipelineStateType = typeof PipelineState.State;
