import { useEffect, useMemo, useState } from "react";
import {
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Scene, SpeechMark } from "../../pipeline/types.js";

type Props = {
  slug: string;
  orientation: "portrait" | "landscape";
  scenes?: Scene[];
};

// Phrase chunking: break when gap between successive words exceeds PAUSE_MS,
// or when the chunk hits MAX_WORDS. Tuned for short-form readability.
const PAUSE_MS = 320;
const MAX_WORDS = 4;

type Phrase = {
  startMs: number;
  endMs: number;
  words: SpeechMark[];
};

// Approx duration of the spoken last word — Google TTS doesn't give us word-end
// times, so we estimate from word length (roughly 70ms per character, clamped).
function estimateWordDurationMs(value: string): number {
  return Math.max(180, Math.min(700, value.length * 70));
}

const TRAILING_HOLD_MS = 400;

function chunkIntoPhrases(words: SpeechMark[]): Phrase[] {
  const phrases: Phrase[] = [];
  let current: SpeechMark[] = [];
  const flush = () => {
    if (current.length === 0) return;
    const first = current[0]!;
    const last = current[current.length - 1]!;
    const provisionalEnd = last.time + estimateWordDurationMs(last.value) + TRAILING_HOLD_MS;
    phrases.push({ startMs: first.time, endMs: provisionalEnd, words: current });
    current = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    const prev = current[current.length - 1];
    const gapTooBig = prev ? w.time - prev.time > PAUSE_MS + 200 : false;
    if (current.length >= MAX_WORDS || gapTooBig) flush();
    current.push(w);
  }
  flush();
  // Hold each phrase until the next one starts (caption-style), so there's no flicker gap.
  for (let i = 0; i < phrases.length - 1; i++) {
    phrases[i]!.endMs = Math.max(phrases[i]!.endMs, phrases[i + 1]!.startMs);
  }
  return phrases;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9.]/g, "");
}

function buildEmphasisIndex(scenes: Scene[] | undefined): Array<{
  startMs: number;
  endMs: number;
  words: Set<string>;
}> {
  if (!scenes) return [];
  return scenes
    .filter((s) => s.emphasis_words && s.emphasis_words.length > 0)
    .map((s) => ({
      startMs: s.start_seconds * 1000,
      endMs: s.end_seconds * 1000,
      words: new Set((s.emphasis_words ?? []).map(normalize)),
    }));
}

function isEmphasized(
  wordValue: string,
  wordTimeMs: number,
  index: ReturnType<typeof buildEmphasisIndex>,
): boolean {
  const norm = normalize(wordValue);
  if (!norm) return false;
  for (const bucket of index) {
    if (wordTimeMs >= bucket.startMs && wordTimeMs < bucket.endMs && bucket.words.has(norm)) {
      return true;
    }
  }
  return false;
}

export const Captions: React.FC<Props> = ({ slug, orientation, scenes }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const [speechMarks, setSpeechMarks] = useState<SpeechMark[]>([]);
  const [handle] = useState(() => delayRender(`speech-marks-${slug}`));

  useEffect(() => {
    let cancelled = false;
    fetch(staticFile(`speech_marks/${slug}.json`))
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (!cancelled) setSpeechMarks(data as SpeechMark[]);
      })
      .catch(() => {
        /* silent: no marks = no captions, not a fatal render error */
      })
      .finally(() => {
        if (!cancelled) continueRender(handle);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, handle]);

  const words = useMemo(() => speechMarks.filter((m) => m.type === "word"), [speechMarks]);
  const phrases = useMemo(() => chunkIntoPhrases(words), [words]);
  const emphasisIndex = useMemo(() => buildEmphasisIndex(scenes), [scenes]);

  if (words.length === 0) return null;

  const phrase = phrases.find((p) => timeMs >= p.startMs && timeMs < p.endMs);
  if (!phrase) return null;

  const activeIdx = phrase.words.findIndex((w, i) => {
    const next = phrase.words[i + 1];
    return timeMs >= w.time && (!next || timeMs < next.time);
  });

  const entryFrame = Math.max(0, frame - Math.round((phrase.startMs / 1000) * fps));
  const entry = spring({ frame: entryFrame, fps, config: { damping: 18, stiffness: 200, mass: 0.6 } });
  const entryY = interpolate(entry, [0, 1], [24, 0]);
  const entryOpacity = interpolate(entry, [0, 1], [0, 1]);

  const baseFontSize = orientation === "portrait" ? 96 : 64;
  const strokeWidthPx = orientation === "portrait" ? 10 : 7;

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "0.32em",
        padding: "0 64px",
        fontFamily: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        fontWeight: 900,
        fontSize: baseFontSize,
        lineHeight: 1.02,
        letterSpacing: "-0.015em",
        textTransform: "uppercase",
        transform: `translateY(${entryY}px)`,
        opacity: entryOpacity,
        // WebkitTextStroke gives the thick black outline that reads on any background.
        WebkitTextStroke: `${strokeWidthPx}px #000`,
        paintOrder: "stroke fill",
        textShadow: "0 6px 24px rgba(0,0,0,0.75)",
      }}
    >
      {phrase.words.map((w, i) => {
        const isActive = i === activeIdx;
        const emphasized = isEmphasized(w.value, w.time, emphasisIndex);
        const color = emphasized ? "#fde047" : isActive ? "#fef9c3" : "#ffffff";
        const scale = isActive ? 1.08 : 1.0;
        return (
          <span
            key={`${w.time}-${i}`}
            style={{
              color,
              transform: `scale(${scale})`,
              transition: "transform 60ms ease-out",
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
