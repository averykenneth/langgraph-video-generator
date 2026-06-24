#!/usr/bin/env tsx
import "./env.js";
import { spawn } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const VIDEO_SEARCH = "https://api.pexels.com/videos/search";
const PHOTO_SEARCH = "https://api.pexels.com/v1/search";
const VIDEOS_DIR = resolve("public/videos");
const IMAGES_DIR = resolve("public/source_images");
const VIDEOS_LIBRARY = join(VIDEOS_DIR, "videos.json");

export type Orientation = "portrait" | "landscape";
type FetchType = "video" | "image" | "both";

function pexelsKey(): string {
  const k = process.env.PEXELS_API_KEY;
  if (!k) {
    throw new Error(
      "PEXELS_API_KEY is not set. Add it to .claude/settings.local.json.",
    );
  }
  return k;
}

type VideoFile = {
  quality: string;
  file_type: string;
  link: string;
  width: number;
  height: number;
};
type PexelsVideo = {
  id: number;
  duration: number;
  width: number;
  height: number;
  video_files: VideoFile[];
};
type PexelsPhoto = {
  id: number;
  src: { original: string; large2x: string; large: string };
};

async function readVideoLibraryIds(): Promise<Set<number>> {
  if (!existsSync(VIDEOS_LIBRARY)) return new Set();
  const raw = await readFile(VIDEOS_LIBRARY, "utf8");
  const parsed = JSON.parse(raw) as { entries?: Array<{ pexels_id?: number }> };
  return new Set(
    (parsed.entries ?? [])
      .map((e) => e.pexels_id)
      .filter((x): x is number => typeof x === "number"),
  );
}

async function download(url: string, outputPath: string): Promise<void> {
  const resp = await fetch(url);
  if (!resp.ok || !resp.body) {
    throw new Error(`download failed: ${resp.status} ${url}`);
  }
  await pipeline(
    Readable.fromWeb(resp.body as import("node:stream/web").ReadableStream),
    createWriteStream(outputPath),
  );
}

function bestVideoFile(video: PexelsVideo, orientation: Orientation): VideoFile | null {
  const wantPortrait = orientation === "portrait";
  const mp4 = video.video_files.filter((f) => f.file_type === "video/mp4");
  const matching = mp4.filter((f) => (f.height > f.width) === wantPortrait);
  const pool = matching.length > 0 ? matching : mp4;
  if (pool.length === 0) return null;
  const qualityRank: Record<string, number> = { hd: 3, sd: 2, uhd: 1 };
  return (
    [...pool].sort((a, b) => {
      const rankDiff = (qualityRank[b.quality] ?? 0) - (qualityRank[a.quality] ?? 0);
      if (rankDiff !== 0) return rankDiff;
      return b.width * b.height - a.width * a.height;
    })[0] ?? null
  );
}

export async function fetchVideos(opts: {
  query: string;
  count: number;
  orientation: Orientation;
  existing?: Set<number>;
}): Promise<{ downloaded: number; ids: number[] }> {
  const existing = opts.existing ?? (await readVideoLibraryIds());
  const url = new URL(VIDEO_SEARCH);
  url.searchParams.set("query", opts.query);
  url.searchParams.set("orientation", opts.orientation);
  url.searchParams.set("per_page", String(Math.max(opts.count * 2, 15)));
  url.searchParams.set("size", "medium");

  const resp = await fetch(url, { headers: { Authorization: pexelsKey() } });
  if (!resp.ok) {
    console.error(
      `[fetch-pexels] video search ${resp.status}: ${(await resp.text()).slice(0, 300)}`,
    );
    return { downloaded: 0, ids: [] as number[] };
  }
  const data = (await resp.json()) as { videos?: PexelsVideo[] };
  const candidates = data.videos ?? [];
  console.log(
    `[fetch-pexels] videos: ${candidates.length} candidates for "${opts.query}" (${opts.orientation})`,
  );

  await mkdir(VIDEOS_DIR, { recursive: true });
  let downloaded = 0;
  const ids: number[] = [];
  for (const v of candidates) {
    if (downloaded >= opts.count) break;
    if (existing.has(v.id)) {
      console.log(`  - skip ${v.id} (already in videos.json)`);
      continue;
    }
    const file = bestVideoFile(v, opts.orientation);
    if (!file) {
      console.log(`  - skip ${v.id} (no usable mp4 variant)`);
      continue;
    }
    const outPath = join(VIDEOS_DIR, `${v.id}.mp4`);
    if (existsSync(outPath)) {
      console.log(`  - skip ${v.id} (file already on disk; run update:video-library to catalog it)`);
      continue;
    }
    try {
      console.log(
        `  + ${v.id}  ${file.width}x${file.height}  ${v.duration}s  ${file.quality}`,
      );
      await download(file.link, outPath);
      downloaded++;
      ids.push(v.id);
    } catch (err) {
      console.warn(`  ! ${v.id}: ${(err as Error).message}`);
    }
  }
  return { downloaded, ids };
}

