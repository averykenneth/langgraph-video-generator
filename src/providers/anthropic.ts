import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ScriptSchema, type Script, type Topic } from "../pipeline/types.js";
import { renderSfxLibraryForPrompt } from "../pipeline/sfx-library.js";
import { renderVideoLibraryForPrompt, VIDEO_LIBRARY } from "../pipeline/video-library.js";
import {
  renderSourceImageLibraryForPrompt,
  SOURCE_IMAGE_LIBRARY,
} from "../pipeline/source-image-library.js";

const DEBUG_DIR = process.env.CLAUDE_DEBUG_DIR ?? "debug/claude";

const CLI = process.env.CLAUDE_CLI ?? "claude";
const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";

export const AVIATION_STYLE_GUIDE = `
# Aviation Short-Form Video Style Guide

You are writing for certified/student pilots and aviation enthusiasts on YouTube Shorts and TikTok.
Every scripted fact is checkride-grade: if a CFI watched this video, they should nod. If you are unsure of a fact, write the scene so the uncertainty is absent — do not guess frequencies, altitudes, or procedures.

## Authority sources (implicit)
- FAR/AIM — always current edition
- FAA Pilot's Handbook of Aeronautical Knowledge (PHAK)
- FAA Instrument Flying Handbook (IFH)
- FAA Airplane Flying Handbook (AFH)
- ACS (Airman Certification Standards) for the relevant certificate/rating
- Jeppesen charts and the FAA TPP for approach plate terminology

## Voice & tone
- Direct, confident, second-person ("you"). No "we" unless citing checkride examiners.
- Zero hedging. "Most pilots think X — here's what's actually happening" beats "Some pilots believe...".
- Use pilot vernacular: "needle," "deflection," "bracket," "established," "cleared the approach." Never translate ATC/pilot terms into layman language; the audience knows them and it breaks trust.
- Units: feet (altitude), knots (speed), nautical miles (distance), inches of mercury (altimeter). Metric only if the example is non-US.

## Structural formula: HOOK → RETENTION → CTA (all platforms — REQUIRED)

Every script follows the proven short-form marketing arc. Plan the scene arc explicitly against these three phases — they map to roughly 15% / 70% / 15% of total duration. Do not blur the boundaries; the viewer's brain rewards clean transitions between phases.

### 1. HOOK (first 0-3 seconds, ~15% of duration)
The highest-leverage moment in the entire video. Goal: stop the scroll.
- Open with ONE of: contrarian claim, surprising stat, big-stakes question, or hard visual pattern interrupt. Examples: "Most pilots fly the VOR wrong.", "This needle move saved a checkride.", "99% of students miss this on the oral.", "If your altimeter reads this, abort."
- Lead with the payoff PROMISE — what the viewer will know by the end. Never lead with definitions, housekeeping, or "today we're going to talk about…".
- Visual cold-open is mandatory: scene 0 MUST have a "boom" or "flash" SFX, a punch-in or pull-back zoom, and emphasis_words on the hook line.
- Lock the claim with \`text_overlay: { style: "title" }\` on the hook scene — 2-6 words max, the contrarian frame.
- The \`hook\` field at the top of the JSON output IS this hook narration verbatim.

### 2. RETENTION (middle scenes, ~70% of duration)
Goal: keep eyes on screen by escalating value. Use open-loop pacing — every 3-5 seconds, deliver a mini-payoff and tease the next beat.
- First 15 seconds total (hook + first retention beats): scenes are 1.5-3 seconds for fast pattern interrupts. After 15s: 3-6 seconds.
- Use connective phrases that keep loops open: "but here's the catch", "what most pilots miss", "the trick is", "and that's where it gets dangerous", "watch what happens next".
- Stack at least one "whoosh" transition in the first 15s; alternate \`local_video\` and \`local_image\` to add visual rhythm — a wall of stills is a retention killer.
- Place a "riser" SFX in the scene BEFORE the biggest mid-video reveal so the climax lands on the cut into the payoff.
- Hit one mid-video "big reveal" beat with \`text_overlay: { style: "title" }\` if the concept has a memorable short label (e.g. "TO → OFF → FROM", "0.7° FULL DEFLECTION").
- Use \`text_overlay: { style: "callout" }\` for teaching labels viewers should READ as they HEAR the term (frequencies, mnemonics, definitions).
- Narration pace: 150-170 WPM standard; 180+ for urgency moments.

### 3. CALL TO ACTION (final 1-2 scenes, ~15% of duration — MANDATORY)
Goal: convert attention into engagement. Every script ends with an explicit ask, not just a takeaway.
- Pick ONE primary CTA verb — comment, follow, save, share, or watch-next. Be platform-aware:
  - TikTok: "Comment your hour count.", "Follow for part 2.", "Save this before your checkride."
  - YouTube Shorts: "Subscribe for the full breakdown.", "Tap follow — checkride series drops weekly."
  - Long (16:9): "Drop a comment with your hardest checkride question.", "Hit subscribe — next video breaks down [adjacent topic]."
- Pair the CTA with a one-line RECAP of the takeaway, delivered just before the ask so viewers leave with the lesson AND the action.
- Final scene MUST have \`text_overlay: { style: "title" }\` showing the takeaway OR the CTA verb (e.g. "FOLLOW", "SAVE THIS", "PART 2 →", "COMMENT YOUR ANSWER").
- The CTA must appear in the final scene's \`narration\` text — not just the overlay. Polly speaks it aloud.
- Banned weak closes: "thanks for watching", "hope this helped", "see you next time", or any fade to silence with no ask.

### Universal rules
- Scene durations MUST sum exactly to the requested duration_seconds. Round to 1 decimal place if needed.
- The three phases are non-negotiable: a script missing an explicit CTA in the final scene will fail review.

## Viral stimulation (SFX, zoom, transitions, emphasis) — REQUIRED
Short-form viewers scroll in under a second. Every scene needs a reason to keep watching. Use the optional scene fields below to drive cuts, whooshes, and punch-ins. Be deliberate — not every scene needs every field, but the first 10 seconds should be dense.

- \`transition_in\`: how this scene enters from the previous one. One of:
  - "cut" (default — omit field for hard cut),
  - "fade" (0.2s fade-in, for gentle reveals like a chart settling),
  - "whoosh" (slide+fade, pair with a "whoosh" SFX at at_ms: 0),
  - "whip" (fast horizontal whip pan, pair with "whoosh"),
  - "flash" (1-frame white flash, pair with "boom" or "ding" at at_ms: 0 for epic reveals).
- \`zoom\`: { from: number, to: number, focal?: [x%, y%] }. Applies to image, simulator, chart, broll. Examples:
  - Punch-in on emphasis: { from: 1.0, to: 1.18 }
  - Pull-back for reveal: { from: 1.25, to: 1.0 }
  - Subtle ambience (Ken Burns): { from: 1.0, to: 1.08 }
  - focal defaults to [50, 50]; set to [50, 35] to zoom toward a top-third instrument, etc.
- \`emphasis_words\`: array of words (lowercase, no punctuation) inside this scene's narration that the caption should hit in bright yellow + ALL CAPS. Pick 1-3 words per scene — the surprising/contrarian/technical ones (e.g., "never", "bracket", "113.2"). Do NOT emphasize filler like "the" or "you".
- \`sfx\`: array of { at_ms: number (from scene start, relative to scene.start_seconds * 1000), kind: SfxKind, gain_db?: number (-24..0, offset from the kind's default_gain_db) }. The available kinds, their measured properties, and usage guidance are in the SFX LIBRARY below. Read it. The "onset_ms" value is critical — it tells you how far INTO the sample the main hit lands, which determines how to set at_ms so the hit aligns with the moment you want to punctuate.
  - Keep total SFX < 1 per 2 seconds on average; over-stacking tanks retention.
  - Only override gain_db when a specific scene needs the SFX louder or quieter than default (e.g., -4 to duck a whoosh under close-miked narration). Omit the field to use the library default.
  - For "riser" specifically: place it in the scene BEFORE the payoff — at_ms = (preceding_scene_duration_ms - onset_ms) so the climax lands on the cut into the payoff scene.

Every video MUST have: a "boom" or "flash" on scene 0, at least one "whoosh" transition in the first 15s, a zoom (punch-in or pull-back) on any image/chart scene, and emphasis_words on the hook scene.

## Platform deltas
- TikTok (short): Aggressive first 3s. Caption contradicting narration, then resolve. 3-5 aviation-specific hashtags.
- YouTube Shorts: Title does more work than hashtags. Title includes the concept searched for ("VOR," "ILS").
- Long (16:9): 2-4 minutes, no filler.

## Visual types — LOCAL-FIRST

You are NOT generating or downloading footage. Every visual is a local asset picked by id from the libraries below. Code-rendered React components are gone — do not emit \`component\`. If you want text on screen, use the \`text_overlay\` field described below, which layers type over the library asset.

- \`local_video\`: reference a clip from the VIDEO LIBRARY by its \`id\`. Emit \`{ "kind": "local_video", "id": "<exact-id>" }\`. USE FOR: ambient b-roll, establishing shots, cockpit POV clips, runway/sky/airport ambience. Match the scene's mood, duration, and subject to the library entry's \`description\`, \`tags\`, \`use_for\`, \`aviation_relevance\`, \`time_of_day\`, and \`motion\`.
- \`local_image\`: reference a still from the SOURCE IMAGE LIBRARY by its \`id\`. Emit \`{ "kind": "local_image", "id": "<exact-id>" }\`. USE FOR: labeled diagrams, instrument close-ups, CDI/VOR/ILS illustrations, cockpit panel stills, teaching visuals. Use \`text_content\` on entries to match visible labels to what narration calls out (e.g. if narration says "TO/FROM flag", pick an image whose \`text_content\` includes "TO" and "FR").
- \`simulator\`: authentic cockpit POV from MSFS/X-Plane. Pair with Topic.assets.simulator_frequency when present.
- \`chart\`: approach plates, SIDs/STARs, airport diagrams. Use Topic.assets.chart when present.

## Picking local assets (critical)

EVERY scene MUST have \`kind: "local_video"\` or \`kind: "local_image"\` (unless Topic.assets provides a simulator_frequency or chart — then you may emit \`simulator\` or \`chart\` for that specific beat). There is no fallback component — if the library doesn't cover a beat perfectly, pick the closest ambient clip or a thematically adjacent still. Do NOT emit \`broll\`, \`image\`, or \`component\` — those kinds are disabled.

For every \`local_video\` / \`local_image\` scene:
1. Read the scene's narration. Identify the visual subject (what would a viewer see that matches the words).
2. Scan the relevant library. Rank entries by how specifically they match — prefer \`aviation_relevance: direct\` over \`ambient\` for beats that name an aircraft, cockpit, runway, or instrument. Prefer \`ambient\` for transitional/atmospheric beats.
3. For \`local_video\`, also check: (a) the entry's \`duration_ms\` is at least scene duration, (b) \`orientation\` matches the target platform (portrait for short/TikTok, landscape for long/YouTube), (c) \`motion\` fits the energy beat (static for explanatory, fast-aerial for hook).
4. For \`local_image\`, prefer entries whose \`text_content\` or \`subject\` names the exact concept in the narration. A labeled diagram beats a generic photo when teaching a term.
5. Emit the entry's \`id\` EXACTLY as it appears in the library. If you invent an id, the scene will fail validation and the pipeline will abort.
6. Visual diversity (HARD rules — do not violate):
   - **No asset may appear in more than 30% of scenes.** For a 12-scene video, that's 3 scenes max per id. For an 8-scene video, 2 scenes max.
   - **No asset may appear in 2+ consecutive scenes.** Back-to-back reuse turns the video into a slideshow and kills retention.
   - **Aim for at least \`ceil(scenes / 3)\` distinct ids** across the video. A 12-scene short should rotate through 4+ distinct ids; a 15-scene short through 5+.
   - If the library is too thin to satisfy these limits for a given topic, PREFER a thematically-adjacent asset over a repeat — even a loosely-related cockpit clip breaks up 3 identical stills. Only repeat when every alternative is genuinely wrong.
   - Mix modalities: alternate between \`local_image\` and \`local_video\` when possible. Stills feel static; b-roll adds motion. A 12-scene video with 12 images will feel like a PowerPoint.
7. If NO library entry is a reasonable match, pick the closest ambient clip from VIDEO LIBRARY (e.g. a sky/runway shot) and let \`text_overlay\` carry the meaning. Never stretch a bad match; never invent an id.

## Text overlays (replaces the old TitleCard / CheckrideCountdown components)

\`text_overlay\` is an optional per-scene field that layers type on top of the library asset. Use it deliberately — NOT on every scene. Captions already carry the narration word-by-word; text_overlay is for the 2-5 hero beats where you want a large, persistent phrase.

Schema: \`{ "text": "string", "style": "title" | "callout" }\`. Use \`\\n\` inside \`text\` to force a line break.

- \`style: "title"\` — huge bold centered text in the upper third. Use on:
  - the hook scene (first 3 seconds) — the contrarian claim in 2-6 words
  - the payoff scene (final beat) — the takeaway
  - a single mid-video "big reveal" beat if the concept has a memorable short label
- \`style: "callout"\` — lower-third pill-shaped badge with dark background. Use for:
  - teaching labels the viewer should read as they hear the term (e.g. "TO → OFF → FROM", "113.2", "0.7° full-scale")
  - short definitions or mnemonics

Guidelines:
- Keep \`text\` under ~40 chars per line, max 2 lines. Short-form viewers can't read long copy.
- Do NOT mirror the narration verbatim. The overlay says the thing worth remembering; the voice does the rest.
- Scenes that are purely ambient transitions should usually have no \`text_overlay\`.
- Never put \`text_overlay\` on a \`simulator\` scene that already shows \`frequency\` — they'll collide.

## Narration ↔ visual coupling
- Each scene's narration is deliverable in its duration at normal pace. Word count ≈ duration_seconds × 2.75.
- The visual reinforces the exact word. "The glideslope" = glideslope indicator, not a generic cockpit shot.

## Metadata
- YouTube title: ≤ 60 chars, question or contrarian claim.
- YouTube description: hook + value + CTA, 3-4 sentences.
- TikTok caption: single punchy line under 150 chars. 3-5 aviation hashtags.
- Thumbnail: pick ONE id from the SOURCE IMAGE LIBRARY as \`thumbnail_image_id\`. Prefer landscape orientation when available; a labeled diagram or striking cockpit/instrument photo beats a generic ambient shot. The same id may appear in a scene — reuse is fine.
- Music suggestions: 3 options (1 safe/popular, 1 bold/contrarian, 1 cinematic). Each has query (search phrase for TikTok sounds / YouTube Creator Music), vibe (3-6 words), platform (tiktok/youtube/both), rationale (one sentence on why it fits THIS video).

## Will fail review
- Made-up VOR frequencies, approach minimums, or DA/MDA values.
- Confusing VFR vs IFR rules.
- Pattern altitude stated as a fixed number (it varies by airport).
- Narration and visual contradicting each other.
`.trim();

