---
name: update-video-library
description: Analyse new stock mp4 files in public/videos/ and append metadata entries to public/videos/videos.json (the library the script generator will read for local b-roll). Usage: /update-video-library (no args — scans for files missing from the JSON).
---

Update `public/videos/videos.json` so every mp4 in `public/videos/` has a metadata entry. The JSON mirrors `public/sfx/sfx.json`: it's what the Anthropic script prompt will read when choosing local b-roll before falling through to Pexels search / Veo.

The heavy lifting is automated in `src/pipeline/update-video-library.ts`. Your job is to invoke it, sanity-check the result, and flag anything that needs the user's attention.

## Steps

1. **Run the cataloguer**:

   ```bash
   npm run update:video-library
   ```

   The script is idempotent — files already covered by a `pexels_id` entry in `videos.json` are skipped. It:
   - Parses the Pexels id from each filename (leading digits).
   - Runs `ffprobe` for duration, width, height, fps, codec, size, audio.
   - Calls Pexels `/videos/videos/{id}` for attribution + canonical slug (requires `PEXELS_API_KEY` in `.claude/settings.local.json`).
   - Extracts a mid-clip keyframe with ffmpeg and sends it to Gemini 2.5 Flash with a response schema for category/description/tags/time_of_day/weather/motion/mood/has_aircraft/has_people/aviation_relevance/use_for/avoid_when/placement_hint.
   - Renames the file to `{pexels_id}-{slug}.mp4` and appends the entry.

2. **If the script reports `PEXELS_API_KEY not set`**, tell the user: attribution fields (`pexels_url`, `photographer`, `photographer_url`) will be null and slugs will fall back to `pexels-{id}`. Ask them to add the key to `.claude/settings.local.json` — do **not** write that file yourself (it's paste-only; see memory). Once the key is in place they can rerun the skill to pick up any newly-added files; existing entries won't be re-enriched automatically.

3. **If any file errors out** (ffprobe failure, Gemini refusal, rename collision), the script logs `[error] <file>: ...` and continues. Report the affected files to the user so they can inspect manually — do not silently drop them.

   **Non-Pexels files** (e.g. YouTube rips, screen recordings) will be logged as `[skip] <file>: cannot parse Pexels id` and NOT catalogued. The cataloguer only auto-processes filenames with a leading Pexels numeric id. To catalogue these manually:

   a. **Rename the file to a clean slug** (no spaces, parens, punctuation) — e.g. `Insane Hard Landing! (1080p).mp4` → `hard-landing-compilation-turboprop.mp4`. This becomes both the `id` (stem) and `file` field.
   b. **Extract 2-4 representative frames** with ffmpeg at spread timestamps across the clip — single mid-clip keyframes miss temporal variation (a 37s compilation may show landing, takeoff, and taxi in different thirds):
      ```bash
      ffmpeg -y -ss <t_sec> -i <video> -frames:v 1 -q:v 2 /tmp/frame-N.jpg
      ```
   c. **Get Gemini tags for each frame** via the source-images cataloguer as a one-shot tagging pass: drop the extracted jpgs into `public/source_images/`, run `npm run update:source-images-library`, and read the resulting entries in `source_images.json`. **This is a temporary use of the image library** — these frame entries must be deleted once you've harvested the tags (they're not real source images).
   d. **Hand-craft a video entry** in `public/videos/videos.json` using the aggregate of the frame-level tags. Required shape:
      - Technical fields from `ffprobe`: `duration_ms`, `width`, `height`, `fps`, `codec`, `size_bytes`, `has_audio`, `orientation` (derive from width/height).
      - Attribution fields `pexels_id`, `pexels_url`, `photographer`, `photographer_url` → all `null`.
      - `id` = filename stem, `file` = `videos/<filename>.mp4`.
      - Content fields (`category`, `description`, `tags`, `time_of_day`, `weather`, `motion`, `mood`, `has_aircraft`, `has_people`, `aviation_relevance`, `use_for`, `avoid_when`, `placement_hint`) synthesized from the frames. The description should cover what the whole clip contains, not just one frame.
   e. **Clean up** — delete the temporary jpg files from `public/source_images/` and remove their entries from `source_images.json` (jq filter or manual edit). Leaving frame extracts in the image library pollutes it.
   f. **Typecheck** with `npx tsc --noEmit` after editing — `pexels_id: number | null` is supported by the types; earlier versions required non-null.

4. **Spot-check the output.** Read the new entries in `public/videos/videos.json` and sanity-check:
   - `category` is one of: `cockpit`, `aircraft-exterior`, `aerial-skies`, `sunset-sunrise`, `runway`, `airport`, `instruments`, `atc`, `weather`, `ground-ops`, `other`.
   - `aviation_relevance` is `direct` for clips with clear aviation subject matter, `ambient` for sky/cloud/weather, `low` only if genuinely unrelated.
   - `description` is factual (no poetic language). If an entry reads like ad copy, flag it to the user.
   - `use_for` / `avoid_when` are concrete aviation-shorts scenarios, not generic ("cool moments").

   If any entry looks clearly wrong (e.g. a cockpit clip tagged `aerial-skies`), tell the user — editorial fixes should be hand-edited in the JSON, not regenerated, so earlier human tuning isn't clobbered.

5. **Report** to the user: count of entries added, a one-line summary per entry (id, category, orientation, duration), and any warnings/errors/flagged entries from the steps above.

## Constraints

- Do **not** modify existing entries — the editorial fields may have been hand-tuned. If the user wants to re-tag an entry, they should delete it from `videos.json` first, then rerun the skill.
- Do **not** edit `videos.json` by hand for files the cataloguer already handles — always go through the script so measurements and tagging stay consistent. Hand-editing is only permitted for non-Pexels files (see step 3) or for editorial fixes to existing entries.
- Do **not** rename files outside the script — filename and `file`/`id` fields must stay in sync.
- Preserve the `$schema_note` field at the top of the JSON.
- If the videos dir is missing or empty, tell the user and stop — don't create placeholder entries.
