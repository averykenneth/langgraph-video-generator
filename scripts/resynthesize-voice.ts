import "../src/pipeline/env.js";
import { readFile } from "node:fs/promises";
import { synthesize } from "../src/providers/elevenlabs.js";

async function main() {
  const script = JSON.parse(await readFile("script.json", "utf8"));
  const voiceId = process.env.ELEVENLABS_VOICE_ID ?? "(default)";
  console.log(`[voice] re-synthesizing ${script.full_narration.length} chars with voice ${voiceId}`);
  const t0 = Date.now();
  await synthesize(script.full_narration, {
    mp3Path: `public/voice/${script.slug}.mp3`,
    marksPath: `public/speech_marks/${script.slug}.json`,
  });
  console.log(`[voice] done in ${Date.now() - t0}ms`);
}

main().catch((e) => {
  console.error("[voice] FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
