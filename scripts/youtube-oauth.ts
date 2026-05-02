import "../src/pipeline/env.js";
import { google } from "googleapis";
import { createServer } from "node:http";
import { exec } from "node:child_process";
import { URL } from "node:url";

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube",
];
const REDIRECT = "http://localhost:8765/callback";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} not set in .claude/settings.local.json`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const clientId = need("YOUTUBE_CLIENT_ID");
  const clientSecret = need("YOUTUBE_CLIENT_SECRET");

  const oauth2 = new google.auth.OAuth2(clientId, clientSecret, REDIRECT);
  const authUrl = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
  });

  const code: string = await new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      try {
        const url = new URL(req.url ?? "/", "http://localhost:8765");
        if (url.pathname !== "/callback") {
          res.writeHead(404).end();
          return;
        }
        const c = url.searchParams.get("code");
        const err = url.searchParams.get("error");
        if (err || !c) {
          res.writeHead(400, { "Content-Type": "text/plain" }).end(`Auth failed: ${err ?? "no code"}`);
          server.close();
          reject(new Error(err ?? "no code"));
          return;
        }
        res
          .writeHead(200, { "Content-Type": "text/plain" })
          .end("Authorized. You can close this tab.");
        server.close();
        resolve(c);
      } catch (e) {
        reject(e as Error);
      }
    });
    server.listen(8765, () => {
      console.log("Open this URL in your browser to authorize:\n");
      console.log(authUrl + "\n");
      const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
      exec(`${opener} "${authUrl}"`, () => {});
    });
  });

  const { tokens } = await oauth2.getToken(code);
  if (!tokens.refresh_token) {
    console.error(
      "No refresh_token returned. Revoke prior consent at https://myaccount.google.com/permissions and rerun.",
    );
    process.exit(1);
  }
  console.log("\nPaste this into .claude/settings.local.json under env:\n");
  console.log(`  "YOUTUBE_REFRESH_TOKEN": "${tokens.refresh_token}"`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
