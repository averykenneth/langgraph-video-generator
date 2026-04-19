import { useCurrentFrame, useVideoConfig } from "remotion";
import type { SpeechMark } from "../../pipeline/types.js";

type Props = {
  speechMarks: SpeechMark[];
  orientation: "portrait" | "landscape";
};

const WINDOW_WORDS = 6;

export const Captions: React.FC<Props> = ({ speechMarks, orientation }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const words = speechMarks.filter((m) => m.type === "word");
  if (words.length === 0) return null;

  const activeIdx = words.findIndex((w, i) => {
    const next = words[i + 1];
    return timeMs >= w.time && (!next || timeMs < next.time);
  });
  if (activeIdx < 0) return null;

  const windowStart = Math.max(0, activeIdx - Math.floor(WINDOW_WORDS / 2));
  const windowEnd = Math.min(words.length, windowStart + WINDOW_WORDS);
  const visible = words.slice(windowStart, windowEnd);

  const fontSize = orientation === "portrait" ? 76 : 54;

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "0.35em",
        padding: "0 60px",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontWeight: 900,
        fontSize,
        letterSpacing: "-0.01em",
        textShadow: "0 4px 16px rgba(0,0,0,0.85)",
      }}
    >
      {visible.map((w, i) => {
        const globalIdx = windowStart + i;
        const isActive = globalIdx === activeIdx;
        return (
          <span
            key={`${w.time}-${i}`}
            style={{
              color: isActive ? "#fff59d" : "#ffffff",
              transform: isActive ? "scale(1.08)" : "scale(1)",
              transition: "transform 40ms linear",
              display: "inline-block",
            }}
          >
            {w.value}
          </span>
        );
      })}
    </div>
  );
};
