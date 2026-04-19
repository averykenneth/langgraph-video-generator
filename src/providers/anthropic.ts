import { spawn } from "node:child_process";
import { ScriptSchema, type Script, type Topic } from "../pipeline/types.js";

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

## Structural rules (all platforms)
- Hook lives in the first 3 seconds. Make a claim that's non-obvious or contrarian.
- Every scene is 3-10 seconds. If a scene is longer, split it.
- Narration pace: 150-170 WPM for standard delivery; 180+ for urgency.
- Scene durations MUST sum exactly to the requested duration_seconds. Round to 1 decimal place if needed.
- End with a payoff — a takeaway, a question, or a cliffhanger.

## Platform deltas
- TikTok (short): Aggressive first 3s. Caption contradicting narration, then resolve. 3-5 aviation-specific hashtags.
- YouTube Shorts: Title does more work than hashtags. Title includes the concept searched for ("VOR," "ILS").
- Long (16:9): 2-4 minutes, no filler.

## Visual types
- \`component\`: factual content only — VOR diagrams, ILS plates, instrument panels, frequency displays. Never AI b-roll for these.
- \`simulator\`: authentic cockpit POV from MSFS/X-Plane. Pair with Topic.assets.simulator_frequency when present.
- \`chart\`: approach plates, SIDs/STARs, airport diagrams. Use Topic.assets.chart when present.
- \`broll\`: ambience ONLY — clouds, runways, silhouettes. Muted. Never instruments/charts/cockpit interiors.
  - Emit BOTH \`prompt\` (cinematic Veo prompt — lens, time of day, move, mood) AND \`search_query\` (2-5 plain keywords for Pexels: "cessna runway sunset"). Stock is tried first; the cinematic prompt is a fallback.

## Narration ↔ visual coupling
- Each scene's narration is deliverable in its duration at normal pace. Word count ≈ duration_seconds × 2.75.
- The visual reinforces the exact word. "The glideslope" = glideslope indicator, not a generic cockpit shot.

## Metadata
- YouTube title: ≤ 60 chars, question or contrarian claim.
- YouTube description: hook + value + CTA, 3-4 sentences.
- TikTok caption: single punchy line under 150 chars. 3-5 aviation hashtags.
- Thumbnail prompt: one concrete composition, no text overlay instructions.
- Thumbnail search query: 2-5 plain keywords for Pexels photo lookup.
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
  "hook": "string — first 1-2 sentences of narration, lands in first 3 seconds",
  "scenes": [
    {
      "id": "kebab-case-id",
      "narration": "string — exact TTS words, no stage directions",
      "start_seconds": number,
      "end_seconds": number,
      "visual": one of:
        { "kind": "broll", "prompt": "cinematic Veo prompt", "search_query": "plain keywords for Pexels" }
        { "kind": "component", "name": "VORDiagram|ILSApproach|InstrumentPanel|FlightPath|ATCRadioWave|WeatherOverlay|CheckrideCountdown|FrequencyDisplay|TitleCard", "props": { ... } }
        { "kind": "simulator", "frequency": "optional string" }
        { "kind": "chart", "chart_id": "string" }
    }
  ],
  "full_narration": "string — all scene narrations joined by single spaces",
  "youtube": { "title": "string", "description": "string", "tags": ["3-15 tags"] },
  "tiktok": { "caption": "string", "hashtags": ["3-5 hashtags"] },
  "thumbnail_prompt": "string — nano-banana prompt, one composition, no text overlay",
  "thumbnail_search_query": "string — 2-5 plain keywords for Pexels photo lookup",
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

function extractScriptJSON(text: string): string {
  const tagMatch = text.match(/<script_json>([\s\S]*?)<\/script_json>/);
  if (tagMatch && tagMatch[1]) return tagMatch[1].trim();

  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch && fenceMatch[1]) return fenceMatch[1].trim();

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return text.slice(start, end + 1);

  throw new Error("No JSON object found in Claude CLI response");
}

export async function generateScript(topic: Topic): Promise<Script> {
  const prompt = buildPrompt(topic);
  const maxAttempts = 2;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const rawResponse = await runClaudeCLI(prompt);
      const jsonText = extractScriptJSON(rawResponse);
      const parsed = JSON.parse(jsonText);
      return ScriptSchema.parse(parsed);
    } catch (err) {
      lastError = err as Error;
      console.warn(`[anthropic] attempt ${attempt}/${maxAttempts} failed: ${lastError.message}`);
    }
  }

  throw new Error(
    `generateScript failed after ${maxAttempts} attempts. Last error: ${lastError?.message}`,
  );
}
