import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import type { Script } from "../../pipeline/types.js";
import { SceneRenderer } from "../components/SceneRenderer.js";
import { Captions } from "../components/Captions.js";
import { BrandFooter } from "../components/BrandFooter.js";

function dbToVolume(db: number | undefined): number {
  if (db === undefined) return 1;
  return Math.max(0, Math.min(1, Math.pow(10, db / 20)));
}

export const Long: React.FC<{ script: Script }> = ({ script }) => {
  const { fps } = useVideoConfig();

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

      {script.scenes.flatMap((scene) => {
        const sceneFrom = Math.round(scene.start_seconds * fps);
        return (scene.sfx ?? []).map((cue, i) => {
          const cueFrom = sceneFrom + Math.round((cue.at_ms / 1000) * fps);
          return (
            <Sequence key={`${scene.id}-sfx-${i}`} from={cueFrom} durationInFrames={fps * 3}>
              <Audio src={staticFile(`sfx/${cue.kind}.mp3`)} volume={dbToVolume(cue.gain_db)} />
            </Sequence>
          );
        });
      })}

      <AbsoluteFill style={{ top: "80%" }}>
        <Captions slug={script.slug} orientation="landscape" scenes={script.scenes} />
      </AbsoluteFill>

      <BrandFooter orientation="landscape" />
    </AbsoluteFill>
  );
};
