import "./env.js";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ScriptSchema, type Script } from "./types.js";
import {
  loadAssetUsage,
  incrementUsageForScript,
  saveAssetUsage,
  type AssetUsage,
} from "./asset-usage.js";

const DEBUG_DIR = process.env.CLAUDE_DEBUG_DIR ?? "debug/claude";

type DebugLog = {
  timestamp: string;
  topic: { slug: string };
  extracted_script: unknown;
  error: unknown;
};

async function readDebugLog(file: string): Promise<DebugLog | null> {
  try {
    const raw = await readFile(file, "utf8");
    return JSON.parse(raw) as DebugLog;
  } catch {
    return null;
  }
}

// Pick the latest successful run per topic slug. A successful run is one with a
// non-null extracted_script that validates against ScriptSchema.
async function collectLatestSuccessfulScripts(): Promise<Script[]> {
  const files = await readdir(DEBUG_DIR);
  const jsonFiles = files.filter((f) => f.endsWith(".json"));

  const latest = new Map<string, { ts: string; script: Script }>();
  for (const file of jsonFiles) {
    const log = await readDebugLog(join(DEBUG_DIR, file));
    if (!log || !log.extracted_script) continue;
    const parsed = ScriptSchema.safeParse(log.extracted_script);
    if (!parsed.success) continue;
    const slug = log.topic.slug;
    const existing = latest.get(slug);
    if (!existing || existing.ts < log.timestamp) {
      latest.set(slug, { ts: log.timestamp, script: parsed.data });
    }
  }
  return [...latest.values()].map((v) => v.script);
}

async function main() {
  const scripts = await collectLatestSuccessfulScripts();
  console.log(`[backfill] found ${scripts.length} successful scripts to count`);

  let usage: AssetUsage = loadAssetUsage();
  const startedEmpty =
    Object.keys(usage.videos).length === 0 && Object.keys(usage.images).length === 0;
  if (!startedEmpty) {
    console.log(`[backfill] existing public/asset-usage.json found — REPLACING with backfill result`);
    usage = { videos: {}, images: {} };
  }

  for (const script of scripts) {
    incrementUsageForScript(usage, script);
    console.log(`  - counted ${script.slug}`);
  }

  await saveAssetUsage(usage);

  const totalVideos = Object.keys(usage.videos).length;
  const totalImages = Object.keys(usage.images).length;
  console.log(
    `[backfill] wrote public/asset-usage.json (${totalVideos} videos, ${totalImages} images tracked)`,
  );

  const hot = [
    ...Object.entries(usage.videos).map(([id, e]) => ({ kind: "video", id, count: e.count })),
    ...Object.entries(usage.images).map(([id, e]) => ({ kind: "image", id, count: e.count })),
  ]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  if (hot.length > 0) {
    console.log("[backfill] top 10 most-reused assets:");
    for (const h of hot) console.log(`  ${h.count}× ${h.kind}: ${h.id}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
