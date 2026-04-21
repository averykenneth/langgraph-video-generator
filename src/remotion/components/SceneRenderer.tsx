import { useEffect, useState, type ReactNode } from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { interpolate } from "remotion";
import type { Scene, TextOverlay, Transition, Zoom } from "../../pipeline/types.js";
import { FrequencyDisplay } from "./AviationComponents.js";

type Props = {
  scene: Scene;
  slug: string;
  orientation: "portrait" | "landscape";
};

export const SceneRenderer: React.FC<Props> = ({ scene, slug, orientation }) => {
  const visual = scene.visual;
  const isVideoKind = visual.kind === "broll" || visual.kind === "local_video";
  // Images are never fully static — a gentle zoom keeps the frame alive without
  // cropping labeled content. For library-resolved local_images the pipeline
  // writes an explicit zoom; this default catches legacy / hand-edited scenes.
  const defaultZoom: Zoom = isVideoKind ? { from: 1.0, to: 1.08 } : { from: 1.0, to: 1.03 };
  const zoom = scene.zoom ?? defaultZoom;

  const inner = (() => {
    if (visual.kind === "local_video") {
      const src = visual.file ? staticFile(visual.file) : null;
      if (!src) {
        return (
          <AbsoluteFill style={{ backgroundColor: "#220000", color: "#ff8888", justifyContent: "center", alignItems: "center", fontFamily: "monospace", fontSize: 32, padding: 40, textAlign: "center" }}>
            local_video "{visual.id}" has no file — rerun npm run generate
          </AbsoluteFill>
        );
      }
      return (
        <SafeVideo
          src={src}
          fit={visual.fit ?? "cover"}
          fallbackLabel={`local_video "${visual.id}" not found on disk`}
        />
      );
    }

    if (visual.kind === "local_image") {
      const src = visual.file ? staticFile(visual.file) : null;
      if (!src) {
        return (
          <AbsoluteFill style={{ backgroundColor: "#220000", color: "#ff8888", justifyContent: "center", alignItems: "center", fontFamily: "monospace", fontSize: 32, padding: 40, textAlign: "center" }}>
            local_image "{visual.id}" has no file — rerun npm run generate
          </AbsoluteFill>
        );
      }
      return (
        <AbsoluteFill style={{ backgroundColor: "#000" }}>
          <SafeImage
            src={src}
            fit={visual.fit ?? "cover"}
            fallbackLabel={`local_image "${visual.id}" not found on disk`}
          />
        </AbsoluteFill>
      );
    }

    if (visual.kind === "broll") {
      return (
        <SafeVideo
          src={staticFile(`broll/${slug}/${scene.id}.mp4`)}
          fit="cover"
          fallbackLabel={`b-roll missing for ${scene.id}`}
        />
      );
    }

    if (visual.kind === "image") {
      return (
        <AbsoluteFill style={{ backgroundColor: "#000" }}>
          <SafeImage
            src={staticFile(`images/${slug}/${scene.id}.png`)}
            fit="cover"
            fallbackLabel={`image missing for ${scene.id}\nrun: npm run generate`}
          />
        </AbsoluteFill>
      );
    }

    if (visual.kind === "simulator") {
      return (
        <AbsoluteFill style={{ backgroundColor: "#000" }}>
          <SafeImage
            src={staticFile(`simulator/${slug}/${scene.id}.png`)}
            fit="cover"
            fallbackLabel={`simulator shot missing\nrun: npm run capture:sim`}
          />
          {visual.frequency ? (
            <FrequencyDisplay frequency={visual.frequency} orientation={orientation} />
          ) : null}
        </AbsoluteFill>
      );
    }

    if (visual.kind === "chart") {
      return (
        <AbsoluteFill style={{ backgroundColor: "#f6f3ea" }}>
          <SafeImage
            src={staticFile(`charts/${visual.chart_id}.png`)}
            fit="contain"
            fallbackLabel={`chart "${visual.chart_id}" missing\ndrop PNG into public/charts/`}
          />
        </AbsoluteFill>
      );
    }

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
        Unknown visual kind
      </AbsoluteFill>
    );
  })();

  return (
    <TransitionIn transition={scene.transition_in ?? "cut"}>
      <ZoomWrap zoom={zoom}>{inner}</ZoomWrap>
      {scene.text_overlay ? (
        <TextOverlayLayer overlay={scene.text_overlay} orientation={orientation} />
      ) : null}
    </TransitionIn>
  );
};

