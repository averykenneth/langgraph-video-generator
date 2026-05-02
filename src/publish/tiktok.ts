import "../pipeline/env.js";
import { createReadStream, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { ScriptSchema, type Script } from "../pipeline/types.js";

const INIT_URL = "https://open.tiktokapis.com/v2/post/publish/video/init/";
const STATUS_URL = "https://open.tiktokapis.com/v2/post/publish/status/fetch/";
const MAX_SINGLE_CHUNK = 64 * 1024 * 1024;

function loadEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set`);
  return v;
}

type InitResponse = {
  data: { publish_id: string; upload_url: string };
  error: { code: string; message: string };
};

type StatusResponse = {
  data: { status: string; publicly_available_post_id?: string[]; fail_reason?: string };
  error: { code: string; message: string };
};

export async function uploadToTikTok(opts: {
  videoPath: string;
  script: Script;
  privacy?: "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "SELF_ONLY";
  pollStatus?: boolean;
}): Promise<{ publishId: string; status?: string }> {
  const accessToken = loadEnv("TIKTOK_ACCESS_TOKEN");

  const { caption, hashtags } = opts.script.tiktok;
  const title = [caption, hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")]
    .filter(Boolean)
    .join(" ")
    .slice(0, 2200);

  const videoSize = statSync(opts.videoPath).size;
  if (videoSize > MAX_SINGLE_CHUNK) {
    throw new Error(
      `TikTok single-chunk upload caps at 64MB; ${opts.videoPath} is ${videoSize} bytes. ` +
        `Split into chunks or compress before publishing.`,
    );
  }

  const initResp = await fetch(INIT_URL, {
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
        chunk_size: videoSize,
        total_chunk_count: 1,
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
    throw new Error(`TikTok upload PUT failed: ${putResp.status} ${await putResp.text()}`);
  }

  if (!opts.pollStatus) return { publishId: init.data.publish_id };

  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const statusResp = await fetch(STATUS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({ publish_id: init.data.publish_id }),
    });
    if (!statusResp.ok) continue;
    const s = (await statusResp.json()) as StatusResponse;
    const status = s.data?.status;
    if (status === "PUBLISH_COMPLETE" || status === "SEND_TO_USER_INBOX") {
      return { publishId: init.data.publish_id, status };
    }
    if (status === "FAILED") {
      throw new Error(`TikTok publish failed: ${s.data.fail_reason ?? "unknown"}`);
    }
  }
  return { publishId: init.data.publish_id, status: "TIMEOUT" };
}

async function cli() {
  const { values } = parseArgs({
    options: {
      video: { type: "string", default: "out/short.mp4" },
      script: { type: "string", default: "script.json" },
      privacy: { type: "string", default: "SELF_ONLY" },
      "poll-status": { type: "boolean", default: false },
    },
  });
  const script = ScriptSchema.parse(
    JSON.parse(await readFile(values.script ?? "script.json", "utf8")),
  );
  const result = await uploadToTikTok({
    videoPath: values.video ?? "out/short.mp4",
    script,
    privacy: values.privacy as "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "SELF_ONLY",
    pollStatus: values["poll-status"],
  });
  console.log(`publish_id=${result.publishId}${result.status ? ` status=${result.status}` : ""}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  cli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
