import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const API_KEY = process.env.PEXELS_API_KEY;
const VIDEO_SEARCH = "https://api.pexels.com/videos/search";
const PHOTO_SEARCH = "https://api.pexels.com/v1/search";

type Orientation = "portrait" | "landscape" | "square";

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
  width: number;
  height: number;
  src: { original: string; large2x: string; large: string };
};

async function download(url: string, outputPath: string): Promise<string> {
  const resp = await fetch(url);
  if (!resp.ok || !resp.body) {
    throw new Error(`stock download failed: ${resp.status} ${url}`);
  }
  await mkdir(dirname(outputPath), { recursive: true });
  await pipeline(
    Readable.fromWeb(resp.body as import("node:stream/web").ReadableStream),
    createWriteStream(outputPath),
  );
  return outputPath;
}

function bestVideoFile(
  video: PexelsVideo,
  orientation: Orientation,
): VideoFile | null {
  const wantPortrait = orientation === "portrait";
  const matching = video.video_files.filter((f) => {
    if (f.file_type !== "video/mp4") return false;
    const isPortrait = f.height > f.width;
    return wantPortrait ? isPortrait : !isPortrait;
  });
  const pool = matching.length > 0 ? matching : video.video_files.filter((f) => f.file_type === "video/mp4");
  if (pool.length === 0) return null;
  const qualityRank: Record<string, number> = { hd: 3, sd: 2, uhd: 1 };
  return [...pool].sort((a, b) => {
    const rankDiff = (qualityRank[b.quality] ?? 0) - (qualityRank[a.quality] ?? 0);
    if (rankDiff !== 0) return rankDiff;
    return b.width * b.height - a.width * a.height;
  })[0] ?? null;
}

export async function searchStockVideo(opts: {
  query: string;
  outputPath: string;
  durationSeconds: number;
  orientation?: Orientation;
}): Promise<string | null> {
  if (!API_KEY) return null;

  const orientation = opts.orientation ?? "portrait";
  const url = new URL(VIDEO_SEARCH);
  url.searchParams.set("query", opts.query);
  url.searchParams.set("orientation", orientation);
  url.searchParams.set("per_page", "12");
  url.searchParams.set("size", "medium");

  const resp = await fetch(url, { headers: { Authorization: API_KEY } });
  if (!resp.ok) {
    console.warn(`[stock] video search failed: ${resp.status}`);
    return null;
  }
  const data = (await resp.json()) as { videos: PexelsVideo[] };
  if (!data.videos || data.videos.length === 0) return null;

  const tolerance = 2;
  const longEnough = data.videos.filter((v) => v.duration >= opts.durationSeconds - tolerance);
  const candidate = (longEnough[0] ?? data.videos[0])!;
  const file = bestVideoFile(candidate, orientation);
  if (!file) return null;

  await download(file.link, opts.outputPath);
  return opts.outputPath;
}

export async function searchStockImage(opts: {
  query: string;
  outputPath: string;
  orientation?: Orientation;
}): Promise<string | null> {
  if (!API_KEY) return null;

  const orientation = opts.orientation ?? "landscape";
  const url = new URL(PHOTO_SEARCH);
  url.searchParams.set("query", opts.query);
  url.searchParams.set("orientation", orientation);
  url.searchParams.set("per_page", "12");
  url.searchParams.set("size", "large");

  const resp = await fetch(url, { headers: { Authorization: API_KEY } });
  if (!resp.ok) {
    console.warn(`[stock] photo search failed: ${resp.status}`);
    return null;
  }
  const data = (await resp.json()) as { photos: PexelsPhoto[] };
  const photo = data.photos?.[0];
  if (!photo) return null;

  await download(photo.src.large2x ?? photo.src.original, opts.outputPath);
  return opts.outputPath;
}
