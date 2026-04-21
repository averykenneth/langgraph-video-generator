# Aviation Short-Form Video Roadmap

Engagement-ranked topic ideas mapped to concrete library coverage. Each topic lists the specific `videos.json` / `source_images.json` entries that would serve it, plus any remaining fetch/manual-drop work.

**Library today: 15 videos, 44 images.** Asset batch 2 (April 2026) added deep coverage across **attitude indicator, ILS, flaps, wake turbulence, spatial disorientation, PAPI/runway lights, holding patterns, METAR, density altitude, cloud types**. The library is now broad enough that most Tier 1-2 topics can ship without any new downloads.

**Still missing** (see gap section at bottom): airspeed indicator close-up, IMC-clouds cockpit video, night runway video, heavy-jet landing video, labeled airport diagram with runway numbers.

**Heads-up — 2 files skipped by the cataloguer**: `Convair20Weather20Radar.avif` and `ILS CDI.avif` — AVIF isn't supported. Convert to PNG/WebP (e.g. `convert input.avif output.webp`) and re-run `/update-source-images-library`, or the script generator will never see them.

---

## What drives engagement in aviation short-form

From what consistently performs on pilot-creator channels (Swayne Martin, 74Gear, Mentour Pilot, Pilot Yellow, Kelsey @ 74Gear):

1. **"You didn't know this" secrets** — hidden reasons behind visible procedures. Example: your `cabin-lights-dimmed` script.
2. **Counterintuitive physics** — "your body lies to you" / "ice in summer" / "pushing when you want to pull".
3. **Trivia that spreads** — one-fact posts that feel smart to reshare. Example: 7500/7600/7700 squawks, runway numbers, V-speeds.
4. **Checkride gotchas** — student pilots are a massive, high-intent audience (this is your `vor-basics` angle).
5. **Decision drama** — "impossible turn", go-around, fuel on fumes — story over spec.
6. **Procedural depth** — exactly what happens in the first 10 seconds after an engine failure.

Every topic below is built around one of these hooks — not just "explain VOR" but "the VOR trick that trips every student on checkride day".

---

## READY NOW — fully unblocked by the current library

Drop these into `topics.yaml` and run `npm run generate -- --topic <slug>` today. Library fit is listed as specific entry ids the script generator will have to choose from.

### 1. `squawk-codes-7500-7600-7700` — The transponder codes that scramble fighters
- **Hook**: "Dial these three digits and a pair of F-16s is already spinning up. Pilots never say them out loud for a reason."
- **Audience**: anyone (viral-friendly trivia); 45-50s
- **Key points**: 7500 = hijack, 7600 = radio failure, 7700 = general emergency, why NORAD tracks them, the fat-finger story
- **Library fit**:
  - Instrument: `king-comm-transponder-stack` (hero close-up)
  - B-roll: cockpit day/night + any airliner exterior
  - Thumbnail: `king-comm-transponder-stack`

### 2. `holding-pattern-basics` — The airborne traffic jam
- **Hook**: "You've been circling over Cleveland for 20 minutes. Here's exactly what the pilots are flying — and why it's a shape, not a scribble."
- **Audience**: aviation curious + IFR students; 60-70s
- **Key points**: standard = right turns / 1-min legs at/below 14k, racetrack shape, teardrop / parallel / direct entries, "expect further clearance" time, fuel reserve math
- **Library fit**:
  - Diagram: `holding-pattern-entries-diagram`
  - B-roll: cockpit day (15547594) + aerial skies (13098534, 4124451, 4982866)
  - Thumbnail: `holding-pattern-entries-diagram`

### 3. `spatial-disorientation-the-leans` — Why your body lies to you in cloud
- **Hook**: "In IMC, your inner ear will tell you you're straight and level — while the instruments scream you're in a 30° bank. This is how pilots die."
- **Audience**: student pilots, IFR trainees, aviation curious; 60s
- **Key points**: somatogyral illusion (the "leans"), graveyard spiral lead-in, trust-the-instruments rule, 178-seconds-to-live, recovery (level AI, level wings, hold altitude)
- **Library fit**:
  - Teaching stills: `inner-ear-anatomy-vestibular-system`, `inner-ear-anatomy-diagram`, `somatogravic-illusion-acceleration-deceleration`
  - Instrument: `attitude-indicator-flight-attitudes`, `attitude-indicator-bank-angles`, `attitude-indicator-internal-diagram`
  - B-roll: cockpit night (15547524) for IMC mood, aerial skies
  - Thumbnail: `somatogravic-illusion-acceleration-deceleration` or `inner-ear-anatomy-vestibular-system`

### 4. `graveyard-spiral` — How a good airplane kills you in 60 seconds
- **Hook**: "You can't feel a coordinated turn. That's the problem."
- **Audience**: non-IFR VFR pilots; 60s
- **Key points**: coordinated turn → no seat-of-pants cue, bank steepens, nose drops, airspeed increases, pilot pulls back, tightens turn. Exit: reduce power / level wings / ease out.
- **Library fit**: same stills as #3 plus `cessna-autopilot-vor-tracking` for tracking context; cockpit + skies b-roll
- **Thumbnail**: `attitude-indicator-bank-angles`

