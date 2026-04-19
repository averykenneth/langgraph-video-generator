import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { getGenAI } from "./_google.js";

const MODEL = process.env.NANO_BANANA_MODEL ?? "gemini-2.5-flash-image";

export type ImageOptions = {
  prompt: string;
  outputPath: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
};

export async function generateImage(opts: ImageOptions): Promise<string> {
  const ai = getGenAI();
  const aspectHint = opts.aspectRatio
    ? ` The image must be composed for a ${opts.aspectRatio} aspect ratio.`
    : "";

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `${opts.prompt}${aspectHint}`,
    config: {
      responseModalities: ["IMAGE"],
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((p) => p.inlineData?.data);
  const data = imagePart?.inlineData?.data;
  if (!data) {
    throw new Error("nano-banana returned no image bytes");
  }

  await mkdir(dirname(opts.outputPath), { recursive: true });
  await writeFile(opts.outputPath, Buffer.from(data, "base64"));
  return opts.outputPath;
}

/** @deprecated Use generateImage */
export const generateThumbnailBackground = generateImage;
