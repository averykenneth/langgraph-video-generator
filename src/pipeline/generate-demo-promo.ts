import "./env.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { parse as parseYaml } from "yaml";
import {
  DemoConfigSchema,
  type DemoBeat,
  type DemoConfig,
  type DemoPromoScript,
  type DemoSegment,
} from "./demo-promo-types.js";
import { synthesize } from "../providers/elevenlabs.js";
import type { SpeechMark } from "./types.js";

const PUBLIC_DIR = process.env.REMOTION_PUBLIC_DIR ?? "public";

async function loadConfig(slug: string): Promise<DemoConfig> {
  const path = `demos/${slug}.yaml`;
  const raw = await readFile(path, "utf8").catch(() => {
    throw new Error(`demo config not found at ${path}`);
  });
  const parsed = parseYaml(raw);
  return DemoConfigSchema.parse(parsed);
}

// Voice TTS reads the spoken form ("radialcoach dot com") so Adam pronounces
// the URL naturally. Captions show what humans read ("radialcoach.com"). We
// merge consecutive word marks that match the spoken phrase into a single
// word entry whose value is the display form.
function applyUrlRewrites(
  marks: SpeechMark[],
  rewrites: { spoken: string; display: string }[],
): SpeechMark[] {
  if (rewrites.length === 0) return marks;

  let working = [...marks];
  for (const rule of rewrites) {
    const tokens = rule.spoken
      .split(/\s+/)
      .map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ""))
      .filter(Boolean);
    if (tokens.length === 0) continue;

    const next: SpeechMark[] = [];
    for (let i = 0; i < working.length; i++) {
      const here = working[i]!;
      if (here.type !== "word") {
        // Sentence marks: rewrite display text inline so the chunked sentence
        // value stays consistent with the words it contains.
        if (here.type === "sentence") {
          const re = new RegExp(rule.spoken, "gi");
          next.push({ ...here, value: here.value.replace(re, rule.display) });
        } else {
          next.push(here);
        }
        continue;
      }

      // Try to match the token sequence starting at `i`.
      let matched = true;
      const matchedMarks: SpeechMark[] = [];
      let j = i;
      for (let k = 0; k < tokens.length && j < working.length; k++) {
        // Skip non-word marks between tokens, but words must align in order.
        while (j < working.length && working[j]!.type !== "word") {
          matchedMarks.push(working[j]!);
          j++;
        }
        const w = working[j];
        if (!w || w.type !== "word") {
          matched = false;
          break;
        }
        const norm = w.value.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (norm !== tokens[k]) {
          matched = false;
          break;
        }
        matchedMarks.push(w);
        j++;
      }

      if (matched && matchedMarks.length > 0) {
        const wordMatches = matchedMarks.filter((m) => m.type === "word");
        const first = wordMatches[0]!;
        const last = wordMatches[wordMatches.length - 1]!;
        next.push({
          time: first.time,
          type: "word",
          start: first.start,
          end: last.end,
          value: rule.display,
        });
        // Preserve any non-word marks that appeared between merged words.
        for (const m of matchedMarks) {
          if (m.type !== "word") next.push(m);
        }
        i = j - 1;
      } else {
        next.push(here);
      }
    }
    working = next;
  }

  return working;
}

// Find the first sentence mark whose value starts with `prefix` (case- and
// punctuation-insensitive). Returns its start time in seconds, or null.
function findSentenceStart(marks: SpeechMark[], prefix: string): number | null {
  const norm = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const wanted = norm(prefix);
  for (const m of marks) {
    if (m.type !== "sentence") continue;
    if (norm(m.value).startsWith(wanted)) {
      return m.time / 1000;
    }
  }
  return null;
}

function voiceEndSeconds(marks: SpeechMark[]): number {
  let last = 0;
  for (const m of marks) {
    if (m.type === "word" && m.time > last) last = m.time;
  }
  // Word marks store the start time only — pad a small tail so the voice
  // doesn't get clipped at the end. Most last words fade within ~0.6s.
  return last / 1000 + 0.6;
}

