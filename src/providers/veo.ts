import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { getGenAI } from "./_google.js";

const DEFAULT_MODEL = process.env.VEO_MODEL ?? "veo-3.1-generate-preview";
const FAST_MODEL = process.env.VEO_FAST_MODEL ?? "veo-3.1-fast-generate-preview";

export type BrollOptions = {
  prompt: string;
  outputPath: string;
  durationSeconds?: number;
  aspectRatio?: "16:9" | "9:16";
  fast?: boolean;
};

const POLL_INTERVAL_MS = 5_000;
const POLL_TIMEOUT_MS = 10 * 60_000;

// Veo 3.1 enforces 4–8 second durations. Loop shorter clips in Remotion if a scene is < 4s.
const VEO_MIN_SECONDS = 4;
const VEO_MAX_SECONDS = 8;

export async function generateBroll(opts: BrollOptions): Promise<string> {
  const ai = getGenAI();
  const model = opts.fast ? FAST_MODEL : DEFAULT_MODEL;
  const requested = opts.durationSeconds ?? 5;
  const durationSeconds = Math.min(VEO_MAX_SECONDS, Math.max(VEO_MIN_SECONDS, requested));

  let operation = await ai.models.generateVideos({
    model,
    prompt: opts.prompt,
    config: {
      aspectRatio: opts.aspectRatio ?? "9:16",
      durationSeconds,
      numberOfVideos: 1,
    },
  });

  const started = Date.now();
  while (!operation.done) {
    if (Date.now() - started > POLL_TIMEOUT_MS) {
      throw new Error(`Veo operation timed out after ${POLL_TIMEOUT_MS / 1000}s`);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const video = operation.response?.generatedVideos?.[0]?.video;
  if (!video) {
    throw new Error("Veo returned no video in completed operation");
  }

  await mkdir(dirname(opts.outputPath), { recursive: true });
  await ai.files.download({ file: video, downloadPath: opts.outputPath });
  return opts.outputPath;
}
