# rdVideoGenerator

Code-first short-form video pipeline for YouTube Shorts and TikTok. Focus: aviation / flight-training content. Claude Code is the orchestrator; the entire pipeline is TypeScript so any video is reproducible from git.

## Pipeline

```
topics.yaml
  → Anthropic API            (script.json: scenes, search_queries, cinematic prompts, captions, metadata)
  → AWS Polly                (voice.mp3 + speech_marks.json via Generative/Long-Form engine)   ┐
  → Pexels stock search      (broll/*.mp4 — tried FIRST for every broll scene)                  │
      └─ miss? → Vertex AI Veo 3.1 (AI fallback, ambience only)                                 ├─ parallel
  → Pexels stock search      (thumbnails/*-bg.png — tried FIRST)                                │
      └─ miss? → nano-banana (Gemini 2.5 Flash Image via Vertex AI — AI fallback)               │
  → Playwright + SVG/Jeppesen (simulator.png, charts.png — the real moat)                       ┘
  → Remotion compose         (TikTok.mp4 9:16, YouTube.mp4 16:9, Shorts.mp4 9:16)
  → Remotion Studio          (human review, tweak component props, re-render)
  → YouTube Data API v3 + TikTok Content Posting API (publish + schedule)
```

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
- **Stock-first.** Every b-roll scene and thumbnail tries Pexels before AI generation. The script emits both a `search_query` (plain keywords for stock) and a cinematic `prompt` (used only if stock misses). Free footage wins over paid generation when available.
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
