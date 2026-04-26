import { AbsoluteFill, Audio, Sequence, useVideoConfig, staticFile } from "remotion";
import type { Script } from "../../pipeline/types.js";
import { SceneRenderer } from "../components/SceneRenderer.js";
import { Captions } from "../components/Captions.js";
import { BrandFooter } from "../components/BrandFooter.js";
import { DemoPromo } from "./DemoPromo.js";

function dbToVolume(db: number | undefined): number {
  if (db === undefined) return 1;
  return Math.max(0, Math.min(1, Math.pow(10, db / 20)));
}

// Music bed defaults — voice sits at 0 dB; music rides ~22 dB below by default
// so narration stays clearly audible. Lyrical tracks should override this lower
// (e.g. -28 dB) via the script's music.gain_db field.
const MUSIC_DEFAULT_GAIN_DB = -22;
const MUSIC_DEFAULT_FADE_IN_MS = 800;
const MUSIC_DEFAULT_FADE_OUT_MS = 1500;

export const Short: React.FC<{ script: Script }> = ({ script }) => {
  const { fps } = useVideoConfig();

  const lastScene = script.scenes[script.scenes.length - 1];
  const mainDurationSec = lastScene?.end_seconds ?? 0;
  const mainFrames = Math.max(1, Math.round(mainDurationSec * fps));
  // For music fade-out math we want the main segment's local frame count, not
  // the parent composition's (which would include any trailing cuña).
  const totalFrames = mainFrames;
  const cuna = script.cuna_promo;
  const cunaFrames = cuna ? Math.max(1, Math.round(cuna.total_seconds * fps)) : 0;

  const music = script.music;
  const musicTargetVol = dbToVolume(music?.gain_db ?? MUSIC_DEFAULT_GAIN_DB);
  const musicFadeInFrames = Math.round(((music?.fade_in_ms ?? MUSIC_DEFAULT_FADE_IN_MS) / 1000) * fps);
  const musicFadeOutFrames = Math.round(((music?.fade_out_ms ?? MUSIC_DEFAULT_FADE_OUT_MS) / 1000) * fps);

  // Linear fade-in then fade-out around a constant ducking gain.
  const musicVolume = (frame: number): number => {
    if (musicFadeInFrames > 0 && frame < musicFadeInFrames) {
      return musicTargetVol * (frame / musicFadeInFrames);
    }
    const fadeOutStart = totalFrames - musicFadeOutFrames;
    if (musicFadeOutFrames > 0 && frame >= fadeOutStart) {
      const remaining = Math.max(0, totalFrames - frame);
      return musicTargetVol * (remaining / musicFadeOutFrames);
    }
    return musicTargetVol;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#050810" }}>
      {/* Main video — bounded to mainFrames so audio (voice + music) and brand
          chrome stop cleanly at the seam, leaving the cuña's own audio/captions
          to own the trailing window. */}
      <Sequence from={0} durationInFrames={mainFrames}>
        <AbsoluteFill style={{ backgroundColor: "#050810" }}>
          <Audio src={staticFile(`voice/${script.slug}.mp3`)} />

          {music ? (
            <Audio
              src={staticFile(`songs/${music.song_id}.mp3`)}
              volume={musicVolume}
              loop
            />
          ) : null}

          {script.scenes.map((scene) => {
            const from = Math.round(scene.start_seconds * fps);
            const duration = Math.max(
              1,
              Math.round((scene.end_seconds - scene.start_seconds) * fps),
            );
            return (
              <Sequence key={scene.id} from={from} durationInFrames={duration}>
                <SceneRenderer scene={scene} slug={script.slug} orientation="portrait" />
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

          <AbsoluteFill style={{ top: "62%" }}>
            <Captions slug={script.slug} orientation="portrait" scenes={script.scenes} />
          </AbsoluteFill>

          <BrandFooter orientation="portrait" />
        </AbsoluteFill>
      </Sequence>

      {cuna ? (
        <Sequence from={mainFrames} durationInFrames={cunaFrames}>
          <DemoPromo promo={cuna} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};