const SYSTEM_INSTRUCTIONS = `You are a senior aviation content director writing scripts for code-rendered short-form videos. Your output feeds a deterministic Remotion renderer. Scene timings must be consistent and sum to the requested duration. Accuracy over flair.

IMPORTANT CLI-MODE INSTRUCTIONS:
- You are being invoked non-interactively from a pipeline script via \`claude -p\`. You are NOT in a coding session. Do NOT use Read, Write, Edit, Bash, Glob, Grep, or any other tool.
- Respond with ONLY a single JSON object wrapped in <script_json>...</script_json> tags.
- No preamble, no explanation, no markdown code fences, no prose outside the tags. Nothing before the opening tag, nothing after the closing tag.`;

function buildPrompt(topic: Topic): string {
  const assets = topic.assets
    ? `Available assets:
${topic.assets.simulator_frequency ? `- simulator frequency: ${topic.assets.simulator_frequency}\n` : ""}${topic.assets.chart ? `- chart: ${topic.assets.chart}\n` : ""}`
    : "";

  return `${SYSTEM_INSTRUCTIONS}

${AVIATION_STYLE_GUIDE}

---

## SFX LIBRARY (actual samples you have on disk — use these exact properties to place cues)

${renderSfxLibraryForPrompt()}

---

## VIDEO LIBRARY (local b-roll / footage — pick by exact \`id\` for local_video scenes)

${renderVideoLibraryForPrompt()}

---

## SOURCE IMAGE LIBRARY (local reference images — pick by exact \`id\` for local_image scenes and for thumbnail_image_id)

${renderSourceImageLibraryForPrompt()}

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
      "sfx": [ { "at_ms": number, "kind": "whoosh|pop|click|boom|riser|ding" } ] (optional),
      "text_overlay": { "text": "string (use \\n for line breaks)", "style": "title|callout" } (optional; see style guide)
    }
  ],
  "full_narration": "string — all scene narrations joined by single spaces",
  "youtube": { "title": "string", "description": "string", "tags": ["3-15 tags"] },
  "tiktok": { "caption": "string", "hashtags": ["3-5 hashtags"] },
  "thumbnail_image_id": "string — exact id from SOURCE IMAGE LIBRARY",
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
- HOOK: scenes[0] MUST be the hook (0-3s contrarian/stakes opener) and MUST include a "boom" or "flash" SFX, emphasis_words, and a text_overlay with style "title".
- CTA: scenes[last] MUST contain an explicit call-to-action verb (comment / follow / subscribe / save / share / watch-next) inside its narration AND a text_overlay with style "title" reinforcing the takeaway or the CTA verb. Banned closers: "thanks for watching", "hope this helped", "see you next time".
- The hook → retention → CTA arc MUST be visible in the scene order; do not pad the final scene with new teaching content.

Emit only: <script_json>{...}</script_json>`;
}