export async function fetchImages(opts: {
  query: string;
  count: number;
  orientation: Orientation;
}): Promise<{ downloaded: number; ids: number[] }> {
  const url = new URL(PHOTO_SEARCH);
  url.searchParams.set("query", opts.query);
  url.searchParams.set("orientation", opts.orientation);
  url.searchParams.set("per_page", String(Math.max(opts.count * 2, 15)));
  url.searchParams.set("size", "large");

  const resp = await fetch(url, { headers: { Authorization: pexelsKey() } });
  if (!resp.ok) {
    console.error(
      `[fetch-pexels] photo search ${resp.status}: ${(await resp.text()).slice(0, 300)}`,
    );
    return { downloaded: 0, ids: [] as number[] };
  }
  const data = (await resp.json()) as { photos?: PexelsPhoto[] };
  const candidates = data.photos ?? [];
  console.log(
    `[fetch-pexels] images: ${candidates.length} candidates for "${opts.query}" (${opts.orientation})`,
  );

  await mkdir(IMAGES_DIR, { recursive: true });
  let downloaded = 0;
  const ids: number[] = [];
  for (const p of candidates) {
    if (downloaded >= opts.count) break;
    const outPath = join(IMAGES_DIR, `pexels-${p.id}.jpg`);
    if (existsSync(outPath)) {
      console.log(`  - skip ${p.id} (file already on disk)`);
      continue;
    }
    try {
      console.log(`  + ${p.id}`);
      await download(p.src.large2x ?? p.src.large ?? p.src.original, outPath);
      downloaded++;
      ids.push(p.id);
    } catch (err) {
      console.warn(`  ! ${p.id}: ${(err as Error).message}`);
    }
  }
  return { downloaded, ids };
}

export async function catalogNewAssets(kinds: { videos: boolean; images: boolean }): Promise<void> {
  if (kinds.videos) await runNpmScript("update:video-library");
  if (kinds.images) await runNpmScript("update:source-images-library");
}

function runNpmScript(script: string): Promise<void> {
  return new Promise((resolveP, rejectP) => {
    const proc = spawn("npm", ["run", script], { stdio: "inherit" });
    proc.on("close", (code) => {
      if (code === 0) resolveP();
      else rejectP(new Error(`npm run ${script} exited with ${code}`));
    });
    proc.on("error", rejectP);
  });
}

async function main() {
  if (!process.env.PEXELS_API_KEY) {
    console.error(
      "PEXELS_API_KEY is not set. Add it to .claude/settings.local.json (paste-only; do not edit programmatically).",
    );
    process.exit(1);
  }

  const { values } = parseArgs({
    options: {
      query: { type: "string", short: "q" },
      type: { type: "string", default: "both" },
      count: { type: "string", default: "5" },
      orientation: { type: "string" },
      "skip-catalog": { type: "boolean", default: false },
    },
  });

  if (!values.query) {
    console.error(
      `Usage: npm run fetch:pexels -- --query "<search>" [--type video|image|both] [--count 5] [--orientation portrait|landscape] [--skip-catalog]`,
    );
    process.exit(1);
  }

  const type = (values.type ?? "both") as FetchType;
  if (!["video", "image", "both"].includes(type)) {
    console.error(`--type must be one of: video, image, both`);
    process.exit(1);
  }
  const count = Math.max(1, Math.min(20, Number(values.count ?? "5") || 5));
  const orientArg = values.orientation as Orientation | undefined;

  await mkdir(VIDEOS_DIR, { recursive: true });
  await mkdir(IMAGES_DIR, { recursive: true });

  let vCount = 0;
  let iCount = 0;

  if (type === "video" || type === "both") {
    const existing = await readVideoLibraryIds();
    const r = await fetchVideos({
      query: values.query,
      count,
      orientation: orientArg ?? "portrait",
      existing,
    });
    vCount = r.downloaded;
    console.log(`[fetch-pexels] videos: downloaded ${vCount}`);
  }

  if (type === "image" || type === "both") {
    const r = await fetchImages({
      query: values.query,
      count,
      orientation: orientArg ?? "landscape",
    });
    iCount = r.downloaded;
    console.log(`[fetch-pexels] images: downloaded ${iCount}`);
  }

  if (vCount === 0 && iCount === 0) {
    console.log(`[fetch-pexels] nothing new — everything was already on disk or in the library.`);
    return;
  }

  if (values["skip-catalog"]) {
    console.log(`[fetch-pexels] skipping cataloguer (--skip-catalog). Run manually:`);
    if (vCount > 0) console.log(`  npm run update:video-library`);
    if (iCount > 0) console.log(`  npm run update:source-images-library`);
    return;
  }

  if (vCount > 0) {
    console.log(`\n[fetch-pexels] running video cataloguer...`);
    await runNpmScript("update:video-library");
  }
  if (iCount > 0) {
    console.log(`\n[fetch-pexels] running source-image cataloguer...`);
    await runNpmScript("update:source-images-library");
  }

  console.log(`\n[fetch-pexels] done. Library is updated; rerun generate to pick up the new assets.`);
}

const isEntrypoint =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url === `file://${process.argv[1]}`;

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
