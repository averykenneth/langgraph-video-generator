# Publishing setup

How to wire up YouTube + TikTok uploads. All secrets land in `.claude/settings.local.json` under `env` (gitignored). Copy from `.claude/settings.local.json.example` if you haven't yet.

## YouTube

The pipeline uses YouTube Data API v3 with an OAuth2 refresh token (no API key for uploads).

### One-time setup

1. **Create a Google Cloud project** at https://console.cloud.google.com — or reuse an existing one.
2. **Enable the YouTube Data API v3**: APIs & Services → Library → "YouTube Data API v3" → Enable.
3. **Configure the OAuth consent screen**: APIs & Services → OAuth consent screen.
   - User Type: External.
   - Add your Google account as a Test User (mandatory while the app is in Testing).
   - Add scopes: `youtube.upload` and `youtube`.
4. **Create an OAuth client**: APIs & Services → Credentials → Create Credentials → OAuth client ID.
   - Application type: **Desktop app** (works with the localhost redirect helper).
   - Or **Web application** with Authorized redirect URI `http://localhost:8765/callback`.
   - Save the Client ID and Client Secret.
5. **Paste into `.claude/settings.local.json`**:
   ```json
   "YOUTUBE_CLIENT_ID": "...apps.googleusercontent.com",
   "YOUTUBE_CLIENT_SECRET": "..."
   ```
6. **Get the refresh token**:
   ```bash
   npm run auth:youtube
   ```
   Opens a browser, you sign in to the YouTube channel that will own the uploads, and the helper prints the refresh token. Paste into the same file:
   ```json
   "YOUTUBE_REFRESH_TOKEN": "..."
   ```

The refresh token does not expire while the OAuth client stays in Testing only if you re-run `auth:youtube` every 7 days. **Publish the OAuth app** (consent screen → Publish App) so refresh tokens are long-lived. Verification is only required if you request sensitive scopes from external users; for your own channel, publishing without verification is fine.

### Upload

```bash
npm run publish:youtube -- --video out/<file>.mp4
npm run publish:youtube -- --video out/<file>.mp4 --thumbnail out/<file>-thumb.png
npm run publish:youtube -- --video out/<file>.mp4 --privacy unlisted
npm run publish:youtube -- --video out/<file>.mp4 --publish-at 2026-05-01T15:00:00Z
```

Title, description, and tags come from `script.json`'s `youtube` block. Default `categoryId` is 27 (Education). Default privacy is `private` so you can sanity-check before going public.

### Quotas and limits

YouTube Data API gives 10,000 units/day per project; one upload costs ~1,600 units, so ~6 uploads/day. Request more in the Cloud Console if needed.

## TikTok

Uses the TikTok Content Posting API (Direct Post). Single-chunk PUT, capped at 64MB by this codebase — Shorts-length aviation videos easily fit.

### One-time setup

1. **Register at TikTok for Developers**: https://developers.tiktok.com — sign in with the TikTok account that will own the uploads.
2. **Create an app** in the developer portal.
3. **Add the Content Posting API product** to the app and request the `video.publish` and `video.upload` scopes (plus `user.info.basic`).
4. **Add a redirect URI** under "Login Kit / OAuth": `http://localhost:8765/callback` for local dev. TikTok normally requires HTTPS; localhost is allowed for testing — if your app rejects it, run `ngrok http 8765` and register the HTTPS URL instead, then update `REDIRECT` in `scripts/tiktok-oauth.ts`.
5. **Paste app credentials** into `.claude/settings.local.json`:
   ```json
   "TIKTOK_CLIENT_KEY": "...",
   "TIKTOK_CLIENT_SECRET": "..."
   ```
6. **Get the access + refresh tokens**:
   ```bash
   npm run auth:tiktok
   ```
   Sign in, approve the scopes, and paste the printed values into `.claude/settings.local.json`:
   ```json
   "TIKTOK_ACCESS_TOKEN": "...",
   "TIKTOK_REFRESH_TOKEN": "..."
   ```

### Privacy / approval

Until your app is audited by TikTok (Developer Portal → Audit & Submit), only `SELF_ONLY` privacy works on Direct Post. The video uploads to your account but is private. Apply for audit when you're ready to post publicly; turnaround is usually a few business days.

### Upload

```bash
npm run publish:tiktok -- --video out/<file>.mp4
npm run publish:tiktok -- --video out/<file>.mp4 --poll-status
npm run publish:tiktok -- --video out/<file>.mp4 --privacy PUBLIC_TO_EVERYONE   # only after audit
```

Caption + hashtags come from `script.json`'s `tiktok` block. The cover frame is auto-grabbed at 1.0s; if you want a custom cover, pre-compose it as the opening frame of the video.

### Token refresh

`TIKTOK_ACCESS_TOKEN` expires in 24 hours; the refresh token in 365 days. When uploads start failing with `access_token_invalid`, run `npm run auth:tiktok` again. (A small refresh-on-demand helper would be the next obvious upgrade, but isn't built yet.)

## Troubleshooting

- **YouTube `invalid_grant`**: refresh token was revoked or the OAuth app left Testing without your account being a Test User. Rerun `npm run auth:youtube`.
- **YouTube `quotaExceeded`**: 10,000 units/day cap hit. Wait until midnight Pacific or request more quota.
- **TikTok `access_token_invalid`**: 24h expiry. Rerun `npm run auth:tiktok`.
- **TikTok `spam_risk_too_many_posts`**: rate limit; back off.
- **TikTok `unaudited_client_can_only_post_to_private_accounts`**: app not yet audited — use `--privacy SELF_ONLY` (default).
- **File too large for TikTok**: this codebase does single-chunk uploads (64MB cap). Compress or extend `tiktok.ts` to true chunked uploads.
