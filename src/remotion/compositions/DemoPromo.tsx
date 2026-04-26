import {
  AbsoluteFill,
  Html5Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { DemoPromoScript, DemoSegment } from "../../pipeline/demo-promo-types.js";
import { Captions } from "../components/Captions.js";
import { cropTransform, cursorAt, useCursorEvents } from "../cursor-zoom.js";

type SegmentKind = "video" | "image" | "card";
function segmentKind(seg: DemoSegment): SegmentKind {
  if (seg.image_file) return "image";
  if (seg.src_start !== undefined && seg.src_end !== undefined) return "video";
  return "card";
}

// 3-frame white slam at the start of a beat — sells "trailer cut" feel without
// any audio cost.
const FlashCut: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = Math.max(2, Math.round(fps * 0.08));
  const opacity = interpolate(frame, [0, dur], [0.85, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  if (frame > dur) return null;
  return (
    <AbsoluteFill
      style={{ backgroundColor: "#ffffff", opacity, pointerEvents: "none" }}
    />
  );
};

// Filmic overlay: dark vignette + faint warm-cool split. Lifts UI screenshots
// out of "screenshot" territory into "shot in a film" territory.
const FilmicOverlay: React.FC = () => {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* Vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 100%)",
        }}
      />
      {/* Cool top, warm bottom — subtle teal-orange split */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(20,40,80,0.18) 0%, rgba(0,0,0,0) 50%, rgba(80,40,15,0.14) 100%)",
          mixBlendMode: "overlay",
        }}
      />
    </AbsoluteFill>
  );
};

function dbToVolume(db: number | undefined): number {
  if (db === undefined) return 1;
  return Math.max(0, Math.min(1, Math.pow(10, db / 20)));
}

const VOICE_GAIN_DB = 0;

export const DemoPromo: React.FC<{ promo: DemoPromoScript }> = ({ promo }) => {
  const { fps } = useVideoConfig();
  const events = useCursorEvents(staticFile(promo.source.mouse));

  // Compute duration from the promo itself, not from useVideoConfig — that lets
  // this composition be mounted inside a parent Sequence (e.g. as a cuña at the
  // tail of Short) without inheriting the outer composition's durationInFrames.
  const totalFrames = Math.max(1, Math.round(promo.total_seconds * fps));
  const voiceEndFrame = Math.round(promo.voice_duration * fps);
  const music = promo.music;
  const duckTarget = music ? dbToVolume(music.voice_duck_db) : 0;
  const tailTarget = music ? dbToVolume(music.tail_db) : 0;
  const fadeIn = music ? Math.round((music.fade_in_ms / 1000) * fps) : 0;
  const fadeOut = music ? Math.round((music.fade_out_ms / 1000) * fps) : 0;

  const musicVolume = (frame: number): number => {
    if (!music) return 0;
    const target = frame < voiceEndFrame ? duckTarget : tailTarget;
    if (fadeIn > 0 && frame < fadeIn) return target * (frame / fadeIn);
    const fadeOutStart = totalFrames - fadeOut;
    if (fadeOut > 0 && frame >= fadeOutStart) {
      const remaining = Math.max(0, totalFrames - frame);
      return target * (remaining / fadeOut);
    }
    return target;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#050810" }}>
      {music ? (
        <Html5Audio src={staticFile(`songs/${music.song_id}.mp3`)} volume={musicVolume} loop />
      ) : null}
      <Html5Audio
        src={staticFile(`voice/${promo.slug}.mp3`)}
        volume={dbToVolume(VOICE_GAIN_DB)}
      />

      {promo.segments.map((seg, i) => {
        const from = Math.round(seg.promo_start * fps);
        const dur = Math.max(1, Math.round((seg.promo_end - seg.promo_start) * fps));
        const kind = segmentKind(seg);
        return (
          <Sequence key={`seg-${i}`} from={from} durationInFrames={dur}>
            {kind === "video" ? (
              <VideoSegment seg={seg} promo={promo} events={events} />
            ) : kind === "image" ? (
              <ImageSegment seg={seg} />
            ) : (
              <CardSegment />
            )}
            {kind !== "card" ? <FilmicOverlay /> : null}
            {seg.text ? (
              <SegmentText text={seg.text} style={seg.text_style ?? "caption"} />
            ) : null}
            <FlashCut />
            {(seg.sfx ?? []).map((cue, j) => (
              <Sequence
                key={`sfx-${i}-${j}`}
                from={Math.round(cue.at * fps)}
                durationInFrames={Math.round(fps * 3)}
              >
                <Html5Audio
                  src={staticFile(`sfx/${cue.kind}.mp3`)}
                  volume={dbToVolume(cue.gain_db)}
                />
              </Sequence>
            ))}
          </Sequence>
        );
      })}

      <Sequence
        from={Math.round(promo.outro.promo_start * fps)}
        durationInFrames={Math.max(
          1,
          Math.round((promo.outro.promo_end - promo.outro.promo_start) * fps),
        )}
      >
        <OutroCard outro={promo.outro} />
        <FlashCut />
        {(promo.outro.sfx ?? []).map((cue, j) => (
          <Sequence
            key={`outro-sfx-${j}`}
            from={Math.round(cue.at * fps)}
            durationInFrames={Math.round(fps * 3)}
          >
            <Html5Audio
              src={staticFile(`sfx/${cue.kind}.mp3`)}
              volume={dbToVolume(cue.gain_db)}
            />
          </Sequence>
        ))}
      </Sequence>

      <AbsoluteFill style={{ top: "62%" }}>
        <Captions slug={promo.slug} orientation="portrait" />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const VideoSegment: React.FC<{
  seg: DemoSegment;
  promo: DemoPromoScript;
  events: ReturnType<typeof useCursorEvents>;
}> = ({ seg, promo, events }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // segmentKind() guarantees both are set for video beats.
  const srcStart = seg.src_start as number;
  const srcEnd = seg.src_end as number;
  const promoDur = seg.promo_end - seg.promo_start;
  const playbackRate = (srcEnd - srcStart) / promoDur;
  const localTime = frame / fps;
  const sourceTime = srcStart + localTime * playbackRate;

  let cx: number;
  let cy: number;
  if (seg.focal === "cursor") {
    if (!events) {
      cx = promo.source.width / 2;
      cy = promo.source.height / 2;
    } else {
      const [px, py] = cursorAt(events, sourceTime);
      cx = px;
      cy = py;
    }
  } else {
    cx = seg.focal.x;
    cy = seg.focal.y;
  }

  const { scale, tx, ty } = cropTransform(
    cx,
    cy,
    seg.zoom,
    { w: promo.source.width, h: promo.source.height },
    { w: promo.width, h: promo.height },
  );

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: promo.source.width,
          height: promo.source.height,
          transformOrigin: "0 0",
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
        }}
      >
        <OffthreadVideo
          src={staticFile(promo.source.video)}
          trimBefore={Math.round(srcStart * fps)}
          playbackRate={playbackRate}
          muted
          style={{ width: promo.source.width, height: promo.source.height }}
        />
      </div>
    </AbsoluteFill>
  );
};

