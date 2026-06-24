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

## Pipeline (LangGraph agent)

`npm run generate` runs a LangGraph state machine. Each node streams a ChatGPT-style status line as it works:

```
topics.yaml
  → load_topic        (read topic, load asset-usage counts)
  → analyze_coverage  (gpt-5-mini decides: is the local library enough?)
       ↓ gap
     fetch_assets     (Pexels — pluggable, see docs/agentic-pipeline.md)
       ↑ recheck (capped at AGENT_MAX_FETCH_ATTEMPTS=2)
  → generate_script   (gpt-5 picks ids from the local library + writes scenes)
  → synthesize_voice  (ElevenLabs → mp3 + speech marks; --skip-voice to skip)
  → finalize          (script.json + asset-usage.json updated, music suggestions printed)
```

Sample run:

```
◇ load_topic        "Crosswind Landing" (60s short) — library: 47 videos, 23 images
✨ analyze_coverage  14 unused videos but no ATC ground footage — fetching 2 queries.
◇ fetch_assets      pexels → "atc ground tower": 3 videos, 1 images
✨ analyze_coverage  Coverage is sufficient. Proceeding to script.
◇ generate_script   9 scenes, 142 words — visuals: local_video:6, local_image:2, simulator:1
◇ synthesize_voice  voice 47.8s; scenes retimed to speech marks
◇ finalize          script.json + asset-usage.json updated.
```

Full details + how to add a new asset source: [`docs/agentic-pipeline.md`](docs/agentic-pipeline.md). Print the graph: `npm run agent:visualize`.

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
| `npm run generate -- --topic <slug>` | Runs the agentic pipeline: checks coverage, fetches missing Pexels assets, scripts, synthesizes voice. |
| `npm run generate -- --topic <slug> --skip-voice` | Skip ElevenLabs synthesis. Useful when iterating on the script only. |
| `npm run generate -- --topic <slug> --brief docs/video-scripts/<file>.md` | Pass a markdown brief (hook, beats, hashtags) as primary creative direction. `topics.yaml` stays the structural spec. |
| `npm run agent:visualize` | Print the LangGraph topology as Mermaid (paste into mermaid.live). |
| `npm run fetch:pexels -- --query "<search>" [--type video\|image\|both] [--count 5]` | Manually fetch assets outside the agent loop. The agent calls the same underlying functions. |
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

## Why TypeScript and not Python?

Remotion is the center of gravity, and it's React/TS. A Python orchestrator would shell out to Node for the render, marshal `script.json` across a process boundary, and lose type-checking on the one artifact that actually matters. Playwright is the same story — first-class in TS.

Python would win on the AI/ML SDKs (Polly, Veo, nano-banana, Gemini), but those are thin HTTP wrappers in `src/providers/` — no ML training, just API calls. Not worth splitting the stack.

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
