import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { SpeechMark } from "../pipeline/types.js";

const API_BASE = process.env.ELEVENLABS_API_BASE ?? "https://api.elevenlabs.io";
// Preferred voices (override with ELEVENLABS_VOICE_ID):
//   Adam   pNInz6obpgDQGcFmaJgB  — default (deep American narrator)
//   Todd   g14YnDYCsy3k7XLlcKlO  — alt
//   Jon    Cz0K1kOv9tD8l0b5Qu53  — alt
//   Andy   CbRiJXXYVxEnJjySwh4y  — alt
//   Rachel 21m00Tcm4TlvDq8ikWAM  — clear American female
const DEFAULT_VOICE = process.env.ELEVENLABS_VOICE_ID ?? "pNInz6obpgDQGcFmaJgB";
const DEFAULT_MODEL = process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2";
const DEFAULT_FORMAT = process.env.ELEVENLABS_OUTPUT_FORMAT ?? "mp3_44100_128";

type Alignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};

type TtsResponse = {
  audio_base64: string;
  alignment: Alignment;
  normalized_alignment?: Alignment;
};

export type SynthesisResult = {
  voiceMp3Path: string;
  speechMarks: SpeechMark[];
};

export async function synthesize(
  text: string,
  opts: {
    mp3Path: string;
    marksPath?: string;
    voiceId?: string;
    modelId?: string;
  } = { mp3Path: "out/voice.mp3" },
): Promise<SynthesisResult> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ELEVENLABS_API_KEY is not set. Add it to .claude/settings.local.json under env.",
    );
  }
  const voiceId = opts.voiceId ?? DEFAULT_VOICE;
  const modelId = opts.modelId ?? DEFAULT_MODEL;

  await mkdir(dirname(opts.mp3Path), { recursive: true });

  const url = `${API_BASE}/v1/text-to-speech/${voiceId}/with-timestamps?output_format=${DEFAULT_FORMAT}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ text, model_id: modelId }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`ElevenLabs ${res.status}: ${body.slice(0, 500)}`);
  }
  const payload = (await res.json()) as TtsResponse;

  const audio = Buffer.from(payload.audio_base64, "base64");
  await writeFile(opts.mp3Path, audio);

  const speechMarks = alignmentToSpeechMarks(text, payload.alignment);

  if (opts.marksPath) {
    await mkdir(dirname(opts.marksPath), { recursive: true });
    await writeFile(opts.marksPath, JSON.stringify(speechMarks, null, 2));
  }

  return { voiceMp3Path: opts.mp3Path, speechMarks };
}

// ElevenLabs returns per-character timing. Polly-style captions need
// per-word (and per-sentence) marks, so collapse the character stream into
// word runs keyed on whitespace boundaries.
function alignmentToSpeechMarks(text: string, alignment: Alignment): SpeechMark[] {
  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds;
  const ends = alignment.character_end_times_seconds;
  if (chars.length !== starts.length || chars.length !== ends.length) {
    throw new Error("ElevenLabs alignment arrays have mismatched lengths");
  }

  const marks: SpeechMark[] = [];

  type Run = { value: string; startIdx: number; startMs: number; endMs: number };
  let wordRun: Run | null = null;
  let sentenceRun: Run | null = null;

  const flushWord = () => {
    if (!wordRun) return;
    marks.push({
      time: Math.round(wordRun.startMs),
      type: "word",
      start: wordRun.startIdx,
      end: wordRun.startIdx + wordRun.value.length,
      value: wordRun.value,
    });
    wordRun = null;
  };
  const flushSentence = () => {
    if (!sentenceRun) return;
    const trimmed = sentenceRun.value.trim();
    if (trimmed.length > 0) {
      marks.push({
        time: Math.round(sentenceRun.startMs),
        type: "sentence",
        start: sentenceRun.startIdx,
        end: sentenceRun.startIdx + sentenceRun.value.length,
        value: trimmed,
      });
    }
    sentenceRun = null;
  };

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const s = starts[i];
    const e = ends[i];
    if (c === undefined || s === undefined || e === undefined) continue;
    const startMs = s * 1000;
    const endMs = e * 1000;
    const isSpace = /\s/.test(c);
    const isWordChar = /[\p{L}\p{N}'’-]/u.test(c);
    const isSentenceEnd = /[.!?]/.test(c);

    if (isWordChar) {
      if (!wordRun) wordRun = { value: "", startIdx: i, startMs, endMs };
      wordRun.value += c;
      wordRun.endMs = endMs;
    } else if (wordRun) {
      flushWord();
    }

    if (!sentenceRun && !isSpace) {
      sentenceRun = { value: "", startIdx: i, startMs, endMs };
    }
    if (sentenceRun) {
      sentenceRun.value += c;
      sentenceRun.endMs = endMs;
      if (isSentenceEnd) flushSentence();
    }
  }

  flushWord();
  flushSentence();

  marks.sort((a, b) => a.time - b.time);
  return marks;
}