// Static-image beat: object-fit cover with a Ken Burns push from 1.0 to ~zoom
// over the beat's duration. Focal `{x, y}` is interpreted as percentages
// (0-100) when image_file is set; "cursor" falls back to center.
const ImageSegment: React.FC<{ seg: DemoSegment }> = ({ seg }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = Math.max(1, Math.round((seg.promo_end - seg.promo_start) * fps));
  const targetZoom = Math.max(1.0, seg.zoom);
  const scale = interpolate(frame, [0, dur], [1.0, targetZoom], {
    extrapolateRight: "clamp",
  });
  const fx = seg.focal === "cursor" ? 50 : seg.focal.x;
  const fy = seg.focal === "cursor" ? 50 : seg.focal.y;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      <Img
        src={staticFile(seg.image_file as string)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: `${fx}% ${fy}%`,
          transform: `scale(${scale})`,
          transformOrigin: `${fx}% ${fy}%`,
        }}
      />
    </AbsoluteFill>
  );
};

// Card beat: typography on a deep gradient bg. Used for cold-open hooks where
// we want bold text without competing imagery.
const CardSegment: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse at center, #0d1830 0%, #02040a 70%, #000000 100%)",
      }}
    />
  );
};

const SegmentText: React.FC<{ text: string; style: "title" | "caption" | "hero" }> = ({ text, style }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = Math.max(1, Math.round(fps * 0.25));
  const exit = Math.max(1, Math.round(fps * 0.2));
  const opacity = interpolate(
    frame,
    [0, enter, durationInFrames - exit, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const ty = interpolate(frame, [0, enter], [22, 0], { extrapolateRight: "clamp" });

  if (style === "hero") {
    // Subtle scale-in for impact. No text bg — the card already provides one.
    const scale = interpolate(frame, [0, enter], [0.94, 1.0], {
      extrapolateRight: "clamp",
    });
    return (
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          paddingLeft: 64,
          paddingRight: 64,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 900,
            fontSize: 168,
            color: "#ffffff",
            letterSpacing: "-0.03em",
            lineHeight: 0.96,
            textAlign: "center",
            textShadow: "0 8px 36px rgba(0,0,0,0.85)",
            whiteSpace: "pre-line",
            opacity,
            transform: `scale(${scale})`,
          }}
        >
          {text}
        </div>
      </AbsoluteFill>
    );
  }

  if (style === "title") {
    return (
      <AbsoluteFill
        style={{
          justifyContent: "flex-end",
          alignItems: "center",
          paddingBottom: "14%",
          paddingLeft: 56,
          paddingRight: 56,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 900,
            fontSize: 116,
            color: "#ffffff",
            letterSpacing: "-0.02em",
            lineHeight: 1.02,
            textAlign: "center",
            textShadow: "0 6px 24px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.95)",
            whiteSpace: "pre-line",
            opacity,
            transform: `translateY(${ty}px)`,
          }}
        >
          {text}
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: "10%",
        paddingLeft: 48,
        paddingRight: 48,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize: 78,
          color: "#ffffff",
          letterSpacing: "-0.01em",
          lineHeight: 1.1,
          textAlign: "center",
          padding: "16px 30px",
          borderRadius: 18,
          background: "rgba(5, 8, 16, 0.78)",
          boxShadow: "0 12px 32px rgba(0,0,0,0.55)",
          whiteSpace: "pre-line",
          opacity,
          transform: `translateY(${ty}px)`,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

const OutroCard: React.FC<{ outro: DemoPromoScript["outro"] }> = ({ outro }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Logo slam: scale 0.7 → 1.0 in 0.35s with snappy ease, then breathe 1.0 → 1.04.
  const slam = Math.max(1, Math.round(fps * 0.35));
  const logoScale = interpolate(frame, [0, slam], [0.7, 1.0], {
    extrapolateRight: "clamp",
  });
  const logoBreathe = interpolate(frame, [slam, slam + fps * 2], [1.0, 1.04], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const logoOpacity = interpolate(frame, [0, Math.round(fps * 0.18)], [0, 1], {
    extrapolateRight: "clamp",
  });
  // Glow ring: scales out from behind the logo, fades over ~0.5s.
  const ringScale = interpolate(frame, [0, Math.round(fps * 0.5)], [0.4, 1.6], {
    extrapolateRight: "clamp",
  });
  const ringOpacity = interpolate(frame, [0, slam, Math.round(fps * 0.6)], [0, 0.5, 0], {
    extrapolateRight: "clamp",
  });
  // Headline + URL slide up, slightly delayed from logo for a layered reveal.
  const textDelay = Math.round(fps * 0.22);
  const textRise = Math.max(1, Math.round(fps * 0.3));
  const textOpacity = interpolate(
    frame,
    [textDelay, textDelay + textRise],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const textTy = interpolate(
    frame,
    [textDelay, textDelay + textRise],
    [28, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const bg = outro.bg_video;

  return (
    <AbsoluteFill
      style={{
        background: bg
          ? "#000"
          : "radial-gradient(ellipse at center, #0d1830 0%, #02040a 70%, #000000 100%)",
        justifyContent: "center",
        alignItems: "center",
        padding: 80,
        overflow: "hidden",
      }}
    >
      {bg ? (
        <>
          <AbsoluteFill>
            <OffthreadVideo
              src={staticFile(bg.file)}
              trimBefore={Math.round(bg.src_start * fps)}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </AbsoluteFill>
          <AbsoluteFill
            style={{ backgroundColor: `rgba(2, 4, 10, ${bg.scrim_opacity})` }}
          />
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(0,0,0,0) 35%, rgba(0,0,0,0.65) 100%)",
            }}
          />
        </>
      ) : null}

      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 40,
        }}
      >
        {outro.logo_image ? (
          <div style={{ position: "relative" }}>
            {/* Glow ring pulse behind logo */}
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                width: 560,
                height: 560,
                marginTop: -280,
                marginLeft: -280,
                borderRadius: "50%",
                background: `radial-gradient(circle, ${outro.accent_color}66 0%, ${outro.accent_color}22 40%, transparent 70%)`,
                transform: `scale(${ringScale})`,
                opacity: ringOpacity,
                pointerEvents: "none",
              }}
            />
            <Img
              src={staticFile(outro.logo_image)}
              style={{
                width: 520,
                height: "auto",
                filter: "drop-shadow(0 12px 48px rgba(0,0,0,0.85))",
                transform: `scale(${logoScale * logoBreathe})`,
                opacity: logoOpacity,
                position: "relative",
              }}
            />
          </div>
        ) : null}
        {outro.headline_line1 || outro.headline_line2 ? (
          <div
            style={{
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 900,
              fontSize: 96,
              color: "#ffffff",
              letterSpacing: "-0.02em",
              lineHeight: 1,
              textAlign: "center",
              whiteSpace: "pre-line",
              textShadow: "0 6px 24px rgba(0,0,0,0.85)",
              opacity: textOpacity,
              transform: `translateY(${textTy}px)`,
            }}
          >
            {outro.headline_line1}
            {outro.headline_line2 ? (
              <>
                {"\n"}
                <span style={{ color: outro.accent_color }}>{outro.headline_line2}</span>
              </>
            ) : null}
          </div>
        ) : null}
        {outro.url ? (
          <div
            style={{
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 700,
              fontSize: 56,
              color: "#cbd5e1",
              letterSpacing: "0.02em",
              textShadow: "0 4px 18px rgba(0,0,0,0.9)",
              opacity: textOpacity,
              transform: `translateY(${textTy}px)`,
            }}
          >
            {outro.url}
          </div>
        ) : null}
        {outro.footer ? (
          <div
            style={{
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 600,
              fontSize: 34,
              color: "#94a3b8",
              marginTop: 12,
              textShadow: "0 2px 12px rgba(0,0,0,0.9)",
              opacity: textOpacity,
              transform: `translateY(${textTy}px)`,
            }}
          >
            {outro.footer}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
