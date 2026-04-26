import "./env.js";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { DemoPromoScriptSchema, type DemoPromoScript } from "./demo-promo-types.js";

async function loadPromo(path: string): Promise<DemoPromoScript> {
  const raw = await readFile(path, "utf8");
  return DemoPromoScriptSchema.parse(JSON.parse(raw));
}

async function main() {
  const { values } = parseArgs({
    options: {
      demo: { type: "string" },
      promo: { type: "string" },
      out: { type: "string" },
      crf: { type: "string" },
      "jpeg-quality": { type: "string" },
      concurrency: { type: "string" },
    },
  });

  const promoPath =
    values.promo ?? (values.demo ? `promos/${values.demo}.json` : null);
  if (!promoPath) {
    throw new Error(
      "Usage: npm run compose:demo-promo -- --demo <slug>  (or --promo <path>)",
    );
  }

  const promo = await loadPromo(promoPath);
  console.log(`[demo-promo] ${promo.slug} → DemoPromo (${promo.total_seconds.toFixed(2)}s)`);

  const outDir = "out";
  await mkdir(outDir, { recursive: true });
  const outPath = values.out ?? join(outDir, `${promo.slug}-promo.mp4`);

  const entryPoint = resolve("src/remotion/index.ts");
  const serveUrl = await bundle({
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
  });

  const composition = await selectComposition({
    serveUrl,
    id: "DemoPromo",
    inputProps: { promo },
  });

  const concurrency = values.concurrency
    ? Number(values.concurrency)
    : Number(process.env.REMOTION_CONCURRENCY ?? 4);
  const crf = values.crf ? Number(values.crf) : undefined;
  const jpegQuality = values["jpeg-quality"]
    ? Number(values["jpeg-quality"])
    : undefined;

  const totalFrames = composition.durationInFrames;
  let lastPct = -1;
  const renderStart = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outPath,
    inputProps: { promo },
    concurrency,
    crf,
    jpegQuality,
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
  });

  console.log(`[demo-promo] wrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
