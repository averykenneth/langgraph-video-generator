import "../pipeline/env.js";
import { google } from "googleapis";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { ScriptSchema, type Script } from "../pipeline/types.js";

type PrivacyStatus = "public" | "unlisted" | "private";

function loadEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set`);
  return v;
}

function buildOAuthClient() {
  const clientId = loadEnv("YOUTUBE_CLIENT_ID");
  const clientSecret = loadEnv("YOUTUBE_CLIENT_SECRET");
  const refreshToken = loadEnv("YOUTUBE_REFRESH_TOKEN");

  const oauth2 = new google.auth.OAuth2(clientId, clientSecret);
  oauth2.setCredentials({ refresh_token: refreshToken });
  return oauth2;
}

export async function uploadToYouTube(opts: {
  videoPath: string;
  thumbnailPath?: string;
  script: Script;
  privacyStatus?: PrivacyStatus;
  publishAt?: string;
}): Promise<string> {
  const auth = buildOAuthClient();
  const youtube = google.youtube({ version: "v3", auth });

  const insertResp = await youtube.videos.insert({
    part: ["snippet", "status"],
    requestBody: {
      snippet: {
        title: opts.script.youtube.title,
        description: opts.script.youtube.description,
        tags: opts.script.youtube.tags,
        categoryId: "27",
      },
      status: {
        privacyStatus: opts.publishAt ? "private" : opts.privacyStatus ?? "private",
        publishAt: opts.publishAt,
        selfDeclaredMadeForKids: false,
      },
    },
    media: { body: createReadStream(opts.videoPath) },
  });

  const videoId = insertResp.data.id;
  if (!videoId) throw new Error("YouTube upload returned no video id");

  if (opts.thumbnailPath) {
    await youtube.thumbnails.set({
      videoId,
      media: { body: createReadStream(opts.thumbnailPath) },
    });
  }

  return `https://youtube.com/watch?v=${videoId}`;
}

async function cli() {
  const { values } = parseArgs({
    options: {
      video: { type: "string", default: "out/short.mp4" },
      thumbnail: { type: "string" },
      script: { type: "string", default: "script.json" },
      privacy: { type: "string", default: "private" },
      "publish-at": { type: "string" },
    },
  });
  const script = ScriptSchema.parse(
    JSON.parse(await readFile(values.script ?? "script.json", "utf8")),
  );
  const url = await uploadToYouTube({
    videoPath: values.video ?? "out/short.mp4",
    thumbnailPath: values.thumbnail,
    script,
    privacyStatus: (values.privacy as PrivacyStatus) ?? "private",
    publishAt: values["publish-at"],
  });
  console.log(url);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  cli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
