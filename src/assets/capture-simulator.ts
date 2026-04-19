import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";

const SIM_URL = process.env.VOR_SIM_URL ?? "https://vor.oscarliang.com/";

export async function captureSimulatorScreenshot(opts: {
  frequency: string;
  radial?: number;
  outputPath: string;
}): Promise<string> {
  await mkdir(dirname(opts.outputPath), { recursive: true });

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(SIM_URL, { waitUntil: "networkidle" });

    await page
      .locator("input[name='frequency'], input#freq")
      .first()
      .fill(opts.frequency)
      .catch(() => {});
    if (opts.radial !== undefined) {
      await page
        .locator("input[name='obs'], input#obs")
        .first()
        .fill(String(opts.radial))
        .catch(() => {});
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: opts.outputPath, fullPage: false });
    return opts.outputPath;
  } finally {
    await browser.close();
  }
}

async function cli() {
  const { values } = parseArgs({
    options: {
      slug: { type: "string" },
      scene: { type: "string" },
      frequency: { type: "string" },
      radial: { type: "string" },
      out: { type: "string" },
    },
  });
  if (!values.frequency) throw new Error("--frequency required");
  const out =
    values.out ??
    `public/simulator/${values.slug ?? "default"}/${values.scene ?? "shot"}.png`;
  const path = await captureSimulatorScreenshot({
    frequency: values.frequency,
    radial: values.radial ? Number(values.radial) : undefined,
    outputPath: out,
  });
  console.log(path);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  cli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
