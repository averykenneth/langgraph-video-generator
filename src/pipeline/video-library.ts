import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

export type VideoEntry = {
  id: string;
  file: string;
  pexels_id: number | null;
  pexels_url: string | null;
  photographer: string | null;
  photographer_url: string | null;
  duration_ms: number;
  width: number;
  height: number;
  fps: number;
  orientation: "portrait" | "landscape" | "square";
  codec: string;
  size_bytes: number;
  has_audio: boolean;
  category: string;
  description: string;
  tags: string[];
  time_of_day: "day" | "dusk" | "night" | "unknown";
  weather: string;
  motion: string;
  mood: string;
  has_aircraft: boolean;
  has_people: boolean;
  aviation_relevance: "direct" | "ambient" | "low";
  use_for: string[];
  avoid_when: string[];
  placement_hint: string;
};

const LIBRARY_JSON_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/videos/videos.json",
);

function loadLibrary(): VideoEntry[] {
  try {
    const raw = readFileSync(LIBRARY_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw) as { entries: VideoEntry[] };
    return parsed.entries ?? [];
  } catch {
    return [];
  }
}

// Mutable internal array; the exported VIDEO_LIBRARY is a readonly view over
// it. reloadVideoLibrary() re-reads the JSON in place so consumers (which
// already hold the array reference) see new entries after a Pexels fetch.
const VIDEO_LIBRARY_INTERNAL: VideoEntry[] = loadLibrary();
export const VIDEO_LIBRARY: readonly VideoEntry[] = VIDEO_LIBRARY_INTERNAL;

export function reloadVideoLibrary(): readonly VideoEntry[] {
  const fresh = loadLibrary();
  VIDEO_LIBRARY_INTERNAL.splice(0, VIDEO_LIBRARY_INTERNAL.length, ...fresh);
  return VIDEO_LIBRARY;
}

export function findVideoById(id: string): VideoEntry | undefined {
  return VIDEO_LIBRARY.find((e) => e.id === id);
}

import type { AssetUsage, AssetUsageEntry } from "./asset-usage.js";
import { formatUsageHint } from "./asset-usage.js";

export function renderVideoLibraryForPrompt(usage?: AssetUsage): string {
  if (VIDEO_LIBRARY.length === 0) return "(no local videos catalogued — do not emit local_video scenes)";
  // Show unused assets first so the model sees fresh inventory before drifting to repeats.
  const ordered = usage
    ? [...VIDEO_LIBRARY].sort(
        (a, b) =>
          (usage.videos[a.id]?.count ?? 0) - (usage.videos[b.id]?.count ?? 0),
      )
    : VIDEO_LIBRARY;
  const lines = ordered.map((v) => {
    const durS = Math.round(v.duration_ms / 1000);
    const header = `### ${v.id}  (${v.category}/${v.orientation}, ${durS}s, ${v.width}x${v.height}, aviation_relevance: ${v.aviation_relevance})`;
    const setting = `- Setting: ${v.time_of_day}, weather: ${v.weather}, motion: ${v.motion}, mood: ${v.mood}${v.has_aircraft ? ", aircraft visible" : ""}${v.has_people ? ", people visible" : ""}`;
    const desc = `- Description: ${v.description}`;
    const tags = v.tags.length > 0 ? `- Tags: ${v.tags.join(", ")}` : "";
    const useFor = v.use_for.length > 0 ? `- Use for: ${v.use_for.map((u) => `"${u}"`).join(", ")}` : "";
    const avoid = v.avoid_when.length > 0 ? `- Avoid when: ${v.avoid_when.map((a) => `"${a}"`).join(", ")}` : "";
    const placement = v.placement_hint ? `- Placement: ${v.placement_hint}` : "";
    const entry: AssetUsageEntry | undefined = usage?.videos[v.id];
    const usageLine = usage ? `- ${formatUsageHint(entry)}` : "";
    return [header, setting, desc, tags, useFor, avoid, placement, usageLine].filter(Boolean).join("\n");
  });
  return lines.join("\n\n");
}
