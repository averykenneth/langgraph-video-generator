import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import type { Script } from "../../pipeline/types.js";
import { SceneRenderer } from "../components/SceneRenderer.js";
import { Captions } from "../components/Captions.js";
import { BrandFooter } from "../components/BrandFooter.js";
import { loadSpeechMarks } from "../util/loadSpeechMarks.js";

export const Long: React.FC<{ script: Script }> = ({ script }) => {
  const { fps } = useVideoConfig();
  const speechMarks = loadSpeechMarks(script.slug);

  return (
    <AbsoluteFill style={{ backgroundColor: "#050810" }}>
      <Audio src={staticFile(`voice/${script.slug}.mp3`)} />

      {script.scenes.map((scene) => {
        const from = Math.round(scene.start_seconds * fps);
        const duration = Math.max(
          1,
          Math.round((scene.end_seconds - scene.start_seconds) * fps),
        );
        return (
          <Sequence key={scene.id} from={from} durationInFrames={duration}>
            <SceneRenderer scene={scene} slug={script.slug} orientation="landscape" />
          </Sequence>
        );
      })}

      <AbsoluteFill style={{ top: "82%" }}>
        <Captions speechMarks={speechMarks} orientation="landscape" />
      </AbsoluteFill>

      <BrandFooter orientation="landscape" />
    </AbsoluteFill>
  );
};
