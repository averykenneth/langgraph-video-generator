import { Composition, getInputProps } from "remotion";
import { z } from "zod";
import { ScriptSchema, type Script } from "../pipeline/types.js";
import {
  DemoPromoScriptSchema,
  type DemoPromoScript,
} from "../pipeline/demo-promo-types.js";
import { Short } from "./compositions/Short.js";
import { Long } from "./compositions/Long.js";
import { Thumbnail } from "./compositions/Thumbnail.js";
import { DemoPromo } from "./compositions/DemoPromo.js";

const CompositionPropsSchema = z.object({ script: ScriptSchema });
const DemoPromoPropsSchema = z.object({ promo: DemoPromoScriptSchema });

const FPS = 30;

const PLACEHOLDER_SCRIPT: Script = {
  slug: "placeholder",
  title: "Run `npm run generate` first",
  hook: "No script loaded. Run npm run generate -- --topic <slug> to populate script.json.",
  scenes: [
    {
      id: "placeholder",
      narration: "No script loaded.",
      start_seconds: 0,
      end_seconds: 3,
      visual: { kind: "local_image", id: "placeholder" },
    },
  ],
  full_narration: "No script loaded.",
  youtube: { title: "Placeholder", description: "Placeholder", tags: ["aviation"] },
  tiktok: { caption: "Placeholder", hashtags: ["#pilot", "#aviation", "#cfi"] },
  thumbnail_image_id: "placeholder",
  music_suggestions: [
    { query: "ambient aviation", vibe: "placeholder", platform: "both", rationale: "placeholder" },
    { query: "cinematic cockpit", vibe: "placeholder", platform: "both", rationale: "placeholder" },
    { query: "lo-fi chill", vibe: "placeholder", platform: "both", rationale: "placeholder" },
  ],
};

const PLACEHOLDER_DEMO_PROMO: DemoPromoScript = {
  slug: "placeholder",
  title: "Run npm run generate:demo-promo first",
  width: 1080,
  height: 1920,
  fps: FPS,
  total_seconds: 3,
  voice_duration: 2,
  source: { video: "app-demo/placeholder.mp4", mouse: "app-demo/placeholder.jsonl", width: 1920, height: 1080 },
  segments: [
    {
      promo_start: 0,
      promo_end: 2,
      src_start: 0,
      src_end: 2,
      zoom: 1,
      focal: "cursor",
    },
  ],
  outro: { promo_start: 2, promo_end: 3, accent_color: "#7dd3fc" },
};

function readInputScript(): Script {
  const raw = getInputProps() as { script?: unknown } | Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return PLACEHOLDER_SCRIPT;
  const candidate = "script" in raw && raw.script ? raw.script : raw;
  const parsed = ScriptSchema.safeParse(candidate);
  return parsed.success ? parsed.data : PLACEHOLDER_SCRIPT;
}

function readInputDemoPromo(): DemoPromoScript {
  const raw = getInputProps() as { promo?: unknown } | null;
  if (!raw || typeof raw !== "object") return PLACEHOLDER_DEMO_PROMO;
  const parsed = DemoPromoScriptSchema.safeParse((raw as { promo?: unknown }).promo);
  return parsed.success ? parsed.data : PLACEHOLDER_DEMO_PROMO;
}

export const RemotionRoot: React.FC = () => {
  const script = readInputScript();
  const mainSeconds = script.scenes.at(-1)?.end_seconds ?? 30;
  const cunaSeconds = script.cuna_promo?.total_seconds ?? 0;
  const durationInFrames = Math.max(1, Math.round((mainSeconds + cunaSeconds) * FPS));

  const demoPromo = readInputDemoPromo();
  const demoFrames = Math.max(1, Math.round(demoPromo.total_seconds * demoPromo.fps));

  return (
    <>
      <Composition
        id="Short"
        component={Short}
        durationInFrames={durationInFrames}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{ script }}
        schema={CompositionPropsSchema}
      />
      <Composition
        id="Long"
        component={Long}
        durationInFrames={durationInFrames}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{ script }}
        schema={CompositionPropsSchema}
      />
      <Composition
        id="Thumbnail"
        component={Thumbnail}
        durationInFrames={1}
        fps={FPS}
        width={1280}
        height={720}
        defaultProps={{ script }}
        schema={CompositionPropsSchema}
      />
      <Composition
        id="DemoPromo"
        component={DemoPromo}
        durationInFrames={demoFrames}
        fps={demoPromo.fps}
        width={demoPromo.width}
        height={demoPromo.height}
        defaultProps={{ promo: demoPromo }}
        schema={DemoPromoPropsSchema}
      />
    </>
  );
};
