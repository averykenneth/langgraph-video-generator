import "../src/pipeline/env.js";
import { createServer } from "node:http";
import { exec } from "node:child_process";
import { randomBytes } from "node:crypto";
import { URL } from "node:url";

const SCOPES = ["user.info.basic", "video.publish", "video.upload"];
const REDIRECT = "http://localhost:8765/callback";
const AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/";
const TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} not set in .claude/settings.local.json`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const clientKey = need("TIKTOK_CLIENT_KEY");
  const clientSecret = need("TIKTOK_CLIENT_SECRET");
  const state = randomBytes(8).toString("hex");

  const authUrl = new URL(AUTH_URL);
  authUrl.searchParams.set("client_key", clientKey);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", SCOPES.join(","));
  authUrl.searchParams.set("redirect_uri", REDIRECT);
  authUrl.searchParams.set("state", state);

  const code: string = await new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      try {
        const url = new URL(req.url ?? "/", "http://localhost:8765");
        if (url.pathname !== "/callback") {
          res.writeHead(404).end();
          return;
        }
        if (url.searchParams.get("state") !== state) {
          res.writeHead(400).end("State mismatch");
          server.close();
          reject(new Error("state mismatch"));
          return;
        }
        const c = url.searchParams.get("code");
        const err = url.searchParams.get("error");
        if (err || !c) {
          res.writeHead(400).end(`Auth failed: ${err ?? "no code"}`);
          server.close();
          reject(new Error(err ?? "no code"));
          return;
        }
        res.writeHead(200, { "Content-Type": "text/plain" }).end("Authorized. Close this tab.");
        server.close();
        resolve(c);
      } catch (e) {
        reject(e as Error);
      }
    });
    server.listen(8765, () => {
      console.log("Open this URL in your browser to authorize:\n");
      console.log(authUrl.toString() + "\n");
      console.log(
        "TikTok requires the redirect URL to be HTTPS in production. For local-only dev,\n" +
          "register http://localhost:8765/callback as a Redirect URI in your TikTok app, or\n" +
          "use ngrok and update REDIRECT in this script.\n",
      );
      const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
      exec(`${opener} "${authUrl.toString()}"`, () => {});
    });
  });

  const tokenResp = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT,
    }).toString(),
  });

  if (!tokenResp.ok) {
    console.error(`Token exchange failed: ${tokenResp.status} ${await tokenResp.text()}`);
    process.exit(1);
  }
  const tokens = (await tokenResp.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    refresh_expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (tokens.error) {
    console.error(`TikTok error: ${tokens.error}: ${tokens.error_description}`);
    process.exit(1);
  }

  console.log("\nPaste these into .claude/settings.local.json under env:\n");
  console.log(`  "TIKTOK_ACCESS_TOKEN": "${tokens.access_token}",`);
  console.log(`  "TIKTOK_REFRESH_TOKEN": "${tokens.refresh_token}"`);
  console.log(
    `\nAccess token expires in ${tokens.expires_in}s; refresh token in ${tokens.refresh_expires_in}s.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
