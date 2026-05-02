# rdVideoGenerator

Code-first short-form video pipeline for YouTube Shorts and TikTok. Focus: aviation / flight-training content. Claude Code is the orchestrator; the entire pipeline is TypeScript so any video is reproducible from git.

## Pipeline (local-library-first)

```
topics.yaml
  → OpenAI / Anthropic        (script.json — every b-roll scene and still picks an id from
                               videos.json / source_images.json; script prompt is seeded with
                               the full local library catalogs so the model matches narration
                               to the best-fitting asset)
      │
      ├─ validate: every local_video.id resolves in public/videos/videos.json
      │            every local_image.id resolves in public/source_images/source_images.json
      │            thumbnail_image_id resolves too — hard-fail on any miss
      │
  → AWS Polly / Google TTS    (voice.mp3 + speech_marks.json for caption timing)
  → Playwright + SVG/Jeppesen (simulator.png, charts.png — the real moat)
  → Remotion compose          (reads script.json; local_video → OffthreadVideo on the library
                               file; local_image → <Img> on the library file; component /
                               simulator / chart rendered by React)
  → Remotion Studio           (human review, tweak component props, re-render)
  → YouTube Data API v3 + TikTok Content Posting API (publish + schedule)
```

**Pexels download and Veo / nano-banana generation paths are OFF by default.** The script generator only picks from the local libraries (or emits `component` / `simulator` / `chart` when nothing fits). To grow the pool, drop new files and run `/update-video-library` or `/update-source-images-library`.

## Stack

| Layer | Tool | Notes |
|---|---|---|
| Orchestrator | Node.js + TypeScript | `tsx` for scripts, `npm` for deps |
| Renderer | Remotion | React components: `<VORDiagram>`, `<ILSApproach>`, `<InstrumentPanel>`, `<FlightPath>`, `<ATCRadioWave>`, `<WeatherOverlay>`, `<CheckrideCountdown>` |
| Script gen | `claude -p` CLI subprocess | Reuses user's Claude Code subscription (no API key). Prompts for JSON wrapped in `<script_json>` tags; parses + retries on failure. Model env-overridable. |
| Voice | AWS Polly | Generative engine; request SpeechMarks (word + sentence) for caption timing |
| Stock video + images | Pexels API | Tried FIRST for broll and thumbnails — free, and often more realistic than AI. |
| B-roll fallback | Vertex AI Veo 3.1 | Only when stock misses. Fast for iteration ($0.15/sec), Standard for hero shot ($0.40/sec). **Never** for instruments/charts. |
| Thumbnail fallback | nano-banana (Gemini 2.5 Flash Image via Vertex AI) + Remotion | Only when stock misses. Branded composite rendered in Remotion. |
| Music | **Manual** (TikTok sounds / YouTube Creator Music) | Pipeline prints 3 Claude-picked suggestions per run; creator attaches in each platform's editor post-upload. No API for this — native trending sounds are Studio-only. |
| Captions | Polly SpeechMarks → Remotion | Word-level highlight animation |
| Simulator shots | Playwright | Automated flight-sim screenshots |
| Publishing | YouTube Data API v3, TikTok Content Posting API | OAuth once, store refresh tokens |

## Conventions

- **Everything is JSON-driven.** Input to Remotion is a single `script.json`. Editing a video = editing JSON, not dragging clips.
- **B-roll is ambience only.** Clouds, runways, skies. Mute audio; overlay Polly narration.
- **Local-library-first.** The script generator is given the full `videos.json` + `source_images.json` catalogs (id, category, tags, use_for, aviation_relevance, text_content, …) and picks by id. No downloads, no AI image/video generation at runtime. If the library lacks coverage, add assets first — don't paper over it with generation.
- **Technical accuracy over visual flash.** Real VOR frequencies, real approach plates, real checklist items. Verify every aviation detail against FAA sources before generating.
- **Cost discipline.** Target ~$1–2 per 60s video. Use Veo Fast for drafts, Standard only for the hero shot.
- **Reproducibility.** Same `topics.yaml` entry + same commit = same video. No hidden state.

## Secrets & config

- Project settings (committed): `.claude/settings.json` — permissions, non-secret env vars, hooks.
- Local secrets (**gitignored**): `.claude/settings.local.json` — all API keys, OAuth tokens, GCP service account path. Template at `.claude/settings.local.json.example`.
- `PreToolUse` hook blocks writes to `.env`, `credentials*.json`, `service-account*.json`, `*.pem`, `*.key`, and `settings.local.json`. Also blocks shell reads (`cat`, `head`, etc.) of the same.
- `Stop` hook runs `tsc --noEmit` and surfaces type errors.

## Commands you'll use

```bash
npm install
npx tsx src/pipeline/generate.ts --topic vor-basics     # run full pipeline
npx tsx src/pipeline/generate.ts --topic vor-basics \
  --brief docs/video-scripts/vor-basics.md              # + creator brief (hook/beats/hashtags)
npx remotion studio                                     # human review in browser
npx remotion render --props=script.json Short out.mp4   # final render
npx tsx src/publish/youtube.ts --video out.mp4          # upload
npx tsx src/publish/tiktok.ts --video out.mp4
```

## Directory layout (target)

```
src/
  pipeline/        # orchestration: generate.ts, compose.ts
  remotion/        # compositions + component library
    components/
    compositions/
    Root.tsx
  providers/       # thin wrappers: anthropic.ts, polly.ts, veo.ts, nanobanana.ts, stock.ts
  publish/         # youtube.ts, tiktok.ts (+ oauth refresh)
  assets/          # playwright sim-capture, SVG diagrams, Jeppesen charts (licensed)
topics.yaml        # topic queue
script.json        # latest generated script (gitignored)
```

## Non-goals (explicitly out of scope)

Avatars (HeyGen/Synthesia), no-code orchestrators (n8n/Make), CapCut, Descript. Add only if a concrete need emerges.
