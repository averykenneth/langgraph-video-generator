import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ScriptSchema, type Script, type Topic } from "../pipeline/types.js";
import { renderSfxLibraryForPrompt } from "../pipeline/sfx-library.js";
import { renderVideoLibraryForPrompt } from "../pipeline/video-library.js";
import { renderSourceImageLibraryForPrompt } from "../pipeline/source-image-library.js";
import { renderSongsLibraryForPrompt } from "../pipeline/songs-library.js";
import type { AssetUsage } from "../pipeline/asset-usage.js";
import { AVIATION_STYLE_GUIDE } from "./anthropic.js";

const DEBUG_DIR = process.env.CLAUDE_DEBUG_DIR ?? "debug/claude";
const MODEL = process.env.OPENAI_MODEL ?? "gpt-5";
const REASONING_EFFORT = process.env.OPENAI_REASONING_EFFORT ?? "medium";
const API_BASE = process.env.OPENAI_API_BASE ?? "https://api.openai.com/v1";

const SYSTEM_INSTRUCTIONS = `You are a senior aviation content director writing scripts for code-rendered short-form videos. Your output feeds a deterministic Remotion renderer. Scene timings must be consistent and sum to the requested duration. Accuracy over flair.

Respond with ONLY a single JSON object matching the schema the user describes. No markdown, no prose, no explanation outside the JSON.`;

