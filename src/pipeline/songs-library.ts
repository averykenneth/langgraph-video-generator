import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

export type SongEntry = {
  id: string;
  file: string;
  duration_ms: number;
  genre: string;
  vibe: string;
  mood: string;
  energy: "low" | "low-medium" | "medium" | "medium-high" | "high";
  has_lyrics: boolean;
  default_gain_db: number;
  best_for: string[];
  avoid_when: string[];
  platform: "tiktok" | "youtube" | "both";
};

const LIBRARY_JSON_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/songs/songs.json",
);

function loadLibrary(): SongEntry[] {
  try {
    const raw = readFileSync(LIBRARY_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw) as { entries: SongEntry[] };
    return parsed.entries ?? [];
  } catch {
    return [];
  }
}

export const SONGS_LIBRARY: readonly SongEntry[] = loadLibrary();

export function findSongById(id: string): SongEntry | undefined {
  return SONGS_LIBRARY.find((s) => s.id === id);
}

export function renderSongsLibraryForPrompt(): string {
  if (SONGS_LIBRARY.length === 0) {
    return "(no music library catalogued — omit the `music` field on the script)";
  }
  const lines = SONGS_LIBRARY.map((s) => {
    const durS = Math.round(s.duration_ms / 1000);
    const header = `### ${s.id}  (${s.genre}, ${durS}s, energy: ${s.energy}, lyrics: ${s.has_lyrics ? "YES" : "no"}, default_gain: ${s.default_gain_db}dB)`;
    return [
      header,
      `- Vibe: ${s.vibe}`,
      `- Mood: ${s.mood}  Platform: ${s.platform}`,
      `- Best for: ${s.best_for.map((b) => `"${b}"`).join(", ")}`,
      `- Avoid when: ${s.avoid_when.map((a) => `"${a}"`).join(", ")}`,
    ].join("\n");
  });
  return lines.join("\n\n");
}
