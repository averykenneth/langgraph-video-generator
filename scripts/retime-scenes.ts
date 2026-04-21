import "../src/pipeline/env.js";
import { readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { retimeScenesToSpeechMarks } from "../src/pipeline/generate.js";
import type { Script, SpeechMark } from "../src/pipeline/types.js";

function ffprobeDurationSeconds(path: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      path,
    ]);
    let out = "";
    proc.stdout.on("data", (c) => (out += c.toString()));
    proc.on("close", (code) => {
      if (code !== 0) reject(new Error(`ffprobe exited ${code}`));
      else resolve(parseFloat(out.trim()));
    });
  });
}

async function main() {
  const script = JSON.parse(await readFile("script.json", "utf8")) as Script;
  const marks = JSON.parse(
    await readFile(`public/speech_marks/${script.slug}.json`, "utf8"),
  ) as SpeechMark[];
  const duration = await ffprobeDurationSeconds(`public/voice/${script.slug}.mp3`);
  const before = script.scenes.at(-1)?.end_seconds ?? 0;
  const retimed = retimeScenesToSpeechMarks(script, marks, duration);
  await writeFile("script.json", JSON.stringify(retimed, null, 2));
  console.log(`[retime] ${script.slug}: ${before.toFixed(2)}s → ${duration.toFixed(2)}s (${script.scenes.length} scenes)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
