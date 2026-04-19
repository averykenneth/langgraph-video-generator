import "../src/pipeline/env.js";
import { synthesize } from "../src/providers/google-tts.js";

const TEXT =
  "Most pilots think the localizer needle is reversed on a back course. " +
  "Here's what's actually happening: the CDI always shows you the course, " +
  "never the airplane. Track the needle and you'll fly it right every time.";

async function main() {
  const mp3Path = "out/google-tts-test.mp3";
  const marksPath = "out/google-tts-test.marks.json";
  console.log("[test] voice:", process.env.GOOGLE_TTS_VOICE ?? "(default en-US-Neural2-F)");
  console.log("[test] synthesizing", TEXT.length, "chars…");
  const t0 = Date.now();
  const { voiceMp3Path, speechMarks } = await synthesize(TEXT, { mp3Path, marksPath });
  const ms = Date.now() - t0;

  const words = speechMarks.filter((m) => m.type === "word");
  const sents = speechMarks.filter((m) => m.type === "sentence");

  console.log(`[test] done in ${ms}ms → ${voiceMp3Path}`);
  console.log(`[test] speech marks: ${words.length} words, ${sents.length} sentences`);
  console.log(`[test] first 6 words:`);
  for (const w of words.slice(0, 6)) {
    console.log(`  ${String(w.time).padStart(5)} ms  "${w.value}"`);
  }
  console.log(`[test] sentences:`);
  for (const s of sents) {
    console.log(`  ${String(s.time).padStart(5)} ms  "${s.value}"`);
  }
}

main().catch((e) => {
  console.error("[test] FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