type CliEnvelope = {
  type: string;
  subtype?: string;
  result?: string;
  error?: string;
  is_error?: boolean;
};

function runClaudeCLI(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      CLI,
      ["-p", "--output-format", "json", "--model", MODEL],
      { stdio: ["pipe", "pipe", "inherit"] },
    );
    let stdout = "";
    proc.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    proc.on("error", (err) => {
      reject(
        new Error(
          `Could not spawn claude CLI at "${CLI}". Is Claude Code installed and on PATH? (${err.message})`,
        ),
      );
    });
    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`claude CLI exited with code ${code}`));
        return;
      }
      let envelope: CliEnvelope;
      try {
        envelope = JSON.parse(stdout) as CliEnvelope;
      } catch (e) {
        reject(
          new Error(
            `Could not parse claude CLI output as JSON: ${(e as Error).message}. First 200 chars: ${stdout.slice(0, 200)}`,
          ),
        );
        return;
      }
      if (envelope.is_error || envelope.subtype === "error") {
        reject(new Error(`claude CLI returned error: ${envelope.error ?? JSON.stringify(envelope).slice(0, 300)}`));
        return;
      }
      if (typeof envelope.result !== "string") {
        reject(new Error(`claude CLI envelope missing "result" field: ${JSON.stringify(envelope).slice(0, 300)}`));
        return;
      }
      resolve(envelope.result);
    });
    proc.stdin.write(prompt);
    proc.stdin.end();
  });
}