function resolveSegments(
  config: DemoConfig,
  marks: SpeechMark[],
  voiceEnd: number,
): DemoSegment[] {
  const anchored: { beat: DemoBeat; promoStart: number }[] = [];
  for (const beat of config.beats) {
    const start = findSentenceStart(marks, beat.sentence_starts_with);
    if (start === null) {
      throw new Error(
        `[demo-promo] beat anchor "${beat.sentence_starts_with}" not found in narration sentences`,
      );
    }
    anchored.push({ beat, promoStart: start });
  }

  // Sort by promoStart so out-of-order beats don't break end-time chaining.
  anchored.sort((a, b) => a.promoStart - b.promoStart);

  const segments: DemoSegment[] = anchored.map((entry, i) => {
    const next = anchored[i + 1];
    const promoEnd = next ? next.promoStart : voiceEnd;
    return {
      promo_start: entry.promoStart,
      promo_end: promoEnd,
      src_start: entry.beat.src_start,
      src_end: entry.beat.src_end,
      image_file: entry.beat.image_file,
      zoom: entry.beat.zoom,
      focal: entry.beat.focal,
      text: entry.beat.text,
      text_style: entry.beat.text_style,
      sfx: entry.beat.sfx,
    };
  });

  return segments;
}

async function main() {
  const { values } = parseArgs({
    options: { demo: { type: "string" } },
  });
  const slug = values.demo;
  if (!slug) {
    throw new Error("Usage: npm run generate:demo-promo -- --demo <slug>");
  }

  console.log(`[demo-promo] loading demos/${slug}.yaml`);
  const config = await loadConfig(slug);

  const mp3Path = join(PUBLIC_DIR, "voice", `${config.slug}.mp3`);
  const marksPath = join(PUBLIC_DIR, "speech_marks", `${config.slug}.json`);

  console.log(`[demo-promo] synthesizing voice → ${mp3Path}`);
  const tts = await synthesize(config.narration.trim(), {
    mp3Path,
    voiceId: config.voice_id,
  });

  const rewritten = applyUrlRewrites(tts.speechMarks, config.url_rewrites);
  await mkdir(dirname(marksPath), { recursive: true });
  await writeFile(marksPath, JSON.stringify(rewritten, null, 2));
  console.log(
    `[demo-promo] wrote ${marksPath} (${rewritten.length} marks; ${tts.speechMarks.length} pre-rewrite)`,
  );

  const voiceEnd = voiceEndSeconds(rewritten);
  const segments = resolveSegments(config, rewritten, voiceEnd);

  // Validate source ranges against the configured source dimensions only — we
  // can't probe the mp4 here without ffprobe; the renderer is the canonical
  // bound check. Surface obvious authoring errors though.
  for (const s of segments) {
    if (
      s.src_start !== undefined &&
      s.src_end !== undefined &&
      s.src_end <= s.src_start
    ) {
      throw new Error(
        `[demo-promo] segment at ${s.promo_start}s has src_end (${s.src_end}) <= src_start (${s.src_start})`,
      );
    }
    if (s.promo_end <= s.promo_start) {
      throw new Error(
        `[demo-promo] segment at ${s.promo_start}s has zero or negative duration after voice anchoring`,
      );
    }
  }

  const outroDuration = config.outro.duration_seconds;
  const totalSeconds = voiceEnd + outroDuration;

  const promoScript: DemoPromoScript = {
    slug: config.slug,
    title: config.title,
    width: config.width,
    height: config.height,
    fps: config.fps,
    total_seconds: totalSeconds,
    voice_duration: voiceEnd,
    source: config.source,
    music: config.music,
    segments,
    outro: {
      promo_start: voiceEnd,
      promo_end: totalSeconds,
      logo_image: config.outro.logo_image,
      headline_line1: config.outro.headline_line1,
      headline_line2: config.outro.headline_line2,
      url: config.outro.url,
      footer: config.outro.footer,
      accent_color: config.outro.accent_color,
      bg_video: config.outro.bg_video,
      sfx: config.outro.sfx,
    },
  };

  const outPath = `promos/${config.slug}.json`;
  await mkdir("promos", { recursive: true });
  await writeFile(outPath, JSON.stringify(promoScript, null, 2));
  console.log(`[demo-promo] wrote ${outPath}`);
  console.log(
    `[demo-promo] total ${totalSeconds.toFixed(2)}s (voice ${voiceEnd.toFixed(2)}s + outro ${outroDuration}s); ${segments.length} segments`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
