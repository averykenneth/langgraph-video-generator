import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

export type DisplayMode = "detail" | "ambient";

export type SourceImageEntry = {
  id: string;
  file: string;
  content_sha256: string;
  original_filename: string;
  width: number;
  height: number;
  aspect_ratio: string;
  orientation: "portrait" | "landscape" | "square";
  format: string;
  size_bytes: number;
  subject: string;
  category: string;
  type: "photo" | "diagram" | "chart" | "screenshot" | "illustration" | "mixed";
  description: string;
  tags: string[];
  text_content: string[];
  labeled: boolean;
  aviation_topic: string;
  best_for: string[];
  avoid_when: string[];
  mood: string;
  display_mode?: DisplayMode;
};

const DETAIL_CATEGORIES = new Set([
  "diagram",
  "chart",
  "procedure-plate",
  "illustration",
  "screenshot",
]);

// Detail = content-dense images where cropping destroys meaning (diagrams, plates,
// labeled illustrations). Render with fit=contain + minimal zoom. Ambient = photos
// where cropping is fine; render with fit=cover + a gentler default zoom.
export function deriveDisplayMode(entry: SourceImageEntry): DisplayMode {
  if (entry.display_mode) return entry.display_mode;
  if (DETAIL_CATEGORIES.has(entry.category)) return "detail";
  if (entry.type === "diagram" || entry.type === "chart" || entry.type === "illustration" || entry.type === "screenshot") {
    return "detail";
  }
  if (entry.labeled && entry.text_content.length >= 3) return "detail";
  return "ambient";
}

const LIBRARY_JSON_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/source_images/source_images.json",
);

function loadLibrary(): SourceImageEntry[] {
  try {
    const raw = readFileSync(LIBRARY_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw) as { entries: SourceImageEntry[] };
    return parsed.entries ?? [];
  } catch {
    return [];
  }
}

const SOURCE_IMAGE_LIBRARY_INTERNAL: SourceImageEntry[] = loadLibrary();
export const SOURCE_IMAGE_LIBRARY: readonly SourceImageEntry[] = SOURCE_IMAGE_LIBRARY_INTERNAL;

export function reloadSourceImageLibrary(): readonly SourceImageEntry[] {
  const fresh = loadLibrary();
  SOURCE_IMAGE_LIBRARY_INTERNAL.splice(0, SOURCE_IMAGE_LIBRARY_INTERNAL.length, ...fresh);
  return SOURCE_IMAGE_LIBRARY;
}

export function findSourceImageById(id: string): SourceImageEntry | undefined {
  return SOURCE_IMAGE_LIBRARY.find((e) => e.id === id);
}

import type { AssetUsage, AssetUsageEntry } from "./asset-usage.js";
import { formatUsageHint } from "./asset-usage.js";

export function renderSourceImageLibraryForPrompt(usage?: AssetUsage): string {
  if (SOURCE_IMAGE_LIBRARY.length === 0) {
    return "(no source images catalogued — do not emit local_image scenes)";
  }
  // Show unused images first so fresh inventory leads the prompt.
  const ordered = usage
    ? [...SOURCE_IMAGE_LIBRARY].sort(
        (a, b) =>
          (usage.images[a.id]?.count ?? 0) - (usage.images[b.id]?.count ?? 0),
      )
    : SOURCE_IMAGE_LIBRARY;
  const lines = ordered.map((i) => {
    const mode = deriveDisplayMode(i);
    const header = `### ${i.id}  (${i.category}/${i.type}, ${i.orientation}, ${i.width}x${i.height}, topic: ${i.aviation_topic}, display: ${mode})`;
    const subject = `- Subject: ${i.subject}`;
    const desc = `- Description: ${i.description}`;
    const tags = i.tags.length > 0 ? `- Tags: ${i.tags.join(", ")}` : "";
    const text = i.labeled && i.text_content.length > 0
      ? `- Visible labels/text: ${i.text_content.slice(0, 10).map((t) => `"${t}"`).join(", ")}`
      : "";
    const bestFor = i.best_for.length > 0 ? `- Best for: ${i.best_for.map((b) => `"${b}"`).join(", ")}` : "";
    const avoid = i.avoid_when.length > 0 ? `- Avoid when: ${i.avoid_when.map((a) => `"${a}"`).join(", ")}` : "";
    const entry: AssetUsageEntry | undefined = usage?.images[i.id];
    const usageLine = usage ? `- ${formatUsageHint(entry)}` : "";
    return [header, subject, desc, tags, text, bestFor, avoid, usageLine].filter(Boolean).join("\n");
  });
  return lines.join("\n\n");
}
