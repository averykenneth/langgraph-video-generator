#!/usr/bin/env tsx
import "./env.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readdir, readFile, writeFile, rename } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { getGenAI } from "../providers/_google.js";

const execFileP = promisify(execFile);

const IMAGES_DIR = resolve("public/source_images");
const LIBRARY_PATH = join(IMAGES_DIR, "source_images.json");
const GEMINI_MODEL = process.env.IMAGE_TAGGER_MODEL ?? "gemini-2.5-flash";
const SUPPORTED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

type Orientation = "portrait" | "landscape" | "square";
type ImageType = "photo" | "diagram" | "chart" | "screenshot" | "illustration" | "mixed";
type ImageMood = "neutral" | "clean" | "cluttered" | "technical" | "cinematic";
type DisplayMode = "detail" | "ambient";

type ImageEntry = {
  id: string;
  file: string;
  content_sha256: string;
  original_filename: string;
  width: number;
  height: number;
  aspect_ratio: string;
  orientation: Orientation;
  format: string;
  size_bytes: number;
  subject: string;
  category: string;
  type: ImageType;
  description: string;
  tags: string[];
  text_content: string[];
  labeled: boolean;
  aviation_topic: string;
  best_for: string[];
  avoid_when: string[];
  mood: ImageMood;
  display_mode: DisplayMode;
};

type Library = {
  $schema_note?: string;
  entries: ImageEntry[];
};

const SCHEMA_NOTE =
  "Human-editable source-image library. Each entry describes one image in public/source_images/ — hand-curated aviation reference material (instruments, charts, cockpit photos, diagrams) usable as Remotion compositing sources, nano-banana img2img references, or backdrop plates. Fields: id (filename stem), file, content_sha256 (dedup key), original_filename, technical specs (width/height, aspect_ratio, orientation, format, size_bytes), and content metadata (subject, category, type, description, tags, text_content, labeled, aviation_topic, mood). Editorial fields (best_for, avoid_when) guide the script generator when picking a reference.";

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

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function formatFromExtAndCodec(ext: string, codec: string): string {
  const e = ext.toLowerCase().replace(".", "");
  if (e === "jpg" || e === "jpeg" || codec === "mjpeg") return "jpeg";
  if (e === "png" || codec === "png") return "png";
  if (e === "webp" || codec === "webp") return "webp";
  return codec || e;
}

function deriveOrientation(width: number, height: number): Orientation {
  if (height > width) return "portrait";
  if (width > height) return "landscape";
  return "square";
}

type ProbeResult = {
  width: number;
  height: number;
  codec: string;
  size_bytes: number;
};

async function ffprobe(filePath: string, sizeBytes: number): Promise<ProbeResult> {
  const { stdout } = await execFileP("ffprobe", [
    "-v", "error",
    "-print_format", "json",
    "-show_streams",
    filePath,
  ]);
  const data = JSON.parse(stdout) as {
    streams: Array<{ codec_type: string; codec_name: string; width?: number; height?: number }>;
  };
  const image = data.streams.find((s) => s.codec_type === "video");
  if (!image) throw new Error(`no image stream in ${filePath}`);
  return {
    width: image.width ?? 0,
    height: image.height ?? 0,
    codec: image.codec_name,
    size_bytes: sizeBytes,
  };
}

async function sha256(filePath: string): Promise<string> {
  const buf = await readFile(filePath);
  return createHash("sha256").update(buf).digest("hex");
}