function buildUserPrompt(topic: Topic, usage?: AssetUsage, brief?: string): string {
  const assets = topic.assets
    ? `Available assets:
${topic.assets.simulator_frequency ? `- simulator frequency: ${topic.assets.simulator_frequency}\n` : ""}${topic.assets.chart ? `- chart: ${topic.assets.chart}\n` : ""}`
    : "";

  const briefSection = brief
    ? `## CREATOR BRIEF (verbatim — treat as primary creative direction; topics.yaml is the structural spec, this is the voice / hook / beat plan)

${brief.trim()}

---

`
    : "";

  return `${AVIATION_STYLE_GUIDE}

---

${briefSection}## SFX LIBRARY (actual samples you have on disk — use these exact properties to place cues)

${renderSfxLibraryForPrompt()}

---

## VIDEO LIBRARY (local b-roll / footage — pick by exact \`id\` for local_video scenes)

${renderVideoLibraryForPrompt(usage)}

---

## SOURCE IMAGE LIBRARY (local reference images — pick by exact \`id\` for local_image scenes and for thumbnail_image_id)

${renderSourceImageLibraryForPrompt(usage)}

---

## MUSIC LIBRARY (local songs — pick ONE for the music bed via the \`music\` field)

${renderSongsLibraryForPrompt()}

---

## MUSIC SELECTION POLICY

Always set the \`music\` field. Pick the song whose vibe and energy best matches the topic's emotional arc — match \`mood\`, not just genre. Hard rules:
- The music sits UNDER narration. Voice must always be the loudest element.
- Prefer instrumental tracks (\`lyrics: no\`) when narration is dense or technical.
- If you choose a track with \`lyrics: YES\`, you MUST set \`gain_db\` to -28 or lower so lyrics don't compete with the voiceover.
- For instrumentals, you can omit \`gain_db\` to use the song's default (typically -22 dB).
- Use fades for polish: default \`fade_in_ms: 800\`, \`fade_out_ms: 1500\`. Override only if the topic needs a hard slam-in.
- Match TikTok-vs-YouTube intent: phonk/edgy = TikTok; cinematic/orchestral or lo-fi = both.

---

## ASSET REUSE POLICY (HARD RULES — the channel looks repetitive when these are violated)

Each asset entry includes a \`Used: N times\` line. The library above is sorted with \`Used: 0\` (UNUSED) first.

1. **Unused first.** If any UNUSED asset in the library plausibly fits a scene's narration, you MUST pick it over a previously-used asset. "Plausibly fits" = the asset's category, tags, \`use_for\` / \`best_for\`, or description align with what the scene depicts. Do not skip an unused asset just because a used asset feels marginally better — variety matters more than a 5% better fit.
2. **No within-script repeats.** Each \`local_video\` id and each \`local_image\` id may appear AT MOST ONCE across all scenes of this script. Use the thumbnail_image_id slot for an image you don't otherwise reuse in a scene.
3. **Reuse only as a last resort.** Repeating an asset that's already \`Used: N≥1\` is allowed ONLY when no unused asset in the library plausibly fits. If you reuse, prefer the lowest-count one.
4. **Avoid OVERUSED.** Assets flagged \`OVERUSED\` (Used ≥3) are off-limits unless literally nothing else fits. If you pick one, you are asserting that every unused asset in the library is wrong for the scene.

The renderer logs your picks against the usage file after every run; recurring reuse will be flagged and the script regenerated.

---

Write the full script for this video.

slug: ${topic.slug}
title: ${topic.title}
angle: ${topic.angle}
audience: ${topic.audience}
platform: ${topic.platform}
duration_seconds: ${topic.duration_seconds}

Key points to cover (in order if sensible):
${topic.key_points.map((p) => `- ${p}`).join("\n")}

${assets}

Required JSON schema (emit EXACTLY these fields, no extras):
{
  "slug": "string — echo topic.slug",
  "title": "string — <= 60 chars, final on-screen title",
  "hook": "string — the contrarian/stakes opener that lands in the first 3 seconds; equals scenes[0].narration verbatim",
  "scenes": [
    {
      "id": "kebab-case-id",
      "narration": "string — exact TTS words, no stage directions",
      "start_seconds": number,
      "end_seconds": number,
      "visual": one of:
        { "kind": "local_video", "id": "<exact id from VIDEO LIBRARY>" }
        { "kind": "local_image", "id": "<exact id from SOURCE IMAGE LIBRARY>" }
        { "kind": "simulator", "frequency": "optional string" }
        { "kind": "chart", "chart_id": "string" },
      "transition_in": "cut|fade|whoosh|whip|flash" (optional; omit for hard cut),
      "zoom": { "from": number, "to": number, "focal": [xPct, yPct] } (optional),
      "emphasis_words": ["1-3 lowercase words from this scene's narration"] (optional but strongly recommended),
      "sfx": [ { "at_ms": number, "kind": "<one of the SFX library ids above>" } ] (optional),
      "text_overlay": { "text": "string (use \\n for line breaks)", "style": "title|callout" } (optional; see style guide)
    }
  ],
  "full_narration": "string — all scene narrations joined by single spaces",
  "youtube": { "title": "string", "description": "string", "tags": ["3-15 tags"] },
  "tiktok": { "caption": "string", "hashtags": ["3-5 hashtags"] },
  "thumbnail_image_id": "string — exact id from SOURCE IMAGE LIBRARY",
  "music": {
    "song_id": "string — exact id from MUSIC LIBRARY",
    "gain_db": number (optional, range -40..0; defaults to song's default_gain_db; lower = quieter under voice),
    "fade_in_ms": number (optional, default 800),
    "fade_out_ms": number (optional, default 1500),
    "rationale": "one-sentence reason this song fits the topic"
  },
  "music_suggestions": [
    { "query": "string <= 50 chars", "vibe": "3-6 words", "platform": "tiktok|youtube|both", "rationale": "one sentence" },
    { ... },
    { ... }
  ]
}

Hard constraints:
- scenes[0].start_seconds MUST equal 0.
- scenes[last].end_seconds MUST equal ${topic.duration_seconds}.
- Each scene's end_seconds MUST equal the next scene's start_seconds.
- full_narration MUST equal the scene narrations joined by single spaces (exactly).
- music_suggestions MUST have exactly 3 entries, meaningfully different.
- music.song_id MUST exactly match an id from the MUSIC LIBRARY above (not a music_suggestions query).
- HOOK: scenes[0] MUST be the hook (0-3s contrarian/stakes opener) and MUST include a "boom" or "flash" SFX, emphasis_words, and a text_overlay with style "title".
- CTA: scenes[last] MUST contain an explicit call-to-action verb (comment / follow / subscribe / save / share / watch-next) inside its narration AND a text_overlay with style "title" reinforcing the takeaway or the CTA verb. Banned closers: "thanks for watching", "hope this helped", "see you next time".
- The hook → retention → CTA arc MUST be visible in the scene order; do not pad the final scene with new teaching content.

Emit a single JSON object only.`;
}

