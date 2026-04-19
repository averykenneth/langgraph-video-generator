import { Composition, getInputProps } from "remotion";
import { z } from "zod";
import { ScriptSchema, type Script } from "../pipeline/types.js";
import { Short } from "./compositions/Short.js";
import { Long } from "./compositions/Long.js";
import { Thumbnail } from "./compositions/Thumbnail.js";

const CompositionPropsSchema = z.object({ script: ScriptSchema });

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
      visual: { kind: "component", name: "TitleCard", props: {} },
    },
  ],
  full_narration: "No script loaded.",
  youtube: { title: "Placeholder", description: "Placeholder", tags: ["aviation"] },
  tiktok: { caption: "Placeholder", hashtags: ["#pilot", "#aviation", "#cfi"] },
  thumbnail_prompt: "Aviation silhouette at dawn",
  thumbnail_search_query: "aviation silhouette dawn",
  music_suggestions: [
    { query: "ambient aviation", vibe: "placeholder", platform: "both", rationale: "placeholder" },
    { query: "cinematic cockpit", vibe: "placeholder", platform: "both", rationale: "placeholder" },
    { query: "lo-fi chill", vibe: "placeholder", platform: "both", rationale: "placeholder" },
  ],
};

function readInputScript(): Script {
  const raw = getInputProps() as { script?: unknown } | Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return PLACEHOLDER_SCRIPT;
  const candidate = "script" in raw && raw.script ? raw.script : raw;
  const parsed = ScriptSchema.safeParse(candidate);
  return parsed.success ? parsed.data : PLACEHOLDER_SCRIPT;
}

export const RemotionRoot: React.FC = () => {
  const script = readInputScript();
  const durationSeconds = script.scenes.at(-1)?.end_seconds ?? 30;
  const durationInFrames = Math.max(1, Math.round(durationSeconds * FPS));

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
    </>
  );
};