const ZoomWrap: React.FC<{ zoom: Zoom; children: ReactNode }> = ({ zoom, children }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const scale = interpolate(frame, [0, durationInFrames], [zoom.from, zoom.to], {
    extrapolateRight: "clamp",
    extrapolateLeft: "clamp",
  });
  const [fx, fy] = zoom.focal ?? [50, 50];
  if (zoom.from === 1 && zoom.to === 1) return <>{children}</>;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `scale(${scale})`,
          transformOrigin: `${fx}% ${fy}%`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

const TransitionIn: React.FC<{ transition: Transition; children: ReactNode }> = ({
  transition,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (transition === "cut") return <>{children}</>;

  if (transition === "fade") {
    const dur = Math.max(1, Math.round(fps * 0.22));
    const opacity = interpolate(frame, [0, dur], [0, 1], { extrapolateRight: "clamp" });
    return <div style={{ width: "100%", height: "100%", opacity }}>{children}</div>;
  }

  if (transition === "whoosh") {
    const dur = Math.max(1, Math.round(fps * 0.3));
    const translate = interpolate(frame, [0, dur], [-14, 0], { extrapolateRight: "clamp" });
    const opacity = interpolate(frame, [0, dur], [0, 1], { extrapolateRight: "clamp" });
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `translateX(${translate}%)`,
          opacity,
        }}
      >
        {children}
      </div>
    );
  }

  if (transition === "whip") {
    const dur = Math.max(1, Math.round(fps * 0.18));
    const translate = interpolate(frame, [0, dur], [30, 0], { extrapolateRight: "clamp" });
    const skew = interpolate(frame, [0, dur], [-12, 0], { extrapolateRight: "clamp" });
    const blur = interpolate(frame, [0, dur], [10, 0], { extrapolateRight: "clamp" });
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `translateX(${translate}%) skewX(${skew}deg)`,
          filter: `blur(${blur}px)`,
        }}
      >
        {children}
      </div>
    );
  }

  if (transition === "flash") {
    const flashFrames = 2;
    return (
      <>
        {children}
        {frame < flashFrames ? (
          <AbsoluteFill style={{ backgroundColor: "#ffffff", opacity: 1 - frame / flashFrames }} />
        ) : null}
      </>
    );
  }

  return <>{children}</>;
};

const SafeVideo: React.FC<{ src: string; fit?: "cover" | "contain"; fallbackLabel: string }> = ({ src, fit = "cover", fallbackLabel }) => {
  const [status, setStatus] = useState<"checking" | "ok" | "missing">("checking");
  const [handle] = useState(() => delayRender(`video-exists-${src}`));

  useEffect(() => {
    let cancelled = false;
    fetch(src, { method: "HEAD" })
      .then((r) => {
        if (cancelled) return;
        setStatus(r.ok ? "ok" : "missing");
      })
      .catch(() => {
        if (!cancelled) setStatus("missing");
      })
      .finally(() => {
        if (!cancelled) continueRender(handle);
      });
    return () => {
      cancelled = true;
    };
  }, [src, handle]);

  if (status === "missing") {
    return (
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse at center, #1f2937 0%, #030712 100%)",
          justifyContent: "center",
          alignItems: "center",
          color: "#475569",
          fontFamily: "ui-monospace, monospace",
          fontSize: 24,
          padding: 40,
          textAlign: "center",
        }}
      >
        {fallbackLabel}
      </AbsoluteFill>
    );
  }
  if (status === "checking") return <AbsoluteFill style={{ backgroundColor: "#000" }} />;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <OffthreadVideo
        src={src}
        muted
        style={{ width: "100%", height: "100%", objectFit: fit }}
      />
    </AbsoluteFill>
  );
};

const SafeImage: React.FC<{ src: string; fit: "cover" | "contain"; fallbackLabel: string }> = ({
  src,
  fit,
  fallbackLabel,
}) => {
  const [errored, setErrored] = useState(false);
  if (errored) {
    return (
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#111827",
          color: "#94a3b8",
          fontFamily: "ui-monospace, monospace",
          fontSize: 28,
          textAlign: "center",
          whiteSpace: "pre-line",
          padding: 40,
        }}
      >
        {fallbackLabel}
      </AbsoluteFill>
    );
  }
  return (
    <img
      src={src}
      onError={() => setErrored(true)}
      style={{ width: "100%", height: "100%", objectFit: fit }}
    />
  );
};

const TextOverlayLayer: React.FC<{
  overlay: TextOverlay;
  orientation: "portrait" | "landscape";
}> = ({ overlay, orientation }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enterDur = Math.max(1, Math.round(fps * 0.35));
  const opacity = interpolate(frame, [0, enterDur], [0, 1], { extrapolateRight: "clamp" });
  const translate = interpolate(frame, [0, enterDur], [18, 0], { extrapolateRight: "clamp" });

  const style = overlay.style ?? "title";
  const isPortrait = orientation === "portrait";

  if (style === "title") {
    const fontSize = isPortrait ? 104 : 92;
    return (
      <AbsoluteFill
        style={{
          justifyContent: "flex-start",
          alignItems: "center",
          paddingTop: isPortrait ? "18%" : "8%",
          paddingLeft: 48,
          paddingRight: 48,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 900,
            fontSize,
            color: "#ffffff",
            letterSpacing: "-0.02em",
            lineHeight: 1.02,
            textAlign: "center",
            textShadow: "0 6px 24px rgba(0,0,0,0.85), 0 2px 6px rgba(0,0,0,0.9)",
            whiteSpace: "pre-line",
            maxWidth: "92%",
            opacity,
            transform: `translateY(${translate}px)`,
          }}
        >
          {overlay.text}
        </div>
      </AbsoluteFill>
    );
  }

  const fontSize = isPortrait ? 72 : 60;
  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-start",
        alignItems: "center",
        paddingTop: isPortrait ? "34%" : "52%",
        paddingLeft: 48,
        paddingRight: 48,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize,
          color: "#ffffff",
          letterSpacing: "-0.01em",
          lineHeight: 1.1,
          textAlign: "center",
          padding: "14px 28px",
          borderRadius: 16,
          background: "rgba(5, 8, 16, 0.72)",
          boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
          whiteSpace: "pre-line",
          maxWidth: "92%",
          opacity,
          transform: `translateY(${translate}px)`,
        }}
      >
        {overlay.text}
      </div>
    </AbsoluteFill>
  );
};
