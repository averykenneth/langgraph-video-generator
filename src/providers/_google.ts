import { GoogleGenAI } from "@google/genai";

let cached: GoogleGenAI | null = null;

export function getGenAI(): GoogleGenAI {
  if (cached) return cached;

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    cached = new GoogleGenAI({ apiKey });
    return cached;
  }

  const project = process.env.GOOGLE_CLOUD_PROJECT;
  const location = process.env.GOOGLE_CLOUD_LOCATION ?? "us-central1";
  if (!project) {
    throw new Error(
      "Neither GEMINI_API_KEY nor GOOGLE_CLOUD_PROJECT is set. Provide one to call Veo / nano-banana.",
    );
  }
  cached = new GoogleGenAI({ vertexai: true, project, location });
  return cached;
}

export function describeBackend(): string {
  return process.env.GEMINI_API_KEY ? "gemini-api" : "vertex-ai";
}