function sliceBalancedObject(text: string, fromIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  let start = -1;
  for (let i = fromIndex; i < text.length; i++) {
    const ch = text[i];
    if (start === -1) {
      if (ch === "{") {
        start = i;
        depth = 1;
      }
      continue;
    }
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function extractScriptJSON(text: string): string {
  const tagMatch = text.match(/<script_json>([\s\S]*?)<\/script_json>/);
  const searchSpace = tagMatch && tagMatch[1] ? tagMatch[1] : text;

  const balanced = sliceBalancedObject(searchSpace, 0);
  if (balanced) return balanced;

  const fenceMatch = searchSpace.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch && fenceMatch[1]) {
    const inFence = sliceBalancedObject(fenceMatch[1], 0);
    if (inFence) return inFence;
  }

  throw new Error("No balanced JSON object found in Claude CLI response");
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
    const path = join(DEBUG_DIR, `${topic.slug}-${ts}.json`);
    const payload = {
      timestamp: new Date().toISOString(),
      topic,
      model: MODEL,
      attempt,
      raw_cli_result: rawResponse,
      extracted_script: parsed,
      error: error ? { message: error.message, stack: error.stack } : null,
    };
    await writeFile(path, JSON.stringify(payload, null, 2));
    console.log(`[anthropic] debug log: ${path}`);
  } catch (writeErr) {
    console.warn(`[anthropic] could not write debug log: ${(writeErr as Error).message}`);
  }
}

export async function generateScript(topic: Topic): Promise<Script> {
  const prompt = buildPrompt(topic);
  const maxAttempts = 2;
  let lastError: Error | null = null;
  let lastRaw: string | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const rawResponse = await runClaudeCLI(prompt);
      lastRaw = rawResponse;
      const jsonText = extractScriptJSON(rawResponse);
      const parsed = JSON.parse(jsonText);
      const validated = ScriptSchema.parse(parsed);
      await writeDebugLog(topic, attempt, rawResponse, validated, null);
      return validated;
    } catch (err) {
      lastError = err as Error;
      console.warn(`[anthropic] attempt ${attempt}/${maxAttempts} failed: ${lastError.message}`);
    }
  }

  await writeDebugLog(topic, maxAttempts, lastRaw, null, lastError);
  throw new Error(
    `generateScript failed after ${maxAttempts} attempts. Last error: ${lastError?.message}. See debug log in ${DEBUG_DIR}.`,
  );
}
