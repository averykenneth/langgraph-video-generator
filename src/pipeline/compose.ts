import "./env.js";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { readFile, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ScriptSchema, type Script } from "./types.js";
import {
  DemoPromoScriptSchema,
  type DemoPromoScript,
} from "./demo-promo-types.js";
import { Timer } from "./timing.js";

async function loadScript(path: string): Promise<Script> {
  const raw = await readFile(path, "utf8");
  return ScriptSchema.parse(JSON.parse(raw));
}

async function loadCuna(slug: string): Promise<DemoPromoScript> {
  const path = `promos/${slug}.json`;
  const raw = await readFile(path, "utf8").catch(() => {
    throw new Error(
      `cuña promo not found at ${path}. Run: npm run generate:demo-promo -- --demo ${slug}`,
    );
  });
  return DemoPromoScriptSchema.parse(JSON.parse(raw));
}

async function main() {
  const { values } = parseArgs({
    options: {
      script: { type: "string", default: "script.json" },
      target: { type: "string", default: "short" },
      out: { type: "string" },
      concurrency: { type: "string" },
      cuna: { type: "string" },
    },
  });

  const target = values.target ?? "short";
  const compositionId =
    target === "long" ? "Long" : target === "thumbnail" ? "Thumbnail" : "Short";

  const script = await loadScript(values.script ?? "script.json");

  if (values.cuna) {
    if (compositionId !== "Short") {
      throw new Error(`--cuna is only supported for target=short (got ${target})`);
    }
    const cuna = await loadCuna(values.cuna);
    script.cuna_promo = cuna;
    console.log(
      `[compose] cuña ${cuna.slug} attached (${cuna.total_seconds.toFixed(2)}s)`,
    );
  }

  console.log(`[compose] ${script.slug} → ${compositionId}`);

  const timer = new Timer(`compose-${script.slug}-${target}`);

  const outDir = "out";
  await mkdir(outDir, { recursive: true });
  const outPath =
    values.out ??
    join(
      outDir,
      `${script.slug}-${target}.${compositionId === "Thumbnail" ? "png" : "mp4"}`,
    );

  const entryPoint = resolve("src/remotion/index.ts");
  const serveUrl = await timer.time("webpack_bundle", () =>
    bundle({
      entryPoint,
      publicDir: resolve("public"),
      webpackOverride: (cfg) => ({
        ...cfg,
        resolve: {
          ...cfg.resolve,
          extensionAlias: {
            ".js": [".ts", ".tsx", ".js"],
            ".mjs": [".mts", ".mjs"],
          },
        },
      }),
    }),
  );

  const composition = await timer.time("select_composition", () =>
    selectComposition({
      serveUrl,
      id: compositionId,
      inputProps: { script },
    }),
  );

  const concurrency = values.concurrency
    ? Number(values.concurrency)
    : Number(process.env.REMOTION_CONCURRENCY ?? 4);

  if (compositionId === "Thumbnail") {
    await timer.time(
      "render_still",
      () =>
        renderStill({
          composition,
          serveUrl,
          output: outPath,
          inputProps: { script },
        }),
    );
  } else {
    const totalFrames = composition.durationInFrames;
    let lastPct = -1;
    const renderStart = Date.now();
    await timer.time(
      "render_media",
      () =>
        renderMedia({
          composition,
          serveUrl,
          codec: "h264",
          outputLocation: outPath,
          inputProps: { script },
          concurrency,
          onProgress: ({ renderedFrames, encodedFrames }) => {
            const pct = Math.floor((renderedFrames / totalFrames) * 100);
            if (pct > lastPct && pct % 10 === 0) {
              lastPct = pct;
              const elapsed = (Date.now() - renderStart) / 1000;
              const fps = renderedFrames / elapsed || 0;
              const eta = fps > 0 ? (totalFrames - renderedFrames) / fps : 0;
              console.log(
                `[render] ${pct}% (${renderedFrames}/${totalFrames} rendered, ${encodedFrames} encoded, ${fps.toFixed(1)} fps, ETA ${eta.toFixed(0)}s)`,
              );
            }
          },
        }),
      { totalFrames, concurrency, width: composition.width, height: composition.height },
    );
  }

  const timingPath = await timer.flush();
  timer.printSummary();
  console.log(`[compose] timing log: ${timingPath}`);
  console.log(`[compose] wrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
