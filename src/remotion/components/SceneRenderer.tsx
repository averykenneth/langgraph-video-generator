import { AbsoluteFill, Img, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { interpolate } from "remotion";
import type { Scene } from "../../pipeline/types.js";
import {
  VORDiagram,
  ILSApproach,
  InstrumentPanel,
  FlightPath,
  ATCRadioWave,
  WeatherOverlay,
  CheckrideCountdown,
  FrequencyDisplay,
  TitleCard,
} from "./AviationComponents.js";

type Props = {
  scene: Scene;
  slug: string;
  orientation: "portrait" | "landscape";
};

export const SceneRenderer: React.FC<Props> = ({ scene, slug, orientation }) => {
  const visual = scene.visual;

  if (visual.kind === "broll") {
    return <KenBurnsVideo src={staticFile(`broll/${slug}/${scene.id}.mp4`)} />;
  }

  if (visual.kind === "simulator") {
    return (
      <AbsoluteFill style={{ backgroundColor: "#000" }}>
        <Img
          src={staticFile(`simulator/${slug}/${scene.id}.png`)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
        {visual.frequency ? <FrequencyDisplay frequency={visual.frequency} /> : null}
      </AbsoluteFill>
    );
  }

  if (visual.kind === "chart") {
    return (
      <AbsoluteFill style={{ backgroundColor: "#f6f3ea" }}>
        <Img
          src={staticFile(`charts/${visual.chart_id}.png`)}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </AbsoluteFill>
    );
  }

  const ComponentMap: Record<string, React.FC<Record<string, unknown>>> = {
    VORDiagram,
    ILSApproach,
    InstrumentPanel,
    FlightPath,
    ATCRadioWave,
    WeatherOverlay,
    CheckrideCountdown,
    FrequencyDisplay,
    TitleCard,
  };
  const Component = ComponentMap[visual.name];
  if (!Component) {
    return (
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#220000",
          color: "#ff8888",
          fontSize: 48,
          fontFamily: "monospace",
        }}
      >
        Unknown component: {visual.name}
      </AbsoluteFill>
    );
  }
  return <Component {...visual.props} orientation={orientation} />;
};

const KenBurnsVideo: React.FC<{ src: string }> = ({ src }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const scale = interpolate(frame, [0, durationInFrames], [1.0, 1.08], {
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <OffthreadVideo
        src={src}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale})`,
        }}
      />
    </AbsoluteFill>
  );
};
