import { createReadStream, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { ScriptSchema, type Script } from "../pipeline/types.js";

const TIKTOK_API = "https://open.tiktokapis.com/v2/post/publish/video/init/";
const CHUNK_SIZE = 10 * 1024 * 1024;

function loadEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set`);
  return v;
}

type InitResponse = {
  data: { publish_id: string; upload_url: string };
  error: { code: string; message: string };
};

export async function uploadToTikTok(opts: {
  videoPath: string;
  script: Script;
  privacy?: "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "SELF_ONLY";
}): Promise<string> {
  const accessToken = loadEnv("TIKTOK_ACCESS_TOKEN");

  const { caption, hashtags } = opts.script.tiktok;
  const title = [caption, hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")]
    .filter(Boolean)
    .join(" ")
    .slice(0, 2200);

  const videoSize = statSync(opts.videoPath).size;

  const initResp = await fetch(TIKTOK_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      post_info: {
        title,
        privacy_level: opts.privacy ?? "SELF_ONLY",
        disable_duet: false,
        disable_comment: false,
        disable_stitch: false,
        video_cover_timestamp_ms: 1000,
      },
      source_info: {
        source: "FILE_UPLOAD",
        video_size: videoSize,
        chunk_size: Math.min(CHUNK_SIZE, videoSize),
        total_chunk_count: Math.max(1, Math.ceil(videoSize / CHUNK_SIZE)),
      },
    }),
  });

  if (!initResp.ok) {
    throw new Error(`TikTok init failed: ${initResp.status} ${await initResp.text()}`);
  }
  const init = (await initResp.json()) as InitResponse;
  if (init.error?.code && init.error.code !== "ok") {
    throw new Error(`TikTok init error: ${init.error.code}: ${init.error.message}`);
  }

  const putResp = await fetch(init.data.upload_url, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(videoSize),
      "Content-Range": `bytes 0-${videoSize - 1}/${videoSize}`,
    },
    body: createReadStream(opts.videoPath) as unknown as BodyInit,
    duplex: "half",
  } as RequestInit & { duplex: "half" });

  if (!putResp.ok) {
    throw new Error(`TikTok chunk upload failed: ${putResp.status} ${await putResp.text()}`);
  }

  return init.data.publish_id;
}

async function cli() {
  const { values } = parseArgs({
    options: {
      video: { type: "string", default: "out/short.mp4" },
      script: { type: "string", default: "script.json" },
      privacy: { type: "string", default: "SELF_ONLY" },
    },
  });
  const script = ScriptSchema.parse(
    JSON.parse(await readFile(values.script ?? "script.json", "utf8")),
  );
  const publishId = await uploadToTikTok({
    videoPath: values.video ?? "out/short.mp4",
    script,
    privacy: values.privacy as "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "SELF_ONLY",
  });
  console.log(`publish_id=${publishId}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  cli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
