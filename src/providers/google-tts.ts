import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { SpeechMark } from "../pipeline/types.js";

const API_BASE = "https://texttospeech.googleapis.com/v1beta1";
const DEFAULT_VOICE = process.env.GOOGLE_TTS_VOICE ?? "en-US-Neural2-F";
const DEFAULT_LANG = process.env.GOOGLE_TTS_LANGUAGE ?? "en-US";
const DEFAULT_RATE = Number(process.env.GOOGLE_TTS_SPEAKING_RATE ?? "1.05");
const DEFAULT_PITCH = Number(process.env.GOOGLE_TTS_PITCH ?? "0");

type Timepoint = { markName: string; timeSeconds: number };
type SynthesizeResponse = { audioContent: string; timepoints?: Timepoint[] };

export type SynthesisResult = {
  voiceMp3Path: string;
  speechMarks: SpeechMark[];
};

export async function synthesize(
  text: string,
  opts: {
    mp3Path: string;
    marksPath?: string;
    voiceName?: string;
    languageCode?: string;
    speakingRate?: number;
  } = { mp3Path: "out/voice.mp3" },
): Promise<SynthesisResult> {
  const apiKey = process.env.GOOGLE_TTS_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Neither GOOGLE_TTS_API_KEY nor GEMINI_API_KEY is set. " +
        "Enable the Cloud Text-to-Speech API in your GCP project and use the same key.",
    );
  }
  const voiceName = opts.voiceName ?? DEFAULT_VOICE;
  const languageCode = opts.languageCode ?? DEFAULT_LANG;
  const speakingRate = opts.speakingRate ?? DEFAULT_RATE;

  await mkdir(dirname(opts.mp3Path), { recursive: true });

  const { ssml, words, sentences } = buildSsmlWithMarks(text);

  const res = await fetch(`${API_BASE}/text:synthesize?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { ssml },
      voice: { languageCode, name: voiceName },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate,
        pitch: DEFAULT_PITCH,
      },
      enableTimePointing: ["SSML_MARK"],
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google TTS ${res.status}: ${body.slice(0, 800)}`);
  }
  const payload = (await res.json()) as SynthesizeResponse;

  if (!payload.audioContent) {
    throw new Error("Google TTS returned no audioContent");
  }
  await writeFile(opts.mp3Path, Buffer.from(payload.audioContent, "base64"));

  const speechMarks = timepointsToSpeechMarks(payload.timepoints ?? [], words, sentences);

  if (opts.marksPath) {
    await mkdir(dirname(opts.marksPath), { recursive: true });
    await writeFile(opts.marksPath, JSON.stringify(speechMarks, null, 2));
  }

  return { voiceMp3Path: opts.mp3Path, speechMarks };
}

type Word = { idx: number; value: string; textOffset: number };
type Sentence = { value: string; textOffset: number; firstWordIdx: number };

// Wrap each word in <mark name="w_N"/>. We DON'T emit sentence marks because Google
// drops consecutive marks (an s_N mark right before w_0 gets no timepoint). Instead
// we derive sentence start times from the first word of each sentence.
function buildSsmlWithMarks(text: string): {
  ssml: string;
  words: Word[];
  sentences: Sentence[];
} {
  const words: Word[] = [];
  const sentences: Sentence[] = [];
  const re = /([\p{L}\p{N}][\p{L}\p{N}'’-]*)([^\p{L}\p{N}\s]*)/gu;

  let wordIdx = 0;
  let sentenceBuffer = "";
  let sentenceStart = 0;
  let sentenceFirstWord = -1;
  let ssml = "<speak>";
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    const word = match[1];
    const trailing = match[2] ?? "";
    const wordStart = match.index;
    if (!word) continue;

    if (sentenceFirstWord === -1) {
      sentenceFirstWord = wordIdx;
      sentenceStart = wordStart;
      sentenceBuffer = "";
    }

    ssml += `<mark name="w_${wordIdx}"/>${escapeSsml(word)}${escapeSsml(trailing)} `;
    words.push({ idx: wordIdx, value: word, textOffset: wordStart });
    sentenceBuffer += (sentenceBuffer ? " " : "") + word + trailing;
    wordIdx++;

    if (/[.!?]/.test(trailing)) {
      sentences.push({
        value: sentenceBuffer,
        textOffset: sentenceStart,
        firstWordIdx: sentenceFirstWord,
      });
      sentenceFirstWord = -1;
    }
  }

  if (sentenceFirstWord !== -1 && sentenceBuffer.length > 0) {
    sentences.push({
      value: sentenceBuffer,
      textOffset: sentenceStart,
      firstWordIdx: sentenceFirstWord,
    });
  }

  ssml += "</speak>";
  return { ssml, words, sentences };
}

function escapeSsml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function timepointsToSpeechMarks(
  timepoints: Timepoint[],
  words: Word[],
  sentences: Sentence[],
): SpeechMark[] {
  const secondsByWordIdx = new Map<number, number>();
  for (const tp of timepoints) {
    const m = /^w_(\d+)$/.exec(tp.markName);
    if (m) secondsByWordIdx.set(Number(m[1]), tp.timeSeconds);
  }

  const marks: SpeechMark[] = [];

  for (const w of words) {
    const seconds = secondsByWordIdx.get(w.idx);
    if (seconds === undefined) continue;
    marks.push({
      time: Math.round(seconds * 1000),
      type: "word",
      start: w.textOffset,
      end: w.textOffset + w.value.length,
      value: w.value,
    });
  }

  for (const s of sentences) {
    const seconds = secondsByWordIdx.get(s.firstWordIdx);
    if (seconds === undefined) continue;
    marks.push({
      time: Math.round(seconds * 1000),
      type: "sentence",
      start: s.textOffset,
      end: s.textOffset + s.value.length,
      value: s.value,
    });
  }

  marks.sort((a, b) => a.time - b.time);
  return marks;
}
