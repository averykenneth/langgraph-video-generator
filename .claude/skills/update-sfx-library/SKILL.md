---
name: update-sfx-library
description: Analyse new SFX mp3 files in public/sfx/ and append metadata entries to public/sfx/sfx.json (the library the script generator reads). Usage: /update-sfx-library (no args — scans for files missing from the JSON).
---

Update `public/sfx/sfx.json` so every mp3 in `public/sfx/` has a metadata entry. The JSON is what the Anthropic script prompt reads via `renderSfxLibraryForPrompt()` — missing entries mean the model can't pick those sounds.

## Steps

1. **Find new files.** List every `.mp3` in `public/sfx/`, read the existing `public/sfx/sfx.json`, and compute the set of files NOT already covered by an entry (match on `file` field, not `id` — entries may alias one file under two ids).

   ```bash
   ls public/sfx/*.mp3
   ```

   If no new files, tell the user and stop.

2. **For each new file, measure:**
   - **Duration** (ms):
     ```bash
     ffprobe -v error -show_entries format=duration -of default=nk=1:nw=1 public/sfx/<file>.mp3
     ```
     Multiply by 1000, round to integer.

   - **Onset** — offset from file start to the main hit/peak. Run silencedetect at -20dB and take the end of the first silent region (or 0 if the file starts loud):
     ```bash
     ffmpeg -hide_banner -i public/sfx/<file>.mp3 -af silencedetect=noise=-20dB:d=0.05 -f null - 2>&1 | grep silence_end
     ```
     If the first `silence_end` is near the file start (<2.5s for most samples), that's the onset in seconds — multiply by 1000. If no silence detected, onset is ~the first audible transient — try `-30dB` threshold. For risers / long builds the onset is the CLIMAX, not the start of silence — listen (or inspect the waveform via `ffprobe -show_frames`) and identify where the peak energy lands. Round to integer ms.

   - **Loudness (integrated LUFS)**:
     ```bash
     ffmpeg -hide_banner -i public/sfx/<file>.mp3 -af ebur128=peak=true -f null - 2>&1 | tail -30
     ```
     Take the `I:` value (integrated loudness, e.g. `-14.2 LUFS`). Keep one decimal.

   - **Default gain (dB)** — the offset so the cue sits ~16 LU under typical narration (narration targets roughly -16 LUFS). Compute: `default_gain_db = round((-16) - loudness_lufs)`, then CLAMP to `[-12, +2]` and round to nearest integer. Loud samples (LUFS > -14) get negative gain; quiet samples (LUFS < -22) get 0 or slight positive. Never exceed +2.

3. **Classify character** (pick one):
   - `impact` — short transient hit (pops, clicks, booms)
   - `noisy` — broadband sweep or static (whooshes, glitches, radio)
   - `tonal` — repeating pitched loop (ticks, hums)
   - `melodic` — pitched bell/chime/musical hit
   - `build` — slow crescendo with a climax (risers)

4. **Pick an `id`.** Use the filename stem (no extension). If the file shadows an existing canonical id (e.g. another `whoosh`-category sample), keep its own descriptive stem — do NOT rename existing canonical ids (`whoosh`, `pop`, `click`, `boom`, `riser`, `ding`).

5. **Pick a `category`.** One of: `whoosh`, `pop`, `click`, `boom`, `riser`, `bell`, `glitch`, `radio`, `tick`, `typing`, or a new category if the file doesn't fit. Prefer an existing category.

6. **Author editorial fields** — these require listening/judgement; do NOT copy blindly from a similar entry:
   - `description` — one or two sentences. Mention duration, onset behaviour, timbre, and whether it's loud/soft relative to narration.
   - `use_for` — 2–4 concrete scenarios in aviation/flight-training short-form video (e.g. "ATC readback beat", "checkride countdown", "chart reveal"). Not generic ("cool moments").
   - `avoid_when` — 1–2 concrete anti-patterns ("scenes under 2s — tail bleeds", "dense dialogue — masks narration").
   - `pairs_with` — subset of `["cut", "fade", "whoosh", "whip", "flash"]` (the transitions defined in `src/pipeline/types.ts` TRANSITIONS).
   - `placement_hint` — how to set `at_ms` given the onset. If onset > 200ms, spell out the back-timing formula: `at_ms = moment_ms - <onset>`. For risers: `at_ms = scene_end_ms - <onset>` so the climax lands on the cut.

7. **Append the entry** to the `entries[]` array in `public/sfx/sfx.json`. Preserve the existing order — new entries go at the end. Group by category visually if obvious, but don't reorder existing entries. Use this shape:

   ```json
   {
     "id": "<filename-stem>",
     "file": "sfx/<filename>.mp3",
     "category": "<category>",
     "duration_ms": <int>,
     "onset_ms": <int>,
     "default_gain_db": <int>,
     "loudness_lufs": <float with 1 decimal>,
     "character": "<impact|noisy|tonal|melodic|build>",
     "description": "...",
     "use_for": ["...", "..."],
     "avoid_when": ["..."],
     "pairs_with": ["cut", "fade"],
     "placement_hint": "..."
   }
   ```

   If the new file is sonically identical to an existing canonical entry (same duration, same loudness ± 0.3 LUFS, same onset ± 20ms), add `"alias_of": "<canonical-id>"` and keep the description short ("Same sample backing `<canonical-id>`; explicit id for disambiguation.").

8. **Report** to the user: list each file added, its measured numbers, and the category you picked. If you had to guess (e.g. onset for a file with no clear silence), flag it so they can verify.

## Constraints

- Do NOT modify existing entries unless the user explicitly asks — the editorial fields were tuned by hand.
- Do NOT invent measurements. If a measurement fails, say so and skip the file rather than guessing.
- Preserve the `$schema_note` field at the top of the JSON.
- Keep the JSON valid — run `python3 -m json.tool public/sfx/sfx.json > /dev/null` after editing to verify.
- Do NOT create new canonical short ids (`whoosh`, `click`, etc.). Those are reserved for the curated defaults.
- If a sample is silent, clipping, or < 150ms, flag it and do not add an entry.
