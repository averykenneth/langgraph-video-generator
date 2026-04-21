---
name: update-source-images-library
description: Analyse new reference images in public/source_images/ and append metadata entries to public/source_images/source_images.json (the library the script generator will read for compositing sources, img2img references, and teaching visuals). Usage: /update-source-images-library (no args — scans for files missing from the JSON).
---

Update `public/source_images/source_images.json` so every image in `public/source_images/` has a metadata entry. The JSON mirrors `sfx.json` / `videos.json`: it's what the Anthropic script prompt will read when choosing a reference image for a Remotion backdrop, a nano-banana img2img seed, or a teaching beat.

The heavy lifting is automated in `src/pipeline/update-source-images-library.ts`. Your job is to invoke it, sanity-check the result, and flag anything that needs the user's attention.

## Steps

1. **Run the cataloguer**:

   ```bash
   npm run update:source-images-library
   ```

   The script is idempotent — it dedups by SHA256 of file contents (so re-dropping the same image under a new name is skipped), and skips filenames already present as entries. For each new image it:
   - Hashes file contents (dedup key).
   - Runs `ffprobe` for width, height, format.
   - Sends the full image to Gemini 2.5 Flash with a response schema for `suggested_slug` / `subject` / `category` / `type` / `description` / `tags` / `text_content` / `labeled` / `aviation_topic` / `best_for` / `avoid_when` / `mood` / `display_mode`.
   - Renames the file to `{suggested_slug}.{jpg|png|webp}` (collisions get `-2`, `-3`, ...).
   - Appends the entry, preserving `original_filename` for traceability.

   Supported extensions: `.jpg`, `.jpeg`, `.png`, `.webp`. Anything else is skipped with a log line.

2. **If any file errors out** (ffprobe failure, Gemini refusal, rename collision where both source and target exist), the script logs `[error] <file>: ...` or `[rename] target exists` and continues. Report the affected files to the user.

3. **Spot-check the output.** Read the new entries in `public/source_images/source_images.json` and verify:
   - `category` is one of: `instrument`, `cockpit`, `chart`, `diagram`, `aircraft-exterior`, `airport`, `procedure-plate`, `screenshot`, `illustration`, `other`.
   - `type` matches reality (`diagram` vs `photo` vs `screenshot` — Gemini sometimes conflates).
   - `aviation_topic` is a sensible kebab-case topic (e.g. `vor-navigation`, `ils-approach`, `airspace-classes`). `general` is acceptable only if the image is genuinely topic-agnostic.
   - `suggested_slug`-derived `id` is short and aviation-specific, not a generic phrase.
   - `text_content` captures visible labels/callouts accurately when `labeled: true`.
   - `best_for` entries are concrete short-form scenarios, not generic ("nice visual").
   - `display_mode` is `detail` for content-dense images (diagrams, charts, approach plates, labeled illustrations, UI screenshots — anything where readable text or callouts must stay visible) and `ambient` for photos / scenic clips where cropping is fine. The renderer uses this to pick `fit=contain` + a minimal zoom (detail) vs `fit=cover` + a gentle Ken-Burns zoom (ambient). If Gemini flagged a clearly labeled diagram as `ambient` or vice versa, flag it — edit by hand in the JSON.

   If an entry looks clearly wrong (e.g. a chart tagged as a photo, or a cockpit photo tagged `general`), flag it — do not silently regenerate. Editorial fixes should be hand-edited in the JSON so any prior human tuning isn't clobbered.

4. **Report** to the user: count of entries added, a one-line summary per entry (id, category/type, orientation, dimensions), and any warnings/errors/flagged entries.

## Constraints

- Do **not** modify existing entries — hand-tuned fields survive reruns by design. To re-tag, the user must delete the entry (and usually the renamed file) and rerun.
- Do **not** edit `source_images.json` by hand as part of this skill — always go through the script so hashes, dimensions, and schema-typed tags stay consistent.
- Do **not** rename files outside the script — filename and `file`/`id` fields must stay in sync, and `content_sha256` is the authoritative dedup key.
- Preserve the `$schema_note` field at the top of the JSON.
- If the source_images dir is missing or empty, tell the user and stop — don't create placeholder entries.
- Unsupported formats (SVG, GIF, HEIC, TIFF) are skipped silently by the script. If the user expects an SVG/HEIC in the library, tell them the script doesn't handle those yet rather than working around it.
