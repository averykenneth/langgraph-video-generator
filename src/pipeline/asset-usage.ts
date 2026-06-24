import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Script } from "./types.js";

export type AssetKind = "videos" | "images";

export type AssetUsageEntry = {
  count: number;
  topics: string[];
  last_used: string | null;
};

export type AssetUsage = {
  videos: Record<string, AssetUsageEntry>;
  images: Record<string, AssetUsageEntry>;
};

const USAGE_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/asset-usage.json",
);

function emptyUsage(): AssetUsage {
  return { videos: {}, images: {} };
}

export function loadAssetUsage(): AssetUsage {
  try {
    const raw = readFileSync(USAGE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<AssetUsage>;
    return {
      videos: parsed.videos ?? {},
      images: parsed.images ?? {},
    };
  } catch {
    return emptyUsage();
  }
}

export async function saveAssetUsage(usage: AssetUsage): Promise<void> {
  await mkdir(dirname(USAGE_PATH), { recursive: true });
  await writeFile(USAGE_PATH, JSON.stringify(usage, null, 2));
}

export function getUsageCount(usage: AssetUsage, kind: AssetKind, id: string): number {
  return usage[kind][id]?.count ?? 0;
}

function bumpEntry(
  usage: AssetUsage,
  kind: AssetKind,
  id: string,
  topicSlug: string,
  timestamp: string,
): void {
  const bucket = usage[kind];
  const existing = bucket[id] ?? { count: 0, topics: [], last_used: null };
  existing.count += 1;
  if (!existing.topics.includes(topicSlug)) existing.topics.push(topicSlug);
  existing.last_used = timestamp;
  bucket[id] = existing;
}

// Increment counts for every local_video / local_image referenced in the script
// (including the thumbnail). Each asset bumps by 1 per script even if reused
// across multiple scenes — we're tracking script-level coverage, not raw frames.
export function incrementUsageForScript(usage: AssetUsage, script: Script): AssetUsage {
  const ts = new Date().toISOString();
  const seenVideos = new Set<string>();
  const seenImages = new Set<string>();

  for (const scene of script.scenes) {
    if (scene.visual.kind === "local_video" && !seenVideos.has(scene.visual.id)) {
      seenVideos.add(scene.visual.id);
      bumpEntry(usage, "videos", scene.visual.id, script.slug, ts);
    } else if (scene.visual.kind === "local_image" && !seenImages.has(scene.visual.id)) {
      seenImages.add(scene.visual.id);
      bumpEntry(usage, "images", scene.visual.id, script.slug, ts);
    }
  }

  if (script.thumbnail_image_id && !seenImages.has(script.thumbnail_image_id)) {
    seenImages.add(script.thumbnail_image_id);
    bumpEntry(usage, "images", script.thumbnail_image_id, script.slug, ts);
  }

  return usage;
}

// Sort library ids into unused / light (1-2 uses) / overused (>=3) buckets.
// Thresholds match formatUsageHint below so the agent and the prompt agree.
export function bucketizeUsage(
  usage: AssetUsage,
  kind: AssetKind,
  libraryIds: readonly string[],
): { unused: string[]; light: string[]; overused: string[] } {
  const unused: string[] = [];
  const light: string[] = [];
  const overused: string[] = [];
  for (const id of libraryIds) {
    const count = usage[kind][id]?.count ?? 0;
    if (count === 0) unused.push(id);
    else if (count <= 2) light.push(id);
    else overused.push(id);
  }
  return { unused, light, overused };
}

export function formatUsageHint(entry: AssetUsageEntry | undefined): string {
  if (!entry || entry.count === 0) {
    return "Used: 0 times — UNUSED, PREFER THIS";
  }
  const topics = entry.topics.slice(-3).join(", ");
  if (entry.count >= 3) {
    return `Used: ${entry.count} times in [${topics}] — OVERUSED, AVOID unless no unused alternative fits`;
  }
  return `Used: ${entry.count} times in [${topics}] — already shown, prefer an unused alternative`;
}
