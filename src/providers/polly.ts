import {
  PollyClient,
  SynthesizeSpeechCommand,
  type Engine,
  type VoiceId,
} from "@aws-sdk/client-polly";
import { createWriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { SpeechMark } from "../pipeline/types.js";

const ENGINE = (process.env.POLLY_ENGINE ?? process.env.AWS_POLLY_ENGINE ?? "generative") as Engine;
const VOICE = (process.env.POLLY_DEFAULT_VOICE ?? process.env.AWS_POLLY_DEFAULT_VOICE ?? "Ruth") as VoiceId;
const REGION = process.env.AWS_REGION ?? "us-east-1";

// Speech marks are only supported on `standard` and `neural`. `generative` and
// `long-form` return a ValidationException. When the audio engine is one of
// those, fall back to `neural` for the marks call. The text is identical so
// timing drift is small (usually <10%) — acceptable for word-level captions.
const MARKS_ENGINE: Engine =
  ENGINE === "generative" || ENGINE === "long-form" ? "neural" : ENGINE;

const client = new PollyClient({ region: REGION });

export type SynthesisResult = {
  voiceMp3Path: string;
  speechMarks: SpeechMark[];
};

export async function synthesize(
  text: string,
  opts: { mp3Path: string; marksPath?: string; voiceId?: VoiceId; engine?: Engine } = {
    mp3Path: "out/voice.mp3",
  },
): Promise<SynthesisResult> {
  const voiceId = opts.voiceId ?? VOICE;
  const engine = opts.engine ?? ENGINE;

  await mkdir(dirname(opts.mp3Path), { recursive: true });

  const audioResponse = await client.send(
    new SynthesizeSpeechCommand({
      Text: text,
      OutputFormat: "mp3",
      VoiceId: voiceId,
      Engine: engine,
    }),
  );
  if (!audioResponse.AudioStream) {
    throw new Error("Polly returned no audio stream");
  }
  await pipeline(audioResponse.AudioStream as Readable, createWriteStream(opts.mp3Path));

  const marksResponse = await client.send(
    new SynthesizeSpeechCommand({
      Text: text,
      OutputFormat: "json",
      VoiceId: voiceId,
      Engine: MARKS_ENGINE,
      SpeechMarkTypes: ["word", "sentence"],
    }),
  );
  if (!marksResponse.AudioStream) {
    throw new Error("Polly returned no speech marks stream");
  }

  const chunks: Buffer[] = [];
  for await (const chunk of marksResponse.AudioStream as Readable) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  const speechMarks: SpeechMark[] = raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as SpeechMark);

  if (opts.marksPath) {
    await mkdir(dirname(opts.marksPath), { recursive: true });
    await writeFile(opts.marksPath, JSON.stringify(speechMarks, null, 2));
  }

  return { voiceMp3Path: opts.mp3Path, speechMarks };
}
