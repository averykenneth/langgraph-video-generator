import { useEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";

type MoveEvent = { t: number; x: number; y: number };

const cache = new Map<string, MoveEvent[]>();
const inflight = new Map<string, Promise<MoveEvent[]>>();

async function fetchAndParse(src: string): Promise<MoveEvent[]> {
  const text = await fetch(src).then((r) => r.text());
  const events: MoveEvent[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const e = JSON.parse(line) as { type: string; t: number; x: number; y: number };
    if (e.type === "move") events.push({ t: e.t, x: e.x, y: e.y });
  }
  events.sort((a, b) => a.t - b.t);
  return events;
}

export function useCursorEvents(src: string): MoveEvent[] | null {
  const [data, setData] = useState<MoveEvent[] | null>(cache.get(src) ?? null);
  const [handle] = useState(() => (cache.has(src) ? null : delayRender(`cursor:${src}`)));

  useEffect(() => {
    if (cache.has(src)) {
      if (handle) continueRender(handle);
      return;
    }
    let cancelled = false;
    let p = inflight.get(src);
    if (!p) {
      p = fetchAndParse(src);
      inflight.set(src, p);
    }
    p.then((events) => {
      cache.set(src, events);
      inflight.delete(src);
      if (cancelled) return;
      setData(events);
      if (handle) continueRender(handle);
    }).catch((err) => {
      console.error("[cursor-zoom] failed to load", src, err);
      inflight.delete(src);
      if (handle) continueRender(handle);
    });
    return () => {
      cancelled = true;
    };
  }, [src, handle]);

  return data;
}

// Smoothed cursor position at source time t (seconds). Averages over a ±75 ms
// window — kills the jitter without lagging visibly. Falls back to the last
// known position if the window is empty.
export function cursorAt(events: MoveEvent[], t: number): [number, number] {
  if (events.length === 0) return [0, 0];
  let lo = 0;
  let hi = events.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const m = events[mid]!;
    if (m.t <= t) lo = mid;
    else hi = mid - 1;
  }
  const t0 = t - 0.075;
  const t1 = t + 0.075;
  let sumX = 0;
  let sumY = 0;
  let n = 0;
  for (let i = lo; i >= 0; i--) {
    const e = events[i]!;
    if (e.t < t0) break;
    sumX += e.x;
    sumY += e.y;
    n++;
  }
  for (let i = lo + 1; i < events.length; i++) {
    const e = events[i]!;
    if (e.t > t1) break;
    sumX += e.x;
    sumY += e.y;
    n++;
  }
  const anchor = events[lo]!;
  if (n === 0) return [anchor.x, anchor.y];
  return [sumX / n, sumY / n];
}

// Computes a CSS transform that places (cx, cy) of the source at the center
// of the target viewport, scaled by `zoom` over the base height-fit scale,
// then bounds-clamped so we never reveal empty space outside the source.
export function cropTransform(
  cx: number,
  cy: number,
  zoom: number,
  source: { w: number; h: number },
  target: { w: number; h: number },
): { scale: number; tx: number; ty: number } {
  const baseScale = target.h / source.h;
  const scale = baseScale * Math.max(1, zoom);
  let tx = target.w / 2 - cx * scale;
  let ty = target.h / 2 - cy * scale;
  const minTx = target.w - source.w * scale;
  const minTy = target.h - source.h * scale;
  tx = Math.min(0, Math.max(minTx, tx));
  ty = Math.min(0, Math.max(minTy, ty));
  return { scale, tx, ty };
}
