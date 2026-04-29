# Demo-promo pipeline

Turn a screen recording + cursor track into a 9:16 promo with VO, captions, music, and SFX.

## Inputs you need

- An mp4 of the demo (any resolution; the pipeline crops to vertical)
- A `.mouse.jsonl` cursor track recorded alongside it (see `docs/mouse-recorder.md` for how to capture)
- An ElevenLabs API key in `.claude/settings.local.json` under `env.ELEVENLABS_API_KEY`
- Optional: a logo PNG at `public/branding/<logo>.png`, and a song under `public/songs/`

## Four-step run

```bash
# 1. Drop assets
cp my-demo.mp4         public/app-demo/my-demo.mp4
cp my-demo.mouse.jsonl public/app-demo/my-demo.mouse.jsonl

# 2. Author demos/<slug>.yaml  (see "Config shape" below)
$EDITOR demos/myproduct.yaml

# 3. Generate VO + speech marks + promo script
npm run generate:demo-promo -- --demo myproduct

# 4. Render
npm run compose:demo-promo -- --demo myproduct
# → out/myproduct-promo.mp4
```

To iterate, change the YAML and re-run step 3 (regenerates VO) or just step 4 (faster, reuses the existing VO).

## Config shape

```yaml
slug: myproduct                      # used for filenames everywhere
title: My Product
voice_id: pNInz6obpgDQGcFmaJgB       # Adam (default). Todd: g14YnDYCsy3k7XLlcKlO
width: 1080                          # output dimensions
height: 1920
fps: 30

# One paragraph, period-separated. Sentences must be unique enough that each
# beat anchor below can find its sentence by prefix.
narration: |
  Tired of confusing X? My Product fixes it. Click here to start. ...

# Voice TTS gets natural pronunciation; captions show what humans expect.
url_rewrites:
  - spoken: myproduct dot com
    display: myproduct.com

source:
  video: app-demo/my-demo.mp4        # path under public/
  mouse: app-demo/my-demo.mouse.jsonl
  width: 2750                        # native source resolution
  height: 1660

music:
  song_id: synthwave-goose-blade-runner-2049   # filename under public/songs/ (no .mp3)
  voice_duck_db: -28                 # gain while VO plays
  tail_db: -18                       # gain after VO ends (outro)

beats:
  # Each beat is a "scene". The beat's start time on screen is locked to
  # the actual TTS time of the sentence whose prefix matches `sentence_starts_with`.
  # The beat ends when the next beat starts; the last beat ends at voice end.
  - sentence_starts_with: "Tired of confusing"   # case/punctuation insensitive
    src_start: 0                                 # source video time (seconds)
    src_end: 3                                   # plays src 0–3 stretched to fit
    zoom: 1.0                                    # 1.0 = height-fit; >1 = cropped tighter
    focal: { x: 1375, y: 830 }                   # source-pixel coords, OR:
    #focal: cursor                               # follow the smoothed cursor

  - sentence_starts_with: "Click here"
    src_start: 45
    src_end: 52
    zoom: 1.15
    focal: cursor
    sfx:
      - { kind: click, at: 1.6, gain_db: -6 }    # `kind` = filename in public/sfx/ (no .mp3)
    text: "ONE CLICK"                            # optional overlay; captions handle most copy
    text_style: caption                          # or "title" (big, bottom of frame)

outro:
  duration_seconds: 7
  logo_image: branding/myproduct_logo.png
  headline_line1: "Headline first half"
  headline_line2: "punchy second half."          # rendered in accent color
  url: myproduct.com
  footer: "free · no signup · in your browser"
  accent_color: "#7dd3fc"
  sfx:
    - { kind: cinematic-whoosh-fast-transition-1492, at: 0, gain_db: -8 }
```

## How beat anchoring works

ElevenLabs varies pacing run-to-run. Hard-coding `promo_start` would mean re-tuning every regen. Instead each beat names a sentence prefix; the generator looks up that sentence's actual TTS time and pins the beat there. Visuals stay locked to voice forever.

Implication: rewrite a sentence in `narration` and the matching beat must update its `sentence_starts_with` to the new prefix.

## Picking focal coordinates

Source-pixel space, origin top-left. Easy way:

```bash
# Pull a frame at the moment you want to focus on
ffmpeg -ss 30 -i public/app-demo/my-demo.mp4 -frames:v 1 -vf "scale=1280:-1" /tmp/f.jpg
# Eyeball the (x_img, y_img) of the target. If the saved image is W_img × H_img:
#   focal.x = x_img * src_width  / W_img
#   focal.y = y_img * src_height / H_img
```

For action that follows the cursor (clicks, hovers), use `focal: cursor` instead — it follows the smoothed JSONL.

## Common gotchas

- **`sentence_starts_with` not found** → the prefix doesn't match any sentence in `narration`. Check punctuation and the actual sentence boundary.
- **Caption shows "RADIALCOACH DOT COM"** → add it to `url_rewrites`.
- **`src_end` past the video's duration** → the video freezes on its last frame for the remainder. Trim `src_end` to fit.
- **Cropping reveals a black bar** at top/bottom → either lower the source resolution mismatch (set `source.width/height` to the actual mp4 dims with `ffprobe`), or nudge the focal toward center.
- **Voice gets clipped at the end** → outro starts immediately after the last word + 0.6s tail. If a sentence-final word ends abruptly, add a trailing period or extra space in `narration`.

## Outputs

```
public/voice/<slug>.mp3              ← TTS audio
public/speech_marks/<slug>.json      ← word/sentence timings (post URL-rewrite)
promos/<slug>.json                   ← compiled cut sheet
out/<slug>-promo.mp4                 ← final render
```

## Tweaks during a render

```bash
npm run compose:demo-promo -- --demo myproduct --crf 28 --jpeg-quality 70
```

Lower `--crf` = better quality / bigger file. Default Remotion settings are fine for delivery; the flags above are for fast drafts.

## Attaching a cuña to a topic short

Pre-generate the cuña once, then tack it onto any topic short via `compose --cuna <slug>`. The cuña becomes an end-roll sequence — main video plays, then the stinger plays, in one mp4.

```bash
# 1. Build the cuña (one-time, or whenever demos/<slug>.yaml changes).
npm run generate:demo-promo -- --demo radialcoach-cuna
# → promos/radialcoach-cuna.json + public/voice/radialcoach-cuna.mp3

# 2. Generate the topic short as usual.
npm run generate -- --topic wake-turbulence-invisible-killer

# 3. Compose with the cuña attached.
npm run compose -- --cuna radialcoach-cuna
# → out/<topic-slug>-short.mp4 — main + cuña concatenated
```

Notes:

- `--cuna` only works with `--target short` (the default). Long and thumbnail targets reject it.
- The cuña filename is its `slug` from `demos/<slug>.yaml`, not a path. The composer reads `promos/<slug>.json`; if missing it tells you which `generate:demo-promo` to run.
- Re-running step 3 reuses everything — swap cuñas freely without regenerating the main short.