### 5. `flap-stages-explained` — Why pilots extend flaps in steps
- **Hook**: "Full flaps on a Cessna 172 at 130 knots rips them clean off. Here's the rule: extend in stages, retract in stages."
- **Audience**: student pilots; 50-55s
- **Key points**: flaps = more lift + more drag, Vfe, 10° = pre-landing + short-field TO, 20° = normal approach, 30-40° = short/steep, retract in stages on go-around
- **Library fit**:
  - Lever/cockpit: `flaps-control-lever-indicator` (hero)
  - Wing: `light-aircraft-flaps-extended`, `aircraft-flaps-extended`
  - Diagram: `aircraft-flap-positions`
  - B-roll: runway landing clips (12252178, 17118522)
- **Thumbnail**: `flaps-control-lever-indicator`

### 6. `runway-lights-decoded` — The rainbow on the runway isn't decorative
- **Hook**: "Green. Blue. Red. White. Yellow. Every color on that runway tells you exactly one thing — and pilots read it in under a second."
- **Audience**: passengers / aviation curious; 50-55s
- **Key points**: blue = taxiway edge, green = taxiway centerline, white = runway edge, yellow→red = end of usable surface, REIL, PAPI, threshold green / end red
- **Library fit**:
  - Diagrams: `runway-lighting-system`, `runway-taxiway-lighting-chart`
  - PAPI: `papi-system-glide-slope-guidance`, `papi-light-indications-glidepath`
  - Photo: `runway-lights-approach-papi-dusk`
  - B-roll: runway clips
- **Thumbnail**: `runway-lights-approach-papi-dusk`

### 7. `metar-decoded` — Alphabet soup to weather in 60 seconds
- **Hook**: "`METAR KBOS 051554Z 27012G18KT 10SM FEW050 SCT250 18/12 A3006` — pilots read this in 3 seconds. You can too."
- **Audience**: student pilots, aviation curious; 70-75s
- **Key points**: station/time/wind/vis/weather/clouds/temp-dewpoint/altimeter, gusts, METAR vs SPECI, why dewpoint spread matters
- **Library fit**:
  - Teaching still: `how-to-read-metar-breakdown` (hero)
  - Weather radar: `weather-radar-display-aircraft-approach`
  - Clouds context: `cloud-types-guide`, `cloud-types-altitude-diagram`
  - B-roll: cockpit + aerial skies
- **Thumbnail**: `how-to-read-metar-breakdown`

### 8. `density-altitude-mountains` — Why mountain airports kill planes in summer
- **Hook**: "Same runway, same airplane, same gross weight — at 11 AM in July you need 60% more runway than at 6 AM. The runway didn't shrink. The air got thinner."
- **Audience**: private pilots; 60-70s
- **Key points**: DA = pressure altitude corrected for temp, effect on lift + thrust + prop, leaning at altitude, the Leadville / Truckee accident pattern
- **Library fit**:
  - Teaching: `density-altitude-takeoff-climb-performance` (hero)
  - Mountain airport: `mountain-airport-runway`, `hechi-jinchengjiang-airport-aerial`
  - Mountain flying cockpit: `cessna-cockpit-mountain-flight-view`, `13031028-pexels-13031028` (helicopter snow mountains), `b747-cockpit-mount-fuji-clouds`
- **Thumbnail**: `mountain-airport-runway`

### 9. `wake-turbulence-invisible-killer` — The 2-minute rule that keeps planes from flipping
- **Hook**: "The 777 landed three minutes ago. You're cleared to land behind it. There's an invisible tornado on the runway."
- **Audience**: private + IFR pilots; 65-70s
- **Key points**: wingtip vortices from lift, sink rate, heavy / super separation minimums, land long / rotate early tactics, en-route encounters
- **Library fit**:
  - Visualizations: `wingtip-vortices-wake-turbulence`, `wingtip-vortex-aerobatic-biplane`, `wake-turbulence-illustration`, `wake-turbulence-vortices-large-aircraft`
  - Airliner b-roll: 12219595, 13706226, 15408066
- **Thumbnail**: `wingtip-vortex-aerobatic-biplane` or `wake-turbulence-vortices-large-aircraft`

### 10. `ils-components-explained` — Localizer + glideslope, in 75 seconds
- **Hook**: "You know it's localizer + glideslope. But do you know why the glideslope reads backwards on a miss?"
  - (Already in `topics.yaml`; assets now available to support it.)
- **Audience**: IFR students; 75s
- **Library fit**:
  - Diagrams: `ils-how-it-works-diagram` (hero), `localizer-signal-hsi-display`
  - Approach plate: `ils-loc-rwy-14l-koeln-bonn`
  - PAPI: `papi-system-glide-slope-guidance`
  - B-roll: runway + cockpit
- **Thumbnail**: `ils-loc-rwy-14l-koeln-bonn`

