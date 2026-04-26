import { z } from "zod";

const FocalSchema = z.union([
  z.literal("cursor"),
  z.object({ x: z.number(), y: z.number() }),
]);

const DemoSfxCueSchema = z.object({
  kind: z.string().min(1),
  at: z.number().min(0),
  gain_db: z.number().min(-24).max(0).optional(),
});

const TextStyleSchema = z.enum(["title", "caption", "hero"]);

// One entry from demos/<slug>.yaml. Each beat is anchored to a sentence in the
// narration — the generator finds that sentence in the TTS speech marks and
// uses its actual time as the beat's promo_start. That's how visuals stay
// frame-accurate to voice even when ElevenLabs varies pacing run-to-run.
//
// Three visual modes (mutually exclusive):
//   - video beat:     src_start + src_end set (cursor-zoom on demo video)
//   - image beat:     image_file set (static still with Ken Burns push)
//   - card beat:      neither set (typography on a styled gradient bg)
export const DemoBeatSchema = z
  .object({
    sentence_starts_with: z.string().min(1),
    src_start: z.number().min(0).optional(),
    src_end: z.number().min(0).optional(),
    image_file: z.string().min(1).optional(),
    zoom: z.number().min(0.5).max(3).default(1),
    focal: FocalSchema.default("cursor"),
    text: z.string().optional(),
    text_style: TextStyleSchema.default("caption"),
    sfx: z.array(DemoSfxCueSchema).optional(),
  })
  .refine(
    (b) =>
      !(b.image_file && (b.src_start !== undefined || b.src_end !== undefined)),
    "beat cannot set image_file together with src_start/src_end",
  )
  .refine(
    (b) =>
      b.src_start === undefined
        ? b.src_end === undefined
        : b.src_end !== undefined,
    "beat needs both src_start and src_end (or neither)",
  );
export type DemoBeat = z.infer<typeof DemoBeatSchema>;

const DemoSourceSchema = z.object({
  video: z.string(),
  mouse: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

const DemoMusicSchema = z.object({
  song_id: z.string(),
  voice_duck_db: z.number().min(-40).max(0).default(-28),
  tail_db: z.number().min(-40).max(0).default(-18),
  fade_in_ms: z.number().min(0).max(10000).default(600),
  fade_out_ms: z.number().min(0).max(10000).default(1200),
});

const DemoUrlRewriteSchema = z.object({
  spoken: z.string().min(1),
  display: z.string().min(1),
});

const OutroBgVideoSchema = z.object({
  file: z.string().min(1),
  src_start: z.number().min(0).default(0),
  src_end: z.number().min(0).optional(),
  scrim_opacity: z.number().min(0).max(1).default(0.55),
});

const DemoOutroSchema = z.object({
  duration_seconds: z.number().min(0).default(6),
  logo_image: z.string().optional(),
  headline_line1: z.string().optional(),
  headline_line2: z.string().optional(),
  url: z.string().optional(),
  footer: z.string().optional(),
  accent_color: z.string().default("#7dd3fc"),
  bg_video: OutroBgVideoSchema.optional(),
  sfx: z.array(DemoSfxCueSchema).optional(),
});

// What the user authors. Captures the source video, narration, beats, and
// branding. Resolved into a DemoPromoScript by generate-demo-promo.
export const DemoConfigSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  voice_id: z.string().optional(),
  width: z.number().int().positive().default(1080),
  height: z.number().int().positive().default(1920),
  fps: z.number().int().positive().default(30),
  narration: z.string().min(1),
  url_rewrites: z.array(DemoUrlRewriteSchema).default([]),
  source: DemoSourceSchema,
  music: DemoMusicSchema.optional(),
  beats: z.array(DemoBeatSchema).min(1),
  outro: DemoOutroSchema.default({}),
});
export type DemoConfig = z.infer<typeof DemoConfigSchema>;

// What generate-demo-promo writes out and what the DemoPromo composition
// reads. Beat → segment translation pins promo_start to the actual TTS time
// of each beat's anchor sentence, so visuals lock to voice.
const DemoSegmentSchema = z.object({
  promo_start: z.number().min(0),
  promo_end: z.number().min(0),
  src_start: z.number().min(0).optional(),
  src_end: z.number().min(0).optional(),
  image_file: z.string().min(1).optional(),
  zoom: z.number().min(0.5).max(3),
  focal: FocalSchema,
  text: z.string().optional(),
  text_style: TextStyleSchema.optional(),
  sfx: z.array(DemoSfxCueSchema).optional(),
});
export type DemoSegment = z.infer<typeof DemoSegmentSchema>;

const DemoOutroResolvedSchema = z.object({
  promo_start: z.number().min(0),
  promo_end: z.number().min(0),
  logo_image: z.string().optional(),
  headline_line1: z.string().optional(),
  headline_line2: z.string().optional(),
  url: z.string().optional(),
  footer: z.string().optional(),
  accent_color: z.string(),
  bg_video: OutroBgVideoSchema.optional(),
  sfx: z.array(DemoSfxCueSchema).optional(),
});

export const DemoPromoScriptSchema = z.object({
  slug: z.string(),
  title: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fps: z.number().int().positive(),
  total_seconds: z.number().positive(),
  voice_duration: z.number().positive(),
  source: DemoSourceSchema,
  music: DemoMusicSchema.optional(),
  segments: z.array(DemoSegmentSchema).min(1),
  outro: DemoOutroResolvedSchema,
});
export type DemoPromoScript = z.infer<typeof DemoPromoScriptSchema>;
