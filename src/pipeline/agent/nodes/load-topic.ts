import { loadTopic } from "../../generate.js";
import { loadAssetUsage } from "../../asset-usage.js";
import { VIDEO_LIBRARY } from "../../video-library.js";
import { SOURCE_IMAGE_LIBRARY } from "../../source-image-library.js";
import { emit } from "../streaming.js";
import type { PipelineStateType } from "../state.js";

export async function loadTopicNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  const topic = await loadTopic(state.topicSlug);
  const usage = loadAssetUsage();

  const event = emit({
    node: "load_topic",
    level: "info",
    message: `"${topic.title}" (${topic.duration_seconds}s ${topic.platform}, audience: ${topic.audience}) — library: ${VIDEO_LIBRARY.length} videos, ${SOURCE_IMAGE_LIBRARY.length} images`,
  });

  return { topic, usage, status: [event] };
}
