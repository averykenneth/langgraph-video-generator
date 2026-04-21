import "./env.js";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { TopicSchema, type Script, type Topic } from "./types.js";
import { Timer } from "./timing.js";
import { generateScript } from "../providers/openai.js";
import { synthesize } from "../providers/elevenlabs.js";
import { findVideoById, VIDEO_LIBRARY } from "./video-library.js";
import { findSourceImageById, SOURCE_IMAGE_LIBRARY } from "./source-image-library.js";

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

function resolveLocalReferences(script: Script): { script: Script; errors: string[] } {
  const errors: string[] = [];
  const scenes = script.scenes.map((scene) => {
    if (scene.visual.kind === "local_video") {
      const entry = findVideoById(scene.visual.id);
      if (!entry) {
        errors.push(
          `scene "${scene.id}": local_video id "${scene.visual.id}" not in video library. Available: ${VIDEO_LIBRARY.map((v) => v.id).join(", ") || "(none)"}`,
        );
        return scene;
      }
      return { ...scene, visual: { ...scene.visual, file: entry.file } };
    }
    if (scene.visual.kind === "local_image") {
      const entry = findSourceImageById(scene.visual.id);
      if (!entry) {
        errors.push(
          `scene "${scene.id}": local_image id "${scene.visual.id}" not in source image library. Available: ${SOURCE_IMAGE_LIBRARY.map((i) => i.id).join(", ") || "(none)"}`,
        );
        return scene;
      }
      return { ...scene, visual: { ...scene.visual, file: entry.file } };
    }
    return scene;
  });

  let thumbnailFile = script.thumbnail_image_file;
  if (script.thumbnail_image_id) {
    const thumb = findSourceImageById(script.thumbnail_image_id);
    if (!thumb) {
      errors.push(
        `thumbnail_image_id "${script.thumbnail_image_id}" not in source image library. Available: ${SOURCE_IMAGE_LIBRARY.map((i) => i.id).join(", ") || "(none)"}`,
      );
    } else {
      thumbnailFile = thumb.file;
    }
  }

  return {
    script: { ...script, scenes, thumbnail_image_file: thumbnailFile },
    errors,
  };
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

function reportLocalAssetUsage(script: Script): void {
  const counts = new Map<string, number>();
  for (const scene of script.scenes) {
    const k = scene.visual.kind;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const summary = [...counts.entries()].map(([k, n]) => `${k}:${n}`).join(", ");
  console.log(`[pipeline] scene visual mix — ${summary}`);
  for (const scene of script.scenes) {
    if (scene.visual.kind === "local_video" || scene.visual.kind === "local_image") {
      console.log(`  - ${scene.id} → ${scene.visual.kind} "${scene.visual.id}" (${scene.visual.file ?? "(unresolved)"})`);
    }
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      topic: { type: "string", short: "t" },
      "skip-voice": { type: "boolean", default: false },
    },
  });

  if (!values.topic) {
    console.error(
      "Usage: npm run generate -- --topic <slug> [--skip-voice]",
    );
    process.exit(1);
  }

  const topic = await loadTopic(values.topic);
  console.log(`[pipeline] ${topic.slug}: "${topic.title}" (${topic.duration_seconds}s, ${topic.platform})`);
  console.log(
    `[pipeline] libraries: ${VIDEO_LIBRARY.length} videos, ${SOURCE_IMAGE_LIBRARY.length} source images`,
  );

  const timer = new Timer(`generate-${topic.slug}`);

  const rawScript = await timer.time("claude_script_generation", () => generateScript(topic));
  const { script, errors } = resolveLocalReferences(rawScript);
  if (errors.length > 0) {
    console.error(`[pipeline] script references ${errors.length} unknown local asset(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    console.error(
      `[pipeline] aborting. Either add the missing assets (/update-video-library, /update-source-images-library) and rerun, or regenerate the script.`,
    );
    process.exit(1);
  }

  await timer.time("persist_script_json", () => persistScript(script));
  console.log(`[pipeline] script: ${script.scenes.length} scenes, ${script.full_narration.split(/\s+/).length} words`);
  reportLocalAssetUsage(script);

  if (!values["skip-voice"]) {
    await generateVoice(script, timer);
  }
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
