import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

type Entry = {
  step: string;
  ms: number;
  ok: boolean;
  metadata?: Record<string, unknown>;
};

const TIMING_DIR = process.env.TIMING_DIR ?? "debug/timing";
const HEARTBEAT_INTERVAL_MS = Number(process.env.PIPELINE_HEARTBEAT_MS ?? "15000");

export class Timer {
  private entries: Entry[] = [];
  private startedAt = Date.now();
  private runId: string;
  private ctxLabel: string;

  constructor(label: string) {
    this.ctxLabel = label;
    this.runId = new Date().toISOString().replace(/[:.]/g, "-");
  }

  async time<T>(
    step: string,
    fn: () => Promise<T>,
    metadata?: Record<string, unknown>,
  ): Promise<T> {
    const start = Date.now();
    const sceneId = typeof metadata?.sceneId === "string" ? ` ${metadata.sceneId}` : "";
    const heartbeat =
      HEARTBEAT_INTERVAL_MS > 0
        ? setInterval(() => {
            const elapsed = ((Date.now() - start) / 1000).toFixed(0);
            console.log(`[${step}${sceneId}] still running (${elapsed}s)`);
          }, HEARTBEAT_INTERVAL_MS)
        : null;
    try {
      const result = await fn();
      this.entries.push({ step, ms: Date.now() - start, ok: true, metadata });
      return result;
    } catch (err) {
      this.entries.push({
        step,
        ms: Date.now() - start,
        ok: false,
        metadata: { ...metadata, error: (err as Error).message },
      });
      throw err;
    } finally {
      if (heartbeat) clearInterval(heartbeat);
    }
  }

  mark(step: string, ms: number, metadata?: Record<string, unknown>): void {
    this.entries.push({ step, ms, ok: true, metadata });
  }

  async flush(): Promise<string> {
    const totalMs = Date.now() - this.startedAt;
    await mkdir(TIMING_DIR, { recursive: true });
    const path = join(TIMING_DIR, `${this.ctxLabel}-${this.runId}.json`);
    const payload = {
      runId: this.runId,
      label: this.ctxLabel,
      startedAt: new Date(this.startedAt).toISOString(),
      totalMs,
      totalSeconds: +(totalMs / 1000).toFixed(2),
      steps: this.entries.map((e) => ({
        ...e,
        seconds: +(e.ms / 1000).toFixed(2),
      })),
    };
    await writeFile(path, JSON.stringify(payload, null, 2));
    return path;
  }

  printSummary(): void {
    const totalMs = Date.now() - this.startedAt;
    const grouped = new Map<string, { ms: number; count: number }>();
    for (const e of this.entries) {
      const g = grouped.get(e.step) ?? { ms: 0, count: 0 };
      g.ms += e.ms;
      g.count += 1;
      grouped.set(e.step, g);
    }
    const rows = [...grouped.entries()]
      .sort((a, b) => b[1].ms - a[1].ms)
      .map(([step, { ms, count }]) => {
        const pct = ((ms / totalMs) * 100).toFixed(1).padStart(5);
        const sec = (ms / 1000).toFixed(2).padStart(7);
        const suffix = count > 1 ? ` (${count} calls)` : "";
        return `  ${pct}%  ${sec}s  ${step}${suffix}`;
      });
    console.log("");
    console.log(`Timing breakdown [${this.ctxLabel}] — total ${(totalMs / 1000).toFixed(2)}s:`);
    for (const r of rows) console.log(r);
    console.log("");
  }
}