const TAG_SCHEMA = {
  type: "object",
  properties: {
    suggested_slug: {
      type: "string",
      description: "Short kebab-case filename stem (no extension, lowercase, max 50 chars) describing the subject — e.g. 'vor-cdi-gauge', 'cessna-172-panel', 'ils-approach-plate-ksfo'.",
    },
    subject: { type: "string", description: "Terse noun phrase naming what the image depicts." },
    category: {
      type: "string",
      description: "One of: instrument, cockpit, chart, diagram, aircraft-exterior, airport, procedure-plate, screenshot, illustration, other",
    },
    type: { type: "string", enum: ["photo", "diagram", "chart", "screenshot", "illustration", "mixed"] },
    description: { type: "string", description: "1-2 factual sentences describing what is visible. No poetic language." },
    tags: { type: "array", items: { type: "string" }, description: "6-12 lowercase keywords (objects, concepts, aviation terms)." },
    text_content: {
      type: "array",
      items: { type: "string" },
      description: "Readable labels, titles, gauge readings, or chart text visible in the image. Empty array if no text.",
    },
    labeled: { type: "boolean", description: "True if the image has educational labels/callouts/annotations." },
    aviation_topic: {
      type: "string",
      description: "Kebab-case topic tag for pipeline lookup, e.g. 'vor-navigation', 'ils-approach', 'airspace-classes'. Use 'general' if unclear.",
    },
    best_for: {
      type: "array",
      items: { type: "string" },
      description: "2-4 concrete aviation-shorts scenarios where this image fits (e.g. 'explaining CDI needle deflection', 'hook visual for VOR basics').",
    },
    avoid_when: { type: "array", items: { type: "string" }, description: "1-2 anti-patterns." },
    mood: { type: "string", enum: ["neutral", "clean", "cluttered", "technical", "cinematic"] },
    display_mode: {
      type: "string",
      enum: ["detail", "ambient"],
      description: "How this image should be rendered on a 9:16 / 16:9 frame. 'detail' = content-dense (diagram, chart, approach plate, labeled illustration, UI screenshot) — cropping destroys meaning, so the renderer uses fit=contain and only a very subtle zoom. 'ambient' = photo or scenic image where cropping is fine and the renderer uses fit=cover with a gentle Ken-Burns zoom. Choose 'detail' whenever readable text, numbered callouts, gauge labels, or procedural diagrams are essential to understanding the image.",
    },
  },
  required: [
    "suggested_slug", "subject", "category", "type", "description", "tags",
    "text_content", "labeled", "aviation_topic", "best_for", "avoid_when", "mood",
    "display_mode",
  ],
};

type TagResult = {
  suggested_slug: string;
  subject: string;
  category: string;
  type: ImageType;
  description: string;
  tags: string[];
  text_content: string[];
  labeled: boolean;
  aviation_topic: string;
  best_for: string[];
  avoid_when: string[];
  mood: ImageMood;
  display_mode: DisplayMode;
};

async function tagWithGemini(filePath: string, format: string): Promise<TagResult | null> {
  try {
    const ai = getGenAI();
    const mime = format === "jpeg" ? "image/jpeg" : format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
    const bytes = await readFile(filePath);
    const prompt = `You are cataloguing a hand-curated reference image for an aviation / flight-training short-form video pipeline (YouTube Shorts, TikTok). These are source images — they get used as Remotion compositing backdrops, nano-banana img2img references, and teaching visuals.

Analyse this image and return structured metadata that will help the script generator pick this specific image over others in the library. Be concrete and observational — no poetic language. If an aviation concept is visible (e.g. CDI, VOR rose, ILS plate), name it precisely.

The 'suggested_slug' field is critical — it becomes the filename. Pick something short, aviation-specific, lowercase kebab-case, no extension.

The 'display_mode' field controls how the renderer frames the image on a 9:16 / 16:9 canvas:
- 'detail' — content-dense image where cropping destroys meaning. Use this for diagrams, charts, approach plates, labeled illustrations, UI screenshots, gauge diagrams, procedural figures, anything with readable text or numbered callouts that the viewer needs to see in full. The renderer will letterbox (fit=contain) and apply only a very subtle zoom so labels stay readable.
- 'ambient' — photo or scenic image where cropping is fine. Use this for cockpit photos, exterior aircraft shots, runways, skies, weather — anything the viewer consumes as atmosphere, not as reference. The renderer will crop-fill (fit=cover) with a gentle Ken-Burns zoom.
Choose 'detail' whenever readable text, numbered callouts, gauge labels, or procedural diagrams are essential to understanding the image.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: mime, data: bytes.toString("base64") } },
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

function fallbackTags(originalFilename: string): TagResult {
  const stem = basename(originalFilename, extname(originalFilename));
  return {
    suggested_slug: slugify(stem) || "source-image",
    subject: stem,
    category: "other",
    type: "photo",
    description: `Reference image (${originalFilename}). Content not AI-analysed — review manually.`,
    tags: [],
    text_content: [],
    labeled: false,
    aviation_topic: "general",
    best_for: [],
    avoid_when: [],
    mood: "neutral",
    display_mode: "ambient",
  };
}

function uniqueSlug(base: string, takenStems: Set<string>): string {
  if (!takenStems.has(base)) return base;
  let n = 2;
  while (takenStems.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

async function processFile(
  originalFileName: string,
  existing: Map<string, ImageEntry>,
  takenStems: Set<string>,
): Promise<ImageEntry | null> {
  const filePath = join(IMAGES_DIR, originalFileName);
  const ext = extname(originalFileName).toLowerCase();
  if (!SUPPORTED_EXT.has(ext)) {
    console.log(`[skip] ${originalFileName}: unsupported extension`);
    return null;
  }

  const hash = await sha256(filePath);
  if (existing.has(hash)) {
    console.log(`[skip] ${originalFileName}: content already catalogued as ${existing.get(hash)!.file}`);
    return null;
  }

  console.log(`[process] ${originalFileName}`);
  const { size } = await import("node:fs").then((m) => m.statSync(filePath));
  const probe = await ffprobe(filePath, size);
  const format = formatFromExtAndCodec(ext, probe.codec);
  const orientation = deriveOrientation(probe.width, probe.height);
  const g = gcd(probe.width, probe.height);
  const aspectRatio = g > 0 ? `${probe.width / g}:${probe.height / g}` : `${probe.width}x${probe.height}`;

  let tags = await tagWithGemini(filePath, format);
  if (!tags) tags = fallbackTags(originalFileName);

  const desiredExt = format === "jpeg" ? ".jpg" : `.${format}`;
  const baseStem = slugify(tags.suggested_slug) || slugify(basename(originalFileName, ext)) || "source-image";
  const finalStem = uniqueSlug(baseStem, takenStems);
  const finalName = `${finalStem}${desiredExt}`;
  const newPath = join(IMAGES_DIR, finalName);

  if (filePath !== newPath) {
    if (existsSync(newPath)) {
      console.warn(`[rename] target exists (${finalName}) — keeping original name`);
    } else {
      await rename(filePath, newPath);
      console.log(`[rename] ${originalFileName} → ${finalName}`);
    }
  }
  const effectiveName = existsSync(newPath) ? finalName : originalFileName;
  takenStems.add(basename(effectiveName, extname(effectiveName)));

  return {
    id: basename(effectiveName, extname(effectiveName)),
    file: `source_images/${effectiveName}`,
    content_sha256: hash,
    original_filename: originalFileName,
    width: probe.width,
    height: probe.height,
    aspect_ratio: aspectRatio,
    orientation,
    format,
    size_bytes: probe.size_bytes,
    subject: tags.subject,
    category: tags.category,
    type: tags.type,
    description: tags.description,
    tags: tags.tags,
    text_content: tags.text_content,
    labeled: tags.labeled,
    aviation_topic: tags.aviation_topic,
    best_for: tags.best_for,
    avoid_when: tags.avoid_when,
    mood: tags.mood,
    display_mode: tags.display_mode,
  };
}

async function main(): Promise<void> {
  if (!existsSync(IMAGES_DIR)) {
    console.error(`source_images dir not found: ${IMAGES_DIR}`);
    process.exit(1);
  }

  const lib = await loadLibrary();
  const existingByHash = new Map<string, ImageEntry>();
  const existingFiles = new Set<string>();
  const takenStems = new Set<string>();
  for (const entry of lib.entries) {
    existingByHash.set(entry.content_sha256, entry);
    existingFiles.add(basename(entry.file));
    takenStems.add(entry.id);
  }

  const all = await readdir(IMAGES_DIR);
  const candidates = all
    .filter((f) => SUPPORTED_EXT.has(extname(f).toLowerCase()))
    .filter((f) => !existingFiles.has(f));

  if (candidates.length === 0) {
    console.log("Nothing new to catalogue.");
    return;
  }
  console.log(`Found ${candidates.length} new image(s).`);

  const added: ImageEntry[] = [];
  for (const file of candidates) {
    try {
      const entry = await processFile(file, existingByHash, takenStems);
      if (entry) {
        added.push(entry);
        existingByHash.set(entry.content_sha256, entry);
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
  for (const e of added) {
    console.log(`  - ${e.id} (${e.category}/${e.type}, ${e.orientation}, ${e.width}x${e.height})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
