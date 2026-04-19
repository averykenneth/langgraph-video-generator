import { z } from "zod";

export const TopicSchema = z.object({
  slug: z.string(),
  title: z.string(),
  angle: z.string(),
  audience: z.string(),
  duration_seconds: z.number(),
  platform: z.enum(["short", "long", "both"]),
  key_points: z.array(z.string()),
  assets: z
    .object({
      simulator_frequency: z.string().optional(),
      chart: z.string().optional(),
    })
    .optional(),
});
export type Topic = z.infer<typeof TopicSchema>;

export const SceneSchema = z.object({
  id: z.string(),
  narration: z.string(),
  start_seconds: z.number(),
  end_seconds: z.number(),
  visual: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("broll"),
      prompt: z.string(),
      search_query: z.string(),
    }),
    z.object({ kind: z.literal("component"), name: z.string(), props: z.record(z.unknown()) }),
    z.object({ kind: z.literal("simulator"), frequency: z.string().optional() }),
    z.object({ kind: z.literal("chart"), chart_id: z.string() }),
  ]),
});
export type Scene = z.infer<typeof SceneSchema>;

export const ScriptSchema = z.object({
  slug: z.string(),
  title: z.string(),
  hook: z.string(),
  scenes: z.array(SceneSchema),
  full_narration: z.string(),
  youtube: z.object({
    title: z.string(),
    description: z.string(),
    tags: z.array(z.string()),
  }),
  tiktok: z.object({
    caption: z.string(),
    hashtags: z.array(z.string()),
  }),
  thumbnail_prompt: z.string(),
  thumbnail_search_query: z.string(),
  music_suggestions: z
    .array(
      z.object({
        query: z.string(),
        vibe: z.string(),
        platform: z.enum(["tiktok", "youtube", "both"]),
        rationale: z.string(),
      }),
    )
    .length(3),
});
export type Script = z.infer<typeof ScriptSchema>;

export const SpeechMarkSchema = z.object({
  time: z.number(),
  type: z.enum(["word", "sentence", "viseme", "ssml"]),
  start: z.number().optional(),
  end: z.number().optional(),
  value: z.string(),
});
export type SpeechMark = z.infer<typeof SpeechMarkSchema>;

export type PipelineArtifacts = {
  script: Script;
  voiceMp3Path: string;
  speechMarks: SpeechMark[];
  brollPaths: Record<string, string>;
  simulatorPath?: string;
  thumbnailBgPath?: string;
  musicMp3Path?: string;
};
