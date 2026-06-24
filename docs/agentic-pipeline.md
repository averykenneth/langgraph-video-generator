# Agentic pipeline (LangGraph)

`npm run generate -- --topic <slug>` runs a LangGraph state machine. The agent decides whether the local library has enough non-overused coverage; if not, it fetches from Pexels, re-checks, then scripts.

## Graph

```
START
  ↓
load_topic
  ↓
analyze_coverage ◀──────────┐
  │                         │
  ├─ sufficient ──→ generate_script
  └─ gap + budget left ──→ fetch_assets ──┘
  ↓
generate_script
  ↓
synthesize_voice   (skipped with --skip-voice)
  ↓
finalize
  ↓
END
```

Print the live Mermaid: `npm run agent:visualize`.

## Streaming output

While running, the agent prints one line per status event:

```
◇ load_topic        "Nail the Crosswind Landing" (60s short, audience: student pilots) — library: 47 videos, 23 images
✨ analyze_coverage  14 unused videos but no ATC ground or runway-from-above footage — fetching 2 queries.
◇ fetch_assets      pexels → "atc ground tower": 3 videos, 1 images
◇ fetch_assets      Catalogued 3 videos + 1 images. Reloaded library.
✨ analyze_coverage  Coverage is sufficient. Proceeding to script.
◇ generate_script   9 scenes, 142 words — visuals: local_video:6, local_image:2, simulator:1
◇ synthesize_voice  voice 47.8s (LLM estimated 50.0s); scenes retimed to speech marks
◇ finalize          script.json + asset-usage.json updated. Review via: npm run studio
```

Set `DEBUG_AGENT_UPDATES=1` to also print raw LangGraph state-update events between status lines.

## Terminal usage

```bash
npm run generate -- --topic <slug>                     # full agentic run
npm run generate -- --topic <slug> --skip-voice        # script only (no TTS)
npm run generate -- --topic <slug> --brief docs/...md  # creative brief overrides
npm run agent:visualize                                # print graph as Mermaid
```

## Env vars

| Var | Default | Purpose |
|---|---|---|
| `OPENAI_AGENT_MODEL` | `gpt-5-mini` | Model for the coverage-analyst node (cheap). |
| `OPENAI_MODEL` | `gpt-5` | Model for the main script generator. |
| `AGENT_MAX_FETCH_ATTEMPTS` | `2` | Cap on `fetch → recheck` loops per run. |
| `PEXELS_API_KEY` | — | Required for the Pexels source. Missing → agent warns and proceeds with current library. |
| `DEBUG_AGENT_UPDATES` | `0` | If `1`, dump LangGraph update events to stdout. |

## Adding a new asset source

1. Create `src/pipeline/agent/sources/<name>.ts` exporting an `AssetSource` (see `sources/types.ts`).
2. Register it in `src/pipeline/agent/sources/registry.ts` by adding it to `ALL_SOURCES`. Order = preference.
3. `isConfigured()` should return `true` only when the source has credentials.

The agent fans over enabled sources per query and uses the first one that returns at least one download.

## Troubleshooting

- **Agent keeps looping.** `AGENT_MAX_FETCH_ATTEMPTS` clamps it. After that, the agent proceeds with what's there. Lower the cap if you want it to give up faster.
- **`fetch_assets` warns "no sources configured".** Set `PEXELS_API_KEY` in `.claude/settings.local.json`. The agent will still finish — it just won't grow the library.
- **Coverage analyst calls everything insufficient.** Check `public/asset-usage.json`: if every asset is overused (≥3), the library is genuinely tired and the agent is right. Add more assets or reset counts.
- **Cataloguer subprocess fails after a fetch.** Run `npm run update:video-library` / `npm run update:source-images-library` manually to surface the error; the agent shells out to the same scripts.
- **Skip the agent for one-off debugging?** Edit `src/pipeline/agent/graph.ts` to wire `load_topic → generate_script` directly. There's no flag — keeping one code path keeps the harness honest.
