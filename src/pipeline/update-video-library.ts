#!/usr/bin/env tsx
import "./env.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readdir, readFile, writeFile, rename, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { getGenAI } from "../providers/_google.js";

const execFileP = promisify(execFile);

const VIDEOS_DIR = resolve("public/videos");
const LIBRARY_PATH = join(VIDEOS_DIR, "videos.json");
const PEXELS_API = "https://api.pexels.com/videos/videos";
const GEMINI_MODEL = process.env.VIDEO_TAGGER_MODEL ?? "gemini-2.5-flash";

type Orientation = "portrait" | "landscape" | "square";
type TimeOfDay = "day" | "dusk" | "night" | "unknown";
type Motion = "static" | "slow-pan" | "handheld" | "fast-aerial" | "zoom" | "tracking";
type Mood = "calm" | "dramatic" | "energetic" | "tense" | "neutral";
type AviationRelevance = "direct" | "ambient" | "low";

type VideoEntry = {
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
  orientation: Orientation;
  codec: string;
  size_bytes: number;
  has_audio: boolean;
  category: string;
  description: string;
  tags: string[];
  time_of_day: TimeOfDay;
  weather: string;
  motion: Motion;
  mood: Mood;
  has_aircraft: boolean;
  has_people: boolean;
  aviation_relevance: AviationRelevance;
  use_for: string[];
  avoid_when: string[];
  placement_hint: string;
};

type Library = {
  $schema_note?: string;
  entries: VideoEntry[];
};

const SCHEMA_NOTE =
  "Human-editable stock video library. Each entry describes one mp4 in public/videos/. Fields: id (filename stem), file, pexels_* (attribution), technical specs (duration_ms, width/height, fps, orientation, codec), and content metadata (category, description, tags, time_of_day, weather, motion, mood, has_aircraft, has_people, aviation_relevance). Editorial fields (use_for, avoid_when, placement_hint) guide the script generator when picking b-roll.";

async function loadLibrary(): Promise<Library> {
  if (!existsSync(LIBRARY_PATH)) {
    return { $schema_note: SCHEMA_NOTE, entries: [] };
  }
  const raw = await readFile(LIBRARY_PATH, "utf8");
  const parsed = JSON.parse(raw) as Library;
  return { $schema_note: parsed.$schema_note ?? SCHEMA_NOTE, entries: parsed.entries ?? [] };
}

async function saveLibrary(lib: Library): Promise<void> {
  await writeFile(LIBRARY_PATH, JSON.stringify(lib, null, 2) + "\n", "utf8");
}

function parsePexelsId(filename: string): number | null {
  const stem = basename(filename, extname(filename));
  const match = stem.match(/^(\d{5,})/);
  return match ? Number(match[1]) : null;
}

function slugFromPexelsUrl(url: string): string | null {
  const m = url.match(/\/video\/([a-z0-9-]+?)-\d+\/?$/i);
  if (!m) return null;
  const slug = m[1]!.toLowerCase();
  return slug.length > 0 ? slug : null;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

type PexelsVideoMeta = {
  id: number;
  url: string;
  duration: number;
  width: number;
  height: number;
  user: { name: string; url: string };
};

async function fetchPexelsMeta(id: number): Promise<PexelsVideoMeta | null> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) {
    console.warn("[pexels] PEXELS_API_KEY not set; skipping attribution lookup");
    return null;
  }
  const resp = await fetch(`${PEXELS_API}/${id}`, {
    headers: { Authorization: key },
  });
  if (!resp.ok) {
    console.warn(`[pexels] lookup failed for ${id}: ${resp.status}`);
    return null;
  }
  return (await resp.json()) as PexelsVideoMeta;
}

type FfprobeData = {
  duration_ms: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  size_bytes: number;
  has_audio: boolean;
};

