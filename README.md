# rdVideoGenerator

Code-first short-form video pipeline for YouTube Shorts and TikTok. Aviation / flight-training content. Claude Code orchestrates; the whole pipeline is TypeScript — reproducing any video is `git checkout <sha> && npm run generate -- --topic <slug>`.

## Quickstart

```bash
npm install
cp .claude/settings.local.json.example .claude/settings.local.json   # then fill in keys
gcloud auth application-default login                                # for Vertex AI
aws configure                                                        # for Polly

npm run generate -- --topic vor-basics    # script + voice + b-roll + thumbnail
npm run studio                            # preview in browser, tweak, re-render
npm run compose -- --target short         # render out/vor-basics-short.mp4
npm run publish:youtube -- --video out/vor-basics-short.mp4
```

> **Why `--` ?** npm forwards flags to the script only when separated by `--`. Without it, `--topic` is eaten by npm itself.

## Pipeline

```
topics.yaml
  → Anthropic API            (script.json: scenes, search_queries, cinematic prompts, metadata)
  → AWS Polly                (voice.mp3 + speech_marks.json, Generative engine)   ┐
  → Pexels stock video       (broll/*.mp4 — tried FIRST)                          │
      ↓ miss                                                                      ├─ parallel
      Vertex AI Veo 3.1      (AI-generated ambience as fallback)                  │
  → Pexels stock photo       (thumbnails/*-bg.png — tried FIRST)                  │
      ↓ miss                                                                      │
      nano-banana            (Gemini 2.5 Flash Image via Vertex AI — fallback)    ┘
  → Playwright + SVG/charts  (simulator.png, chart.png — technical accuracy)
  → Remotion                 (Short 9:16, Long 16:9, Thumbnail 1280×720)
  → Remotion Studio          (human review — 3–5 min)
  → YouTube / TikTok APIs    (publish + schedule)
  → Music: added MANUALLY by you in each platform's editor after upload.
           The pipeline prints 3 Claude-picked suggestions at the end of each run.
```

**Sourcing policy:** every b-roll scene and thumbnail tries **Pexels stock** before any AI call. Free footage wins when available — it's often more realistic than AI, costs nothing, and the script includes both plain keywords (for stock) and a cinematic prompt (for the fallback). Override with `--stock-only` or `--ai-only` flags.

## Requirements

