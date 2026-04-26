# RadialCoach promo — demo analysis

Planning notes for a promo cut of `public/app-demo/vor-simulation-demo1.mp4`.
Asset is licensed locally; product URL is https://radialcoach.com.

## Source clip

| | |
|---|---|
| File | `public/app-demo/vor-simulation-demo1.mp4` |
| Duration | 327.2 s (5:27) |
| Resolution | 2750 × 1660, 15 fps, h264 yuv444p |
| Aspect | ~16:9.6 landscape — needs crop or letterbox for 9:16 |
| Cursor track | `public/app-demo/vor-simulation-demo1.mouse.jsonl` (5,393 events, X11 root coords, same px space as video) |

The cursor JSONL is the lever for compressing this into a Short: a 9:16 viewport that follows the cursor turns the desktop screencast into vertical native without losing the action. Format spec in `docs/mouse-recorder.md`.

## Three-act flow (creator's narrated structure)

The recording follows a deliberate teaching arc the cut should preserve:

1. **Ask the coach** — "How do I intercept R-240 inbound?" The AI Coach answers in plain English (set OBS 240, fly heading 210–220 to establish intercept, watch CDI center).
2. **Set up VOR1 and VOR2** — confirm radials on the flight plan (LAX 113.60 R-240, V02 115.00 R-000), enable Auto OBS, hit Start Flying.
3. **Follow the flight plan** — fly the LAX inbound leg, hit OK, then continue on V02 R-000 to the second VOR.

## Beat sheet (clock = source video time)

Key frames saved at `public/app-demo/frames/`. Times below are pre-flight clock (mm:ss). Once Start Flying is clicked at ~0:54 the in-app LIVE clock starts — both clocks shown in mixed columns.

| Source t | App state | Beat | Frame |
|---|---|---|---|
| 0:25 | Pre-flight | User types "How do I intercept R-240 inbound?" into Pilot Coach | `01_ask-coach.jpg` |
| 0:30–0:45 | Pre-flight | Coach reply renders (OBS 240, intercept heading 210–220, watch CDI) — reading window | (covered by 01) |
| 0:50 | Pre-flight | VOR1/VOR2 setup: Auto OBS toggled on, flight plan confirmed (LAX R-240 / V02 R-000), cursor on Start Flying | `02_setup-vors.jpg` |
| 0:55 / LIVE 00:01 | Flying | Aircraft LIVE, HDG 025°, immediate "OK" badge on LAX | `03_start-flying.jpg` |
| 1:30 / LIVE 00:36 | Flying | Intercept established on LAX R-240, CDI centered, ~12 NM inbound | `04_intercept-lax-r240.jpg` |
| 3:30 / LIVE 02:30 | Flying | Leg 1 complete — green "Done" on LAX in flight plan, V02 leg now active | `05_leg1-done.jpg` |
| 4:00 / LIVE 03:00 | Flying | On V02 R-000, second OK badge on V02 rose, ~14 NM | `06_v02-leg.jpg` |
| 5:00 / LIVE 04:00 | Flying | Final approach to V02, ~5 NM, full trail visible end-to-end on map | `07_final-approach.jpg` |

## Differentiator visible on screen

The **AI Pilot Coach** chat panel is the thing competitors don't have. Any cut must show the question + answer exchange — that's the conversion moment. The two **green OK badges** are the visual payoff of the flight phase; land on at least one, ideally both.

## Available assets for the promo

- Songs (`public/songs/`): synthwave-blade-runner, inspiring-violins, snowfall ambient, dvrst-close-eyes, horror-mix.
- SFX (`public/sfx/`): whoosh, riser, click, glitch, tick-tock, keyboard typing.
- B-roll cockpit footage in `public/videos/` (not yet cataloged in videos.json — re-run `/update-video-library` before composing).
- Voice: Polly or ElevenLabs (Todd default per project memory).

## Style directions considered

1. **"$300/hr → free."** — meme/comparison split. 20–25s vertical. Synthwave + glitch.
2. **"Watch the coach actually teach."** — no VO, kinetic text overlays + cursor-zoom. 30–40s vertical. **Recommended starting point.**
3. **"Founder voice."** — ElevenLabs narration of the $300/hr origin over inspiring-violins. 45–60s landscape for site embed.
4. **"Speedrun an intercept."** — 4× speed mouse-zoomed full LAX→V02 run. 15–20s vertical.

## Cut sheet for direction #2 — "Watch the coach actually teach"

Target: 35s vertical (9:16, 1080×1920). No voiceover. Kinetic text overlays sync'd to action. Synthwave bed under, click/whoosh on transitions. Cursor-zoom drives the framing through `mouse.jsonl`.

| Promo t | Source t | Length | Action | Overlay text | SFX |
|---|---|---|---|---|---|
| 0–2s | 0:25 | 2s | Cold open: cursor focused on coach input box | "VOR INTERCEPTS — STILL CONFUSING?" | typing |
| 2–5s | 0:25→0:35 | 3s @ 1.2× | User typed question + coach answer materializes | "ASK ANYTHING." | click, soft riser |
| 5–9s | 0:35→0:45 | 4s @ 1.2× | Camera pans the coach answer, key phrases highlighted | "PLAIN ENGLISH. REAL TECHNIQUE." | — |
| 9–11s | 0:50 | 2s | Cursor jumps to Auto OBS, then Start Flying | "ONE CLICK." | click ×2 |
| 11–13s | 0:55 | 2s | LIVE flag pops, HDG 025°, OK appears on LAX | "WATCH IT HAPPEN." | whoosh |
| 13–22s | 0:55→1:30 @ 4× | 9s | Cursor-zoomed intercept of LAX R-240, CDI centering | "INTERCEPT R-240" / "CDI CENTERED" | tick-tock low under |
| 22–26s | 3:30 | 4s | Leg 1 "Done" green checkmark, V02 now active | "LEG 1 ✓" | riser |
| 26–31s | 4:00→5:00 @ 3× | 5s | V02 R-000 final, second OK badge | "LEG 2 ✓" | second riser |
| 31–35s | — | 4s | Wide map showing full flight trail, then logo card | "RADIALCOACH.COM — FREE. NO SIGNUP." | whoosh out |

### Cursor-zoom targets

For each promo segment, the 9:16 viewport centers on the smoothed cursor (low-pass ~150 ms per `docs/mouse-recorder.md`). Zoom level by segment:

- 0–9s: tight on chat panel (zoom ~1.8×, focal = right column).
- 9–11s: tight on instrument controls (zoom ~2.0×, focal = Auto OBS / Start button).
- 11–22s: medium on LAX rose + CDI (zoom ~1.4×, focal = LAX VOR center).
- 22–31s: medium on V02 rose (zoom ~1.4×, focal = V02 VOR center).
- 31–35s: full-frame, zoom 1.0× (letterbox is OK here for the wide reveal).

## Constraints / gotchas

- 15 fps source — fine for screencast but any slow-mo will look choppy; speed up instead.
- Landscape source → vertical target: prefer cursor-following crop over letterbox; letterbox wastes 60% of the frame.
- The "OK" green badges on the VOR rose are the visual payoff — every cut should land on at least one.
- Demo cursor is small at 1280px-down resolutions; consider a soft cursor halo in the Remotion composition.
- Coach answer text is dense — when zooming on it, hold ≥3s so viewers can skim, or pre-highlight 1–2 key phrases.