type ChatResponse = {
  choices?: { message?: { content?: string } }[];
  error?: { message?: string };
};

export async function callOpenAI(
  system: string,
  user: string,
  opts: { model?: string; responseFormat?: "json_object" | "text" } = {},
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set.");
  }
  const model = opts.model ?? MODEL;
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
  if ((opts.responseFormat ?? "json_object") === "json_object") {
    body.response_format = { type: "json_object" };
  }
  const res = await fetch(`${API_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`OpenAI ${res.status}: ${errBody.slice(0, 800)}`);
  }
  const payload = (await res.json()) as ChatResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.length === 0) {
    throw new Error(`OpenAI returned no content: ${JSON.stringify(payload).slice(0, 300)}`);
  }
  return content;
}

// JSON-only convenience: calls the model, parses, validates against a Zod
// schema. One retry on schema mismatch. Used by the agent reasoning nodes.
export async function callOpenAIJson<T>(
  system: string,
  user: string,
  schema: { parse(input: unknown): T },
  opts: { model?: string; maxAttempts?: number } = {},
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 2;
  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const raw = await callOpenAI(system, user, { model: opts.model });
      return schema.parse(JSON.parse(raw));
    } catch (err) {
      lastErr = err as Error;
    }
  }
  throw new Error(
    `callOpenAIJson failed after ${maxAttempts} attempts: ${lastErr?.message}`,
  );
}

async function writeDebugLog(
  topic: Topic,
  attempt: number,
  rawResponse: string | null,
  parsed: unknown,
  error: Error | null,
): Promise<void> {
  try {
    await mkdir(DEBUG_DIR, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const path = join(DEBUG_DIR, `${topic.slug}-openai-${ts}.json`);
    const payload = {
      timestamp: new Date().toISOString(),
      topic,
      provider: "openai",
      model: MODEL,
      attempt,
      raw_response: rawResponse,
      extracted_script: parsed,
      error: error ? { message: error.message, stack: error.stack } : null,
    };
    await writeFile(path, JSON.stringify(payload, null, 2));
    console.log(`[openai] debug log: ${path}`);
  } catch (writeErr) {
    console.warn(`[openai] could not write debug log: ${(writeErr as Error).message}`);
  }
}

export async function generateScript(
  topic: Topic,
  usage?: AssetUsage,
  brief?: string,
): Promise<Script> {
  const user = buildUserPrompt(topic, usage, brief);
  const maxAttempts = 2;
  let lastError: Error | null = null;
  let lastRaw: string | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const t0 = Date.now();
    console.log(`[openai] requesting ${MODEL} (attempt ${attempt}/${maxAttempts})...`);
    try {
      const rawResponse = await callOpenAI(SYSTEM_INSTRUCTIONS, user);
      lastRaw = rawResponse;
      const parsed = JSON.parse(rawResponse);
      const validated = ScriptSchema.parse(parsed);
      console.log(`[openai] ${MODEL} returned script in ${Date.now() - t0}ms`);
      await writeDebugLog(topic, attempt, rawResponse, validated, null);
      return validated;
    } catch (err) {
      lastError = err as Error;
      console.warn(`[openai] attempt ${attempt}/${maxAttempts} failed: ${lastError.message}`);
    }
  }

  await writeDebugLog(topic, maxAttempts, lastRaw, null, lastError);
  throw new Error(
    `generateScript (openai) failed after ${maxAttempts} attempts. Last error: ${lastError?.message}. See debug log in ${DEBUG_DIR}.`,
  );
}
