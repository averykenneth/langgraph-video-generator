import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { Transition } from "./types.js";

export type SfxCharacter = "impact" | "tonal" | "noisy" | "melodic" | "build";

export type SfxEntry = {
  id: string;
  file: string;
  category: string;
  duration_ms: number;
  onset_ms: number;
  default_gain_db: number;
  loudness_lufs: number;
  character: SfxCharacter;
  description: string;
  use_for: string[];
  avoid_when: string[];
  pairs_with: Transition[];
  placement_hint: string;
  alias_of?: string;
};

const LIBRARY_JSON_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/sfx/sfx.json",
);

function loadLibrary(): SfxEntry[] {
  const raw = readFileSync(LIBRARY_JSON_PATH, "utf8");
  const parsed = JSON.parse(raw) as { entries: SfxEntry[] };
  return parsed.entries;
}

export const SFX_LIBRARY: readonly SfxEntry[] = loadLibrary();

export const SFX_IDS: readonly string[] = SFX_LIBRARY.map((e) => e.id);

export function isKnownSfxId(id: string): boolean {
  return SFX_LIBRARY.some((e) => e.id === id);
}

export function renderSfxLibraryForPrompt(): string {
  const canonicalFirst = [...SFX_LIBRARY].sort((a, b) => {
    const aAlias = a.alias_of ? 1 : 0;
    const bAlias = b.alias_of ? 1 : 0;
    if (aAlias !== bAlias) return aAlias - bAlias;
    return a.id.localeCompare(b.id);
  });
  const lines = canonicalFirst.map((s) => {
    const uses = s.use_for.map((u) => `"${u}"`).join(", ");
    const avoid = s.avoid_when.map((a) => `"${a}"`).join(", ");
    const header = `### ${s.id}  (file: ${s.file}, category: ${s.category}, duration: ${s.duration_ms}ms, onset: ${s.onset_ms}ms, default gain: ${s.default_gain_db >= 0 ? "+" : ""}${s.default_gain_db}dB)`;
    const alias = s.alias_of ? `\n- Alias of: \`${s.alias_of}\`` : "";
    return [
      header,
      `- Character: ${s.character}. ${s.description}${alias}`,
      `- Use for: ${uses}`,
      `- Avoid when: ${avoid}`,
      `- Pairs with transitions: ${s.pairs_with.join(", ")}`,
      `- Placement: ${s.placement_hint}`,
    ].join("\n");
  });
  return lines.join("\n\n");
}
