import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const LOCAL_SETTINGS = resolve(".claude/settings.local.json");

function loadLocalEnv(): void {
  if (!existsSync(LOCAL_SETTINGS)) return;
  let cfg: { env?: Record<string, string> };
  try {
    cfg = JSON.parse(readFileSync(LOCAL_SETTINGS, "utf8"));
  } catch {
    return;
  }
  if (!cfg.env) return;
  for (const [key, value] of Object.entries(cfg.env)) {
    if (typeof value === "string" && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadLocalEnv();
