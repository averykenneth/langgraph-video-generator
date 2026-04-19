import "./env.js";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { readFile, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ScriptSchema, type Script } from "./types.js";

async function loadScript(path: string): Promise<Script> {
  const raw = await readFile(path, "utf8");
  return ScriptSchema.parse(JSON.parse(raw));
}

async function main() {
  const { values } = parseArgs({
    options: {
      script: { type: "string", default: "script.json" },
      target: { type: "string", default: "short" },
      out: { type: "string" },
      concurrency: { type: "string" },
    },
  });

  const target = values.target ?? "short";
  const compositionId =
    target === "long" ? "Long" : target === "thumbnail" ? "Thumbnail" : "Short";

  const script = await loadScript(values.script ?? "script.json");
  console.log(`[compose] ${script.slug} → ${compositionId}`);

  const outDir = "out";
  await mkdir(outDir, { recursive: true });
  const outPath =
    values.out ??
    join(
      outDir,
      `${script.slug}-${target}.${compositionId === "Thumbnail" ? "png" : "mp4"}`,
    );

  const entryPoint = resolve("src/remotion/index.ts");
  const serveUrl = await bundle({ entryPoint, publicDir: resolve("public") });

  const composition = await selectComposition({
    serveUrl,
    id: compositionId,
    inputProps: { script },
  });

  if (compositionId === "Thumbnail") {
    await renderStill({
      composition,
      serveUrl,
      output: outPath,
      inputProps: { script },
    });
  } else {
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outPath,
      inputProps: { script },
      concurrency: values.concurrency ? Number(values.concurrency) : null,
    });
  }

  console.log(`[compose] wrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