- Node.js ≥ 20, npm (ships with Node)
- AWS credentials with Polly permission (region `us-east-1` by default)
- Google auth for Veo 3.1 + nano-banana — **pick one**:
  - **Simple:** `GEMINI_API_KEY` (from [aistudio.google.com/apikey](https://aistudio.google.com/apikey)). Billing must be enabled — Veo is paid-tier.
  - **Enterprise:** `GOOGLE_CLOUD_PROJECT` + `GOOGLE_APPLICATION_CREDENTIALS` (Vertex AI service account). Use this if you want unified GCP billing or need region control.
  - If both are set, `GEMINI_API_KEY` wins.
- Claude Code CLI (`claude`) on PATH — script generation shells out to your local Claude Code install, reusing your Claude.ai subscription login. No Anthropic API key required; counts against your subscription usage.
- Pexels API key (free — [pexels.com/api](https://www.pexels.com/api/))
- YouTube OAuth client + refresh token — see [`docs/publishing-setup.md`](docs/publishing-setup.md)
- TikTok Content Posting API access token — see [`docs/publishing-setup.md`](docs/publishing-setup.md)
- `ffmpeg` on PATH (Remotion renderer)

All secrets live in `.claude/settings.local.json` (gitignored). Template: `.claude/settings.local.json.example`. See `CLAUDE.md` for the full env var list and pipeline architecture.

## Commands

| Command | What it does |
|---|---|
| `npm run generate -- --topic <slug>` | Runs the full pipeline. Stock-first, AI fallback. Writes `script.json` + `public/`. |
| `npm run generate -- --topic <slug> --stock-only` | Only use Pexels. Skip the AI fallback entirely (scenes that miss get no footage). |
| `npm run generate -- --topic <slug> --ai-only` | Skip stock search. Go straight to Veo 3.1 + nano-banana. |
| `npm run generate -- --topic <slug> --standard` | Uses Veo 3.1 **Standard** (4× the Fast cost) — save for hero videos. |
| `npm run generate -- --topic <slug> --skip-broll` | Skip b-roll entirely. Also `--skip-voice`, `--skip-thumbnail`. |
| `npm run generate -- --topic <slug> --brief docs/video-scripts/<file>.md` | Pass a markdown brief (hook, beat-by-beat narration, hashtags) to the script generator as primary creative direction. `topics.yaml` stays the structural spec. |
| `npm run studio` | Opens Remotion Studio in the browser for live preview + prop tweaking. |
| `npm run compose -- --target short\|long\|thumbnail` | Render final output via `@remotion/renderer`. |
| `npm run compose -- --cuna <slug>` | Attach a pre-built cuña (sponsor stinger) as end-roll. See `docs/demo-promo-pipeline.md`. |
| `npm run render:short` / `render:long` / `render:thumbnail` | Shortcut CLI renders. |
| `npm run capture:sim -- --frequency 113.2 --slug vor-basics --scene intro` | Playwright VOR-sim screenshot. |
| `npm run publish:youtube -- --video out/<file>.mp4` | OAuth upload, optional `--publish-at <ISO>` to schedule. |
| `npm run publish:tiktok -- --video out/<file>.mp4` | Content Posting API upload. |
| `npm run auth:youtube` / `auth:tiktok` | One-time OAuth helpers — print the refresh / access tokens to paste into `.claude/settings.local.json`. See [`docs/publishing-setup.md`](docs/publishing-setup.md). |
| `npm run typecheck` | `tsc --noEmit`. |

## Adding a topic

Append to `topics.yaml`:

```yaml
- slug: crosswind-technique
  title: "Nail the Crosswind Landing"
  angle: "Stop looking at the centerline. Here's where your eyes actually go."
  audience: "student pilots"
  duration_seconds: 60
  platform: short
  key_points:
    - "Sight picture shifts with crab angle"
    - "Slip vs crab decision at 50 ft AGL"
    - "Upwind wheel first — and why"
  assets:
    chart: "KBOS AIRPORT DIAGRAM"
```

Then `npm run generate -- --topic crosswind-technique`.

## Layout

```
src/
  pipeline/     orchestrator (generate.ts, compose.ts), shared Zod types
  providers/    anthropic, polly, veo, nanobanana, stock (Pexels) — one thin wrapper each
  remotion/
    compositions/  Short, Long, Thumbnail
    components/    AviationComponents (VOR, ILS, InstrumentPanel, ...), Captions, SceneRenderer
  publish/      youtube, tiktok
  assets/       capture-simulator (Playwright)

topics.yaml     topic queue
script.json     last generated script (gitignored)
public/         Remotion static assets (voice, speech_marks, broll, simulator, charts, thumbnails)
out/            rendered MP4s (gitignored)
```

## Conventions

- **Visual type is the moat.** Factual visuals (VOR, ILS, approach plates, instrument panels) use Remotion components or simulator screenshots. AI b-roll is ambience only — clouds, runways, skies, muted.
- **JSON in, MP4 out.** To change a video, edit `script.json` and re-render. Never drag clips.
- **Cost discipline.** Pexels is free — use it. Veo Fast for drafts when stock misses ($0.15/sec), Standard only for hero shots ($0.40/sec). Expect many videos to cost near-zero in footage if topics match stock well.
- **Checkride-grade accuracy.** No made-up VOR frequencies, approach minimums, or procedures. The script generator is prompted aggressively on this; verify on review.

## Troubleshooting

- **`tsc --noEmit` runs after every Claude turn** (Stop hook in `.claude/settings.json`). If it gets noisy during iteration, remove or gate the hook.
- **Veo 3.1 is preview.** Expect occasional schema drift in `@google/genai`; the wrapper in `src/providers/veo.ts` is the place to adapt.
- **`claude: command not found`?** Install Claude Code globally (`npm i -g @anthropic-ai/claude-code` or per your install) and verify `claude --version` works. Override `CLAUDE_CLI` if the binary lives at a non-standard path.
- **Script generation returns invalid JSON?** The provider retries once. If it still fails, the raw response will log; usually caused by Claude wrapping output in prose despite instructions. Try a more specific topic or shorten key_points.
- **Stock search returning nothing?** Check `PEXELS_API_KEY` is set. Pexels rejects without a key (even though the API is free). Also try broader keywords in the script — "cessna 172 landing at sunset" misses more than "cessna landing".
- **nano-banana 404?** Model availability varies by region. On Vertex, try `GOOGLE_CLOUD_LOCATION=us-central1`. Override `NANO_BANANA_MODEL` if Google renames the model (Gemini API sometimes uses a dated suffix like `gemini-2.5-flash-image-preview`).
- **Veo 403 with `GEMINI_API_KEY`?** Billing isn't enabled on the Google Cloud project backing the API key. Veo is a paid-tier feature. Enable billing at [console.cloud.google.com/billing](https://console.cloud.google.com/billing), or override `VEO_MODEL` / `VEO_FAST_MODEL` if the model name changed.
- **TikTok Content Posting API requires app approval.** During development, use `SELF_ONLY` privacy — it publishes to your drafts without going public.
- **Captions not showing?** `public/speech_marks/<slug>.json` must exist. Run `npm run generate -- --topic <slug>` (optionally with `--skip-broll --skip-thumbnail`) to produce it.
