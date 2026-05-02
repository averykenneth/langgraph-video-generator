import "./env.js";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { TopicSchema, type Script, type SpeechMark, type Topic } from "./types.js";
import { Timer } from "./timing.js";
import { generateScript } from "../providers/openai.js";
import { synthesize } from "../providers/elevenlabs.js";
import { findVideoById, VIDEO_LIBRARY } from "./video-library.js";
import {
  deriveDisplayMode,
  findSourceImageById,
  SOURCE_IMAGE_LIBRARY,
} from "./source-image-library.js";
import { findSongById, SONGS_LIBRARY } from "./songs-library.js";
import {
  incrementUsageForScript,
  loadAssetUsage,
  saveAssetUsage,
} from "./asset-usage.js";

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
      const mode = deriveDisplayMode(entry);
      // Detail images (diagrams, plates, labeled illustrations) render with
      // fit=contain + a very subtle zoom so readable text isn't cropped. Ambient
      // photos default to fit=cover with a gentle Ken-Burns zoom. Scenes may
      // still override either via the script generator.
      const fit = scene.visual.fit ?? (mode === "detail" ? "contain" : "cover");
      const zoom =
        scene.zoom ??
        (mode === "detail" ? { from: 1.0, to: 1.03 } : { from: 1.0, to: 1.06 });
      return {
        ...scene,
        zoom,
        visual: { ...scene.visual, file: entry.file, fit },
      };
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

  if (script.music?.song_id && !findSongById(script.music.song_id)) {
    errors.push(
      `music.song_id "${script.music.song_id}" not in songs library. Available: ${SONGS_LIBRARY.map((s) => s.id).join(", ") || "(none)"}`,
    );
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

async function generateVoice(
  script: Script,
  timer: Timer,
): Promise<{ marks: SpeechMark[]; durationSeconds: number }> {
  const mp3Path = join(PUBLIC_DIR, "voice", `${script.slug}.mp3`);
  const marksPath = join(PUBLIC_DIR, "speech_marks", `${script.slug}.json`);
  console.log(`[voice] synthesizing ${mp3Path}`);
  const result = await timer.time("voice_synthesis", () =>
    synthesize(script.full_narration, { mp3Path, marksPath }),
  );
  const lastMark = result.speechMarks[result.speechMarks.length - 1];
  const lastMs = lastMark ? lastMark.time : 0;
  // Alignment's last character end gives a tighter tail, but ms of the last word is close enough.
  const durationSeconds = Math.max(1, lastMs / 1000 + 0.6);
  console.log(`[voice] done (${durationSeconds.toFixed(2)}s)`);
  return { marks: result.speechMarks, durationSeconds };
}

// Aligns each scene to the actual TTS timing. GPT-5 timestamps are estimates;
// after synthesis, pin scene boundaries to the first word of each scene's narration
// in the speech marks, and stretch the last scene to cover the full voice track.
export function retimeScenesToSpeechMarks(
  script: Script,
  marks: SpeechMark[],
  voiceDurationSeconds: number,
): Script {
  const words = marks.filter((m) => m.type === "word");
  if (words.length === 0 || script.scenes.length === 0) return script;

  const full = script.full_narration;
  let cursor = 0;
  const starts: number[] = [];
  for (const scene of script.scenes) {
    const narration = scene.narration.trim();
    if (!narration) {
      starts.push(starts[starts.length - 1] ?? 0);
      continue;
    }
    const idx = full.indexOf(narration, cursor);
    if (idx < 0) {
      // Can't locate narration exactly — keep GPT's original estimate.
      starts.push(scene.start_seconds);
      continue;
    }
    const firstWord = words.find((w) => (w.start ?? -1) >= idx);
    starts.push(firstWord ? firstWord.time / 1000 : scene.start_seconds);
    cursor = idx + narration.length;
  }

  const retimed = script.scenes.map((scene, i) => {
    const startSec = starts[i] ?? scene.start_seconds;
    const endSec = i + 1 < starts.length ? starts[i + 1]! : voiceDurationSeconds;
    return { ...scene, start_seconds: startSec, end_seconds: endSec };
  });

  return { ...script, scenes: retimed };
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
      brief: { type: "string", short: "b" },
      "skip-voice": { type: "boolean", default: false },
    },
  });

  if (!values.topic) {
    console.error(
      "Usage: npm run generate -- --topic <slug> [--brief <path.md>] [--skip-voice]",
    );
    process.exit(1);
  }

  const topic = await loadTopic(values.topic);
  let brief: string | undefined;
  if (values.brief) {
    brief = await readFile(values.brief, "utf8");
    console.log(`[pipeline] brief: ${values.brief} (${brief.length} chars)`);
  }
  console.log(`[pipeline] ${topic.slug}: "${topic.title}" (${topic.duration_seconds}s, ${topic.platform})`);
  console.log(
    `[pipeline] libraries: ${VIDEO_LIBRARY.length} videos, ${SOURCE_IMAGE_LIBRARY.length} source images`,
  );

  const timer = new Timer(`generate-${topic.slug}`);

  const usage = loadAssetUsage();
  const trackedVideos = Object.keys(usage.videos).length;
  const trackedImages = Object.keys(usage.images).length;
  console.log(
    `[pipeline] asset-usage: ${trackedVideos} videos / ${trackedImages} images previously used`,
  );

  const rawScript = await timer.time("claude_script_generation", () => generateScript(topic, usage, brief));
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

  if (script.music) {
    const song = findSongById(script.music.song_id);
    const gain = script.music.gain_db ?? song?.default_gain_db ?? -22;
    console.log(
      `[pipeline] music bed → "${script.music.song_id}" @ ${gain} dB${script.music.rationale ? ` — ${script.music.rationale}` : ""}`,
    );
  } else {
    console.log(`[pipeline] music bed → (none — script omitted music field)`);
  }

  incrementUsageForScript(usage, script);
  await saveAssetUsage(usage);
  console.log(`[pipeline] asset-usage: counted this script — public/asset-usage.json updated`);

  let finalScript = script;
  if (!values["skip-voice"]) {
    const { marks, durationSeconds } = await generateVoice(script, timer);
    const retimed = retimeScenesToSpeechMarks(script, marks, durationSeconds);
    const estimated = script.scenes.at(-1)?.end_seconds ?? 0;
    console.log(
      `[pipeline] retimed scenes to voice track (estimated ${estimated.toFixed(2)}s → actual ${durationSeconds.toFixed(2)}s)`,
    );
    await persistScript(retimed);
    finalScript = retimed;
  }
  printMusicSuggestions(finalScript);

  const timingPath = await timer.flush();
  timer.printSummary();
  console.log(`[pipeline] timing log: ${timingPath}`);
  console.log(`[pipeline] complete. Review via: npm run studio`);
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
