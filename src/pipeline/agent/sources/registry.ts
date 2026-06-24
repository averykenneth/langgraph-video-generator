import { pexelsSource } from "./pexels.js";
import type { AssetSource } from "./types.js";

// Ordered by preference. The agent tries each configured source until one
// returns at least one download for a given query. Add new sources here.
const ALL_SOURCES: AssetSource[] = [pexelsSource];

export function getEnabledSources(): AssetSource[] {
  return ALL_SOURCES.filter((s) => s.isConfigured());
}
