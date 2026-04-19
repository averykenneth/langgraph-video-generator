Here's the optimized stack, assuming zero restrictions and designed for "Claude Code builds it, you review and publish":
Orchestrator: Claude Code + TypeScript
A Node.js/TS repo where Claude Code lives. The entire pipeline is git-versioned code — you can regenerate any video months later with the same result. Prompts, templates, and components are your IP, not trapped inside a third-party app.
Renderer: Remotion
The right replacement for CapCut in your case. React + TypeScript, which Claude Code handles excellently. You build an aviation-specific component library once: <VORDiagram>, <ILSApproach>, <InstrumentPanel>, <FlightPath>, <ATCRadioWave>, <WeatherOverlay>, <CheckrideCountdown>. That's your real moat against any generic AI channel. It also replicates the CapCut effects you like (Ken Burns zooms, word-by-word TikTok-style captions, glitches, transitions) as reusable code.
Script and structure: Anthropic API
Claude Sonnet 4.6 or Opus 4.7 generates everything in a single call with structured JSON output: script, scene breakdown, b-roll prompts, synced captions, title, description, hashtags, thumbnail prompt. Costs ~$0.05 per video.
Voice: Use AWS Polly to generate the voice.
Cinematic b-roll: Veo 3.1 from goole cloud
A single API gives you Kling 3.0, Veo 3.1, Seedance 2.0, and Sora 2. Better than integrating with each provider. Use it only for ambience: clouds, runways, aircraft silhouettes, dramatic skies. Kling 3.0 at ~$0.15/sec offers the best price/quality. Never generate instruments or charts with AI — that's what your Remotion components + VOR simulator screenshots are for.
Captions: ElevenLabs timestamps piped directly into Remotion. If you narrate with a mic instead of TTS, use Whisper API for aligned transcription.
Music: Mubert API or Suno API for royalty-free AI-generated tracks matching the mood you specify ("ambient aviation motivational"). Safe alternative: a licensed Artlist or Epidemic Sound library downloaded once.
Thumbnails: A Remotion component with your branding + a background image generated via Flux on fal.ai. Automated and visually consistent.
Human review: Remotion Studio
Claude Code spins up npx remotion studio and you get live preview in the browser. You review the video, tweak a component prop if needed (e.g., change VOR frequency from 114.8 to 113.2), render final. This is the "minimal click" you asked for — you don't drag clips, you just edit input JSON.
Publishing: YouTube Data API v3 + TikTok Content Posting API
OAuth once, then Claude Code uploads, schedules, and tags. As initial fallback (TikTok API is restrictive for approval), you can use Buffer or Publer APIs, which support both platforms.
Technical assets (your actual differentiator): automated VOR simulator screenshots via Playwright + licensed Jeppesen charts + your own SVG diagrams. This is what no competitor can replicate with AI.
End-to-end flow:
topics.yaml (topic queue) →
Claude API → script.json +
ElevenLabs → voice.mp3 + timestamps +
fal.ai → broll/*.mp4 (parallel) +
Your own assets (simulator, charts) →
Remotion compose → TikTok.mp4 + YouTube.mp4 + Shorts.mp4 +
Remotion Studio (your review, 3-5 min) →
YouTube + TikTok API → published
Cost per 60s video: ~$1.65 (Claude $0.05 + ElevenLabs $0.10 + fal.ai $1.50). At 10 videos/week = ~$70/month. Impossible to beat with manual subscriptions.
How to kick it off with Claude Code (next week):
Day 1: Scaffold the repo, one basic Remotion component (<Title> + <Caption>), integrate Anthropic SDK and ElevenLabs. Render a test video without AI b-roll — just voice + your simulator screenshots. That alone is a publishable MVP.
Day 2-3: Add fal.ai for b-roll and build your first 3 aviation components (<VORDiagram>, <InstrumentPanel>, <FlightPath>).
Day 4-5: Publishing APIs + first batch of 5 real measured videos.
Leave out of the initial list: HeyGen/Synthesia (avatars), n8n/Make.com (no-code orchestrators), CapCut (unnecessary now), Descript. They can be added later if a specific case requires them, but they add complexity without contributing to your code-first architecture.
Want me to draft the CLAUDE.md and the first prompt to kick off the scaffold, or would you rather see what a Remotion component for the VOR would look like first?