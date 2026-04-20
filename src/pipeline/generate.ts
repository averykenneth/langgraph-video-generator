import "./env.js";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { TopicSchema, type Scene, type Script, type Topic } from "./types.js";
import { Timer } from "./timing.js";
import { generateScript } from "../providers/openai.js";
import { synthesize } from "../providers/google-tts.js";
import { generateBroll } from "../providers/veo.js";
import { generateImage } from "../providers/nanobanana.js";
import { searchStockVideo, searchStockImage } from "../providers/stock.js";

const TopicsFileSchema = z.object({ topics: z.array(TopicSchema) });

const PUBLIC_DIR = process.env.REMOTION_PUBLIC_DIR ?? "public";

async function loadTopic(slug: string): Promise<Topic> {
  const raw = await readFile("topics.yaml", "utf8");
  const parsed = TopicsFileSchema.parse(parseYaml(raw));
  const topic = parsed.topics.find((t) => t.slug === slug);
  if (!topic) {
    throw new Error(
      `Topic "${slug}" not found. Available: ${parsed.topics.map((t) => t.slug).join(", ")}`,
    );
  }
  return topic;
}

async function persistScript(script: Script): Promise<void> {
  await writeFile("script.json", JSON.stringify(script, null, 2));
}

function printMusicSuggestions(script: Script): void {
  console.log("");
  console.log("Music suggestions — add manually in TikTok sounds / YouTube Studio Creator Music:");
  script.music_suggestions.forEach((m, i) => {
    console.log(`  ${i + 1}. "${m.query}"  [${m.platform}]`);
    console.log(`     vibe: ${m.vibe}`);
    console.log(`     why:  ${m.rationale}`);
  });
  console.log("");
}

async function generateVoice(script: Script, timer: Timer): Promise<void> {
  const mp3Path = join(PUBLIC_DIR, "voice", `${script.slug}.mp3`);
  const marksPath = join(PUBLIC_DIR, "speech_marks", `${script.slug}.json`);
  console.log(`[voice] synthesizing ${mp3Path}`);
  await timer.time("voice_synthesis", () =>
    synthesize(script.full_narration, { mp3Path, marksPath }),
  );
  console.log(`[voice] done`);
}

async function resolveBrollScene(
  scene: Scene,
  dir: string,
  opts: { fast: boolean; stockOnly: boolean; aiOnly: boolean },
  timer: Timer,
): Promise<void> {
  if (scene.visual.kind !== "broll") return;
  const outputPath = join(dir, `${scene.id}.mp4`);
  const duration = Math.max(2, Math.round(scene.end_seconds - scene.start_seconds));
  const { search_query, prompt } = scene.visual;

  if (!opts.aiOnly) {
    try {
      const found = await timer.time(
        "broll_stock_search",
        () =>
          searchStockVideo({
            query: search_query,
            outputPath,
            durationSeconds: duration,
            orientation: "portrait",
          }),
        { sceneId: scene.id, query: search_query },
      );
      if (found) {
        console.log(`[broll] ${scene.id}: stock hit ("${search_query}")`);
        return;
      }
      console.log(`[broll] ${scene.id}: stock miss, falling back to Veo`);
    } catch (err) {
      console.warn(`[broll] ${scene.id}: stock error (${(err as Error).message}), falling back to Veo`);
    }
  }

  if (opts.stockOnly) {
    console.warn(`[broll] ${scene.id}: no stock match and --stock-only set — scene will have no footage`);
    return;
  }

  console.log(`[broll] ${scene.id}: Veo ${opts.fast ? "fast" : "standard"} (${duration}s)`);
  try {
    await timer.time(
      "broll_veo",
      () =>
        generateBroll({
          prompt,
          outputPath,
          durationSeconds: duration,
          aspectRatio: "9:16",
          fast: opts.fast,
        }),
      { sceneId: scene.id, fast: opts.fast, durationSeconds: duration },
    );
  } catch (err) {
    console.warn(`[broll] ${scene.id}: Veo failed (${(err as Error).message}) — scene will have no footage`);
  }
}

async function generateAllBroll(
  script: Script,
  opts: { fast: boolean; stockOnly: boolean; aiOnly: boolean },
  timer: Timer,
): Promise<void> {
  const brollScenes = script.scenes.filter((s) => s.visual.kind === "broll");
  if (brollScenes.length === 0) return;
  const dir = join(PUBLIC_DIR, "broll", script.slug);
  await mkdir(dir, { recursive: true });
  await Promise.all(brollScenes.map((scene) => resolveBrollScene(scene, dir, opts, timer)));
  console.log(`[broll] done (${brollScenes.length} scenes)`);
}

