import { z } from "zod";
import type { Topic } from "../types.js";
import type { VideoEntry } from "../video-library.js";
import type { SourceImageEntry } from "../source-image-library.js";

export const COVERAGE_ANALYSIS_SYSTEM = `You are an asset coverage analyst for an aviation video pipeline.

Your job: given a topic and the unused/lightly-used assets currently in the local library, decide whether the script generator has enough visually-varied material to cover the topic without overusing the same clips. If gaps exist, name 1-3 short Pexels-style search queries that would fill them.

Hard rules:
- Reusing 1-2 lightly-used assets is fine; relying on overused (>=3 uses) assets is NOT fine — count those as missing.
- Each scene should be able to draw on a distinct visual. Roughly: a 60s short needs ~8 candidate videos/images covering the topic; longer = more.
- Search queries should be short (2-4 words), concrete, and matching the visual you want (e.g. "atc tower communication", "cessna cockpit dusk"). No quotation marks. No aviation jargon a stock librarian wouldn't index ("VOR receiver close-up" is fine; "MDA on approach plate" is not — say "approach plate" instead).
- If the library is already sufficient, return missing_queries: [] and sufficient: true. Don't invent fetches.

Respond with ONLY a single JSON object matching the schema. No prose, no markdown.`;

export const CoverageGapSchema = z.object({
  sufficient: z.boolean(),
  missing_queries: z.array(z.string().min(2).max(60)).max(3),
  rationale: z.string().min(5).max(280),
});
export type CoverageGapOutput = z.infer<typeof CoverageGapSchema>;

function summarizeVideo(v: VideoEntry): string {
  const tags = v.tags.slice(0, 5).join(", ");
  return `- ${v.id} | ${v.category} | aviation_relevance:${v.aviation_relevance} | tags: ${tags || "(none)"}`;
}

function summarizeImage(i: SourceImageEntry): string {
  const tags = i.tags.slice(0, 5).join(", ");
  return `- ${i.id} | ${i.category}/${i.type} | topic:${i.aviation_topic} | tags: ${tags || "(none)"}`;
}

export function buildCoverageUserPrompt(args: {
  topic: Topic;
  videoBuckets: { unused: string[]; light: string[]; overused: string[] };
  imageBuckets: { unused: string[]; light: string[]; overused: string[] };
  videoCandidates: readonly VideoEntry[];
  imageCandidates: readonly SourceImageEntry[];
  previousFetchAttempts: number;
}): string {
  const { topic, videoBuckets, imageBuckets, videoCandidates, imageCandidates, previousFetchAttempts } = args;

  // Cap candidate previews to keep the prompt small. Show unused first, then light.
  const vSlice = videoCandidates.slice(0, 20).map(summarizeVideo).join("\n");
  const iSlice = imageCandidates.slice(0, 20).map(summarizeImage).join("\n");

  const attemptNote = previousFetchAttempts > 0
    ? `\nNOTE: ${previousFetchAttempts} fetch attempt(s) already ran this session. Be conservative — only request more if a real gap remains.`
    : "";

  return `## TOPIC
slug: ${topic.slug}
title: ${topic.title}
angle: ${topic.angle}
audience: ${topic.audience}
duration_seconds: ${topic.duration_seconds}
platform: ${topic.platform}

key_points:
${topic.key_points.map((k) => `- ${k}`).join("\n")}

## ASSET COVERAGE COUNTS (in current library)
videos: unused=${videoBuckets.unused.length}, light(1-2 uses)=${videoBuckets.light.length}, overused(>=3)=${videoBuckets.overused.length}
images: unused=${imageBuckets.unused.length}, light(1-2 uses)=${imageBuckets.light.length}, overused(>=3)=${imageBuckets.overused.length}

## UNUSED / LIGHT VIDEO CANDIDATES (up to 20)
${vSlice || "(none)"}

## UNUSED / LIGHT IMAGE CANDIDATES (up to 20)
${iSlice || "(none)"}${attemptNote}

## OUTPUT SCHEMA (return EXACTLY this shape)
{
  "sufficient": boolean,
  "missing_queries": ["short search term", ...],   // 0-3 items
  "rationale": "one sentence explaining the decision (shown to the operator)"
}`;
}