### 11. `cloud-types-pilots-care-about` — *NEW — unlocked by new assets*
- **Hook**: "Meteorologists see ten cloud types. Pilots care about three — because only three can kill you."
- **Audience**: student pilots, aviation curious; 55-65s
- **Key points**: cumulonimbus = turbulence + icing + hail + windshear (avoid), stratus / fog = visibility below mins (planning), cumulus = thermals + building weather (VFR decisions), brief mention of lenticular / mountain wave
- **Library fit**:
  - Teaching: `cloud-types-guide`, `cloud-types-altitude-diagram`
  - Cockpit in clouds: `b747-cockpit-mount-fuji-clouds`
  - Aerial: 13098534, 4124451, 4982866
  - Weather radar: `weather-radar-display-aircraft-approach`
- **Thumbnail**: `cloud-types-guide`

### 12. `go-around-decision` — When a pro pilot aborts the landing
- **Hook**: "If you're not committed to landing by 200 feet, you're committed to going around. No in-between."
- **Audience**: student / private pilots; 60s
- **Key points**: stabilized approach criteria, "any doubt, power up", power/pitch/flaps/positive-rate/gear sequence, safest response
- **Library fit**: runway approach clips (12252178, 17118522, 13706226) + cockpit + any aerial-skies clip for climbout
- **Thumbnail**: `cessna-172-cockpit-front` or `light-aircraft-flaps-extended`

---

## STILL NEEDS ONE ASSET

### 13. `v-speeds-decoded` — What V1, Vr, V2 actually mean
- **Missing**: airspeed indicator close-up (still image or short clip)
- **Fetch**: `npm run fetch:pexels -- --query "airspeed indicator gauge" --type both --count 5`
- Everything else (runway takeoff, cockpit) is already covered.

### 14. `runway-numbers-change-with-magnetic-drift`
- **Missing**: labeled airport diagram with runway numbers visible (FAA AIM Figure 2-3-1 or a public-domain airport diagram chart — easy manual drop from the FAA d-TPP catalogue)
- **Fetch-alternative**: `npm run fetch:pexels -- --query "airport runway numbers markings" --type image --count 5` (may or may not yield a clear labeled shot — FAA diagram is more reliable)

---

## NICE-TO-HAVE VIDEO ADDS (unlock Tier 3 polish)

These are optional — each of the ready-now topics can ship without them, but they upgrade production value where the narration is specifically about motion.

| Asset | Topic that benefits | Fetch |
|---|---|---|
| IMC cockpit POV (flying through clouds) | `spatial-disorientation-the-leans`, `graveyard-spiral`, `cloud-types-pilots-care-about` | `npm run fetch:pexels -- --query "cockpit flying through clouds IMC" --type video --count 5 --orientation portrait` |
| Night runway landing / taxi | `runway-lights-decoded` | `npm run fetch:pexels -- --query "runway lights night landing" --type video --count 5 --orientation portrait` |
| Heavy jet landing / takeoff | `wake-turbulence-invisible-killer` | `npm run fetch:pexels -- --query "boeing 777 landing wake" --type video --count 4 --orientation portrait` |
| ATC / tower interior | future ATC-phraseology topic | `npm run fetch:pexels -- --query "air traffic control tower interior" --type video --count 4` |

---

## New topic ideas the updated library now supports

Beyond the 14 above — these became feasible once the Tier-2/3 images landed:

- **`weather-radar-reading`** — "That green blob isn't rain. It's a decision you need to make in 30 seconds." Uses `weather-radar-display-aircraft-approach` + cockpit clips + cloud diagrams.
- **`papi-light-system`** — standalone topic on PAPI/VASI "two red, two white = on glidepath". Uses `papi-system-glide-slope-guidance` + `papi-light-indications-glidepath` + `runway-lights-approach-papi-dusk`.
- **`attitude-indicator-survival`** — the one instrument you'd keep if you could only have one, and how to read it in 2 seconds. Uses all 3 attitude indicator assets.
- **`reading-an-approach-plate-ils`** — walk through a real IFR plate. Uses `ils-loc-rwy-14l-koeln-bonn` + `ils-how-it-works-diagram`.
- **`g1000-glass-cockpit-tour`** — "what every screen actually shows" for students transitioning from steam gauges. Uses `garmin-g1000-mfd-engine-map` + `cessna-172-cockpit-front`.

---

## Production rhythm

- **This week (no new assets)**: ship 2-3 of topics 1-12. Suggested pair: `squawk-codes-7500-7600-7700` (fast/viral) + `spatial-disorientation-the-leans` (substantive/safety) — different energies; the library covers both without a single download.
- **Next batch**: run the `airspeed indicator` fetch + drop one FAA airport diagram, then ship `v-speeds-decoded` + `runway-numbers-change-with-magnetic-drift`.
- **When engagement data comes in**: let the best-performing first-batch topic guide whether you weight toward *trivia* (squawk codes, runway numbers) or *safety* (spatial disorientation, wake turbulence) next.

Pattern: each asset batch unlocks at least 2 topics; don't fetch ahead of the content pipeline's ability to consume.