async function generateThumbnail(
  script: Script,
  opts: { stockOnly: boolean; aiOnly: boolean },
  timer: Timer,
): Promise<void> {
  const outputPath = join(PUBLIC_DIR, "thumbnails", `${script.slug}-bg.png`);

  if (!opts.aiOnly) {
    try {
      const found = await timer.time(
        "thumbnail_stock_search",
        () =>
          searchStockImage({
            query: script.thumbnail_search_query,
            outputPath,
            orientation: "landscape",
          }),
        { query: script.thumbnail_search_query },
      );
      if (found) {
        console.log(`[thumbnail] stock hit ("${script.thumbnail_search_query}")`);
        return;
      }
      console.log(`[thumbnail] stock miss, falling back to nano-banana`);
    } catch (err) {
      console.warn(`[thumbnail] stock error (${(err as Error).message}), falling back to nano-banana`);
    }
  }

  if (opts.stockOnly) {
    console.warn(`[thumbnail] no stock match and --stock-only set — thumbnail will have no background`);
    return;
  }

  console.log(`[thumbnail] nano-banana ${outputPath}`);
  try {
    await timer.time("thumbnail_nanobanana", () =>
      generateImage({
        prompt: script.thumbnail_prompt,
        outputPath,
        aspectRatio: "16:9",
      }),
    );
  } catch (err) {
    console.warn(
      `[thumbnail] nano-banana failed (${(err as Error).message}) — thumbnail will have no background`,
    );
  }
}

async function generateAllInstruments(script: Script, timer: Timer): Promise<void> {
  const imageScenes = script.scenes.filter((s) => s.visual.kind === "image");
  if (imageScenes.length === 0) return;
  const dir = join(PUBLIC_DIR, "images", script.slug);
  await mkdir(dir, { recursive: true });
  await Promise.all(
    imageScenes.map(async (scene) => {
      if (scene.visual.kind !== "image") return;
      const outputPath = join(dir, `${scene.id}.png`);
      console.log(`[image] ${scene.id}: nano-banana`);
      try {
        await timer.time(
          "instrument_nanobanana",
          () =>
            generateImage({
              prompt: scene.visual.kind === "image" ? scene.visual.prompt : "",
              outputPath,
              aspectRatio: "9:16",
            }),
          { sceneId: scene.id },
        );
      } catch (err) {
        console.warn(
          `[image] ${scene.id}: nano-banana failed (${(err as Error).message}) — scene will have no image`,
        );
      }
    }),
  );
  console.log(`[image] done (${imageScenes.length} scenes)`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      topic: { type: "string", short: "t" },
      "skip-voice": { type: "boolean", default: false },
      "skip-broll": { type: "boolean", default: false },
      "skip-thumbnail": { type: "boolean", default: false },
      "skip-images": { type: "boolean", default: false },
      standard: { type: "boolean", default: false },
      "stock-only": { type: "boolean", default: false },
      "ai-only": { type: "boolean", default: false },
    },
  });

  if (!values.topic) {
    console.error(
      "Usage: npm run generate -- --topic <slug> [--skip-voice] [--skip-broll] [--skip-thumbnail] [--standard] [--stock-only] [--ai-only]",
    );
    process.exit(1);
  }
  if (values["stock-only"] && values["ai-only"]) {
    console.error("--stock-only and --ai-only are mutually exclusive");
    process.exit(1);
  }

  const topic = await loadTopic(values.topic);
  console.log(`[pipeline] ${topic.slug}: "${topic.title}" (${topic.duration_seconds}s, ${topic.platform})`);

  const timer = new Timer(`generate-${topic.slug}`);

  const script = await timer.time("claude_script_generation", () => generateScript(topic));
  await timer.time("persist_script_json", () => persistScript(script));
  console.log(`[pipeline] script: ${script.scenes.length} scenes, ${script.full_narration.split(/\s+/).length} words`);

  const sourceOpts = {
    stockOnly: values["stock-only"] ?? false,
    aiOnly: values["ai-only"] ?? false,
  };

  const tasks: Promise<void>[] = [];
  if (!values["skip-voice"]) tasks.push(generateVoice(script, timer));
  if (!values["skip-broll"]) {
    tasks.push(generateAllBroll(script, { fast: !values.standard, ...sourceOpts }, timer));
  }
  if (!values["skip-thumbnail"]) tasks.push(generateThumbnail(script, sourceOpts, timer));
  if (!values["skip-images"]) tasks.push(generateAllInstruments(script, timer));

  await timer.time("assets_parallel_fanout", () => Promise.all(tasks));
  printMusicSuggestions(script);

  const timingPath = await timer.flush();
  timer.printSummary();
  console.log(`[pipeline] timing log: ${timingPath}`);
  console.log(`[pipeline] complete. Review via: npm run studio`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