async function ffprobe(filePath: string): Promise<FfprobeData> {
  const { stdout } = await execFileP("ffprobe", [
    "-v", "error",
    "-print_format", "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);
  const data = JSON.parse(stdout) as {
    format: { duration: string; size: string };
    streams: Array<{
      codec_type: string;
      codec_name: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      avg_frame_rate?: string;
    }>;
  };
  const video = data.streams.find((s) => s.codec_type === "video");
  const audio = data.streams.find((s) => s.codec_type === "audio");
  if (!video) throw new Error(`no video stream in ${filePath}`);

  const fpsRatio = video.avg_frame_rate ?? video.r_frame_rate ?? "0/1";
  const [num, den] = fpsRatio.split("/").map(Number);
  const fps = den && num ? Math.round((num / den) * 100) / 100 : 0;

  return {
    duration_ms: Math.round(Number(data.format.duration) * 1000),
    width: video.width ?? 0,
    height: video.height ?? 0,
    fps,
    codec: video.codec_name,
    size_bytes: Number(data.format.size),
    has_audio: Boolean(audio),
  };
}

async function extractKeyframe(videoPath: string, durationMs: number): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "vidlib-"));
  const outPath = join(dir, "frame.jpg");
  const seekSec = Math.max(0.1, (durationMs / 1000) * 0.5);
  try {
    await execFileP("ffmpeg", [
      "-y",
      "-ss", String(seekSec),
      "-i", videoPath,
      "-frames:v", "1",
      "-vf", "scale=640:-2",
      "-q:v", "4",
      outPath,
    ]);
    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

const TAG_SCHEMA = {
  type: "object",
  properties: {
    category: {
      type: "string",
      description: "One of: cockpit, aircraft-exterior, aerial-skies, sunset-sunrise, runway, airport, instruments, atc, weather, ground-ops, other",
    },
    description: { type: "string", description: "1-2 sentences describing what is visible in the frame — factual, no metaphors" },
    tags: { type: "array", items: { type: "string" }, description: "6-12 lowercase keywords (objects, setting, conditions)" },
    time_of_day: { type: "string", enum: ["day", "dusk", "night", "unknown"] },
    weather: { type: "string", description: "e.g. clear, overcast, cumulus, storm, fog, rain, snow, unknown" },
    motion: { type: "string", enum: ["static", "slow-pan", "handheld", "fast-aerial", "zoom", "tracking"] },
    mood: { type: "string", enum: ["calm", "dramatic", "energetic", "tense", "neutral"] },
    has_aircraft: { type: "boolean" },
    has_people: { type: "boolean" },
    aviation_relevance: {
      type: "string",
      enum: ["direct", "ambient", "low"],
      description: "direct = depicts aviation subject (plane, cockpit, runway); ambient = atmospheric (sky, clouds) usable as aviation b-roll; low = not aviation-related",
    },
    use_for: { type: "array", items: { type: "string" }, description: "2-4 concrete aviation-shorts scenarios where this clip fits" },
    avoid_when: { type: "array", items: { type: "string" }, description: "1-2 anti-patterns" },
    placement_hint: { type: "string", description: "How to use the clip in a short: hook/establishing/transitional/backdrop" },
  },
  required: [
    "category", "description", "tags", "time_of_day", "weather", "motion", "mood",
    "has_aircraft", "has_people", "aviation_relevance", "use_for", "avoid_when", "placement_hint",
  ],
};

type TagResult = Omit<VideoEntry, keyof FfprobeData | "id" | "file" | "pexels_id" | "pexels_url" | "photographer" | "photographer_url" | "orientation">;

async function tagWithGemini(frameJpeg: Buffer, ctx: { duration_ms: number; orientation: Orientation }): Promise<TagResult | null> {
  try {
    const ai = getGenAI();
    const prompt = `You are cataloguing a stock video clip for an aviation / flight-training short-form video pipeline (YouTube Shorts, TikTok). Analyse this single mid-clip frame and return structured metadata.

Clip context: duration ${Math.round(ctx.duration_ms / 1000)}s, ${ctx.orientation}.

Be concrete and observational — no poetic language. The script generator will use these fields to pick this clip over others, so precise tags matter more than prose. If you cannot tell (e.g. motion from one frame), pick the likeliest answer — do not refuse.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: "image/jpeg", data: frameJpeg.toString("base64") } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: TAG_SCHEMA,
      },
    });

    const text = response.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === "string")?.text;
    if (!text) return null;
    return JSON.parse(text) as TagResult;
  } catch (err) {
    console.warn(`[gemini] tagging failed: ${(err as Error).message}`);
    return null;
  }
}

function deriveOrientation(width: number, height: number): Orientation {
  if (height > width) return "portrait";
  if (width > height) return "landscape";
  return "square";
}

function fallbackTags(meta: PexelsVideoMeta | null, probe: FfprobeData, orientation: Orientation): TagResult {
  return {
    category: "other",
    description: meta ? `Pexels clip ${meta.id} by ${meta.user.name}. Content not AI-analysed.` : `Stock clip. Content not AI-analysed.`,
    tags: [],
    time_of_day: "unknown",
    weather: "unknown",
    motion: "static",
    mood: "neutral",
    has_aircraft: false,
    has_people: false,
    aviation_relevance: "low",
    use_for: [],
    avoid_when: [],
    placement_hint: "Review manually — AI tagging unavailable for this file.",
  };
}

async function processFile(filePath: string, existing: Map<number, VideoEntry>): Promise<VideoEntry | null> {
  const fileName = basename(filePath);
  const pexelsId = parsePexelsId(fileName);
  if (!pexelsId) {
    console.warn(`[skip] ${fileName}: cannot parse Pexels id`);
    return null;
  }
  if (existing.has(pexelsId)) {
    console.log(`[skip] ${fileName}: entry already exists for pexels_id ${pexelsId}`);
    return null;
  }

  console.log(`[process] ${fileName}`);
  const [probe, meta] = await Promise.all([ffprobe(filePath), fetchPexelsMeta(pexelsId)]);

  const orientation = deriveOrientation(probe.width, probe.height);
  const slug = (meta && slugFromPexelsUrl(meta.url)) ?? slugify(`pexels-${pexelsId}`);
  const newStem = `${pexelsId}-${slug}`;
  const newFileName = `${newStem}.mp4`;
  const newPath = join(VIDEOS_DIR, newFileName);

  let tags: TagResult | null = null;
  try {
    const frame = await extractKeyframe(filePath, probe.duration_ms);
    tags = await tagWithGemini(frame, { duration_ms: probe.duration_ms, orientation });
  } catch (err) {
    console.warn(`[frame] extraction failed for ${fileName}: ${(err as Error).message}`);
  }
  if (!tags) tags = fallbackTags(meta, probe, orientation);

  if (filePath !== newPath) {
    if (existsSync(newPath)) {
      console.warn(`[rename] target exists, keeping original name: ${newFileName}`);
    } else {
      await rename(filePath, newPath);
      console.log(`[rename] ${fileName} → ${newFileName}`);
    }
  }
  const finalName = existsSync(newPath) ? newFileName : fileName;

  return {
    id: basename(finalName, extname(finalName)),
    file: `videos/${finalName}`,
    pexels_id: pexelsId,
    pexels_url: meta?.url ?? null,
    photographer: meta?.user.name ?? null,
    photographer_url: meta?.user.url ?? null,
    duration_ms: probe.duration_ms,
    width: probe.width,
    height: probe.height,
    fps: probe.fps,
    orientation,
    codec: probe.codec,
    size_bytes: probe.size_bytes,
    has_audio: probe.has_audio,
    ...tags,
  };
}

async function main(): Promise<void> {
  if (!existsSync(VIDEOS_DIR)) {
    console.error(`videos dir not found: ${VIDEOS_DIR}`);
    process.exit(1);
  }

  const lib = await loadLibrary();
  const existingByPexelsId = new Map<number, VideoEntry>();
  const existingFiles = new Set<string>();
  for (const entry of lib.entries) {
    if (entry.pexels_id !== null) existingByPexelsId.set(entry.pexels_id, entry);
    existingFiles.add(basename(entry.file));
  }

  const all = await readdir(VIDEOS_DIR);
  const candidates = all
    .filter((f) => f.toLowerCase().endsWith(".mp4"))
    .filter((f) => !existingFiles.has(f));

  if (candidates.length === 0) {
    console.log("Nothing new to catalogue.");
    return;
  }
  console.log(`Found ${candidates.length} new video(s).`);

  const added: VideoEntry[] = [];
  for (const file of candidates) {
    try {
      const entry = await processFile(join(VIDEOS_DIR, file), existingByPexelsId);
      if (entry) {
        added.push(entry);
        if (entry.pexels_id !== null) existingByPexelsId.set(entry.pexels_id, entry);
      }
    } catch (err) {
      console.error(`[error] ${file}: ${(err as Error).message}`);
    }
  }

  if (added.length === 0) {
    console.log("No entries added.");
    return;
  }

  lib.entries.push(...added);
  lib.$schema_note = SCHEMA_NOTE;
  await saveLibrary(lib);
  console.log(`\nAdded ${added.length} entry/entries to ${LIBRARY_PATH}`);
  for (const e of added) console.log(`  - ${e.id} (${e.category}, ${e.orientation}, ${Math.round(e.duration_ms / 1000)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
