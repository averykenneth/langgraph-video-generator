---
name: fetch-pexels
description: Download aviation stock videos and/or photos from Pexels for a given search query and automatically catalog them into the local libraries (videos.json, source_images.json). Usage: /fetch-pexels "<query>" [video|image|both] [count].
---

Grow the local asset libraries by pulling new stock media from Pexels and running the existing cataloguers on the downloads. Downloads are skipped when the file is already on disk or already indexed (dedup by `pexels_id` for videos, by SHA256 for images — handled downstream).

## When to use

- The script generator can't find a library asset that matches a beat (narration names a concept the current library doesn't cover).
- The user is prepping a new topic and wants to stage relevant b-roll / teaching photos before running `/generate`.
- A scene looks visually weak in Remotion Studio and the user wants more options.

Do **not** use this skill as part of the normal per-video generate flow. The pipeline is local-library-first; Pexels fetches are a library-building step, not a per-run fallback.

## Steps

1. **Clarify query intent if ambiguous.** Aviation search terms vary — "approach" might hit generic "approach" photos (gym, hiking) more than aviation. Prefer specific phrases: `"ILS approach cockpit"`, `"VOR CDI instrument"`, `"piper cub landing"`, `"cessna 172 panel"`. If the user gave a vague query, suggest 1-2 tighter phrasings before running.

2. **Run the fetcher**:

   ```bash
   npm run fetch:pexels -- --query "<query>" --type <video|image|both> --count <N> [--orientation portrait|landscape]
   ```

   Defaults: `--type both`, `--count 5`, video orientation `portrait` (TikTok/Shorts friendly), image orientation `landscape`. `count` is capped at 20 per type.

   The script:
   - Queries Pexels `/videos/search` and/or `/v1/search` with the query + orientation.
   - For videos: skips any `pexels_id` already present in `videos.json`; picks the best MP4 variant (hd > sd, matching orientation); saves to `public/videos/{pexels_id}.mp4`.
   - For images: saves to `public/source_images/pexels-{pexels_id}.jpg` (the source-image cataloguer will rename based on Gemini-suggested slug; SHA256 dedup catches re-downloads of the same photo).
   - Automatically invokes `npm run update:video-library` and/or `npm run update:source-images-library` after downloads complete (pass `--skip-catalog` to defer).

3. **If `PEXELS_API_KEY not set`**, tell the user to add it to `.claude/settings.local.json` (paste-only — do not write that file yourself; see memory).

4. **Handle "nothing new"** — if the script reports everything was already on disk or cataloged, suggest a different query phrasing rather than re-running the same one.

5. **Spot-check the new library entries** after the cataloguers run — same sanity checks described in the update-video-library and update-source-images-library skills (category, aviation_relevance, use_for, etc.). If Gemini tagged something obviously wrong, flag it to the user.

6. **Report**: query used, counts (videos / images downloaded vs skipped), and a one-line summary of the new library entries (id, category/type, orientation, duration/dimensions).

## Constraints

- Never write `.claude/settings.local.json` or any other secrets file — keys are paste-only.
- Do not bypass the cataloguers. If the user needs a raw download without cataloguing, pass `--skip-catalog` but warn them the files won't be visible to the script generator until they run `npm run update:video-library` / `npm run update:source-images-library`.
- Pexels attribution is captured by the video cataloguer (`pexels_url`, `photographer`, `photographer_url` from the Pexels API). Do not strip or modify these fields.
- Counts are clamped to [1, 20] per type. If the user asks for more, fetch in multiple passes with different queries rather than bypassing the cap.
- Aviation specificity matters — don't run generic queries like `"plane"` that will flood the library with low-relevance hits. Prefer phrases that the script generator's tag schema (`category`, `aviation_relevance`, `use_for`) can meaningfully differentiate.
