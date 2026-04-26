import { z } from "zod";
import { DemoPromoScriptSchema } from "./demo-promo-types.js";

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

export const SfxCueSchema = z.object({
  at_ms: z.number().min(0),
  kind: z.string().min(1),
  gain_db: z.number().min(-24).max(0).optional(),
});
export type SfxCue = z.infer<typeof SfxCueSchema>;

export const ZoomSchema = z.object({
  from: z.number().min(0.5).max(3),
  to: z.number().min(0.5).max(3),
  focal: z.tuple([z.number(), z.number()]).optional(),
});
export type Zoom = z.infer<typeof ZoomSchema>;

export const TRANSITIONS = ["cut", "fade", "whoosh", "whip", "flash"] as const;
export const TransitionSchema = z.enum(TRANSITIONS);
export type Transition = z.infer<typeof TransitionSchema>;

export const SceneSchema = z.object({
  id: z.string(),
  narration: z.string(),
  start_seconds: z.number(),
  end_seconds: z.number(),
  visual: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("local_video"),
      id: z.string(),
      file: z.string().optional(),
      fit: z.enum(["cover", "contain"]).optional(),
    }),
    z.object({
      kind: z.literal("local_image"),
      id: z.string(),
      file: z.string().optional(),
      fit: z.enum(["cover", "contain"]).optional(),
    }),
    z.object({ kind: z.literal("simulator"), frequency: z.string().optional() }),
    z.object({ kind: z.literal("chart"), chart_id: z.string() }),
    z.object({
      kind: z.literal("broll"),
      prompt: z.string(),
      search_query: z.string(),
    }),
    z.object({
      kind: z.literal("image"),
      prompt: z.string(),
    }),
  ]),
  zoom: ZoomSchema.optional(),
  transition_in: TransitionSchema.optional(),
  emphasis_words: z.array(z.string()).optional(),
  sfx: z.array(SfxCueSchema).optional(),
  text_overlay: z
    .object({
      text: z.string(),
      style: z.enum(["title", "callout"]).optional(),
    })
    .optional(),
});
export type Scene = z.infer<typeof SceneSchema>;
export type TextOverlay = NonNullable<Scene["text_overlay"]>;

export const MusicBedSchema = z.object({
  song_id: z.string(),
  gain_db: z.number().min(-40).max(0).optional(),
  fade_in_ms: z.number().min(0).max(10000).optional(),
  fade_out_ms: z.number().min(0).max(10000).optional(),
  rationale: z.string().optional(),
});
export type MusicBed = z.infer<typeof MusicBedSchema>;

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
  thumbnail_image_id: z.string(),
  thumbnail_image_file: z.string().optional(),
  music: MusicBedSchema.optional(),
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
  // Optional end-roll cuña (sponsor stinger). Injected by `compose --cuna <slug>`,
  // never authored into script.json by the generator — keeps generated scripts
  // sponsor-agnostic.
  cuna_promo: DemoPromoScriptSchema.optional(),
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
