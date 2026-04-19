import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SpeechMark } from "../../pipeline/types.js";

export function loadSpeechMarks(slug: string): SpeechMark[] {
  try {
    const publicDir = process.env.REMOTION_PUBLIC_DIR ?? join(process.cwd(), "public");
    const path = join(publicDir, "speech_marks", `${slug}.json`);
    const raw = readFileSync(path, "utf8");
    return JSON.parse(raw) as SpeechMark[];
  } catch {
    return [];
  }
}
