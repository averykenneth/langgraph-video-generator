import { catalogNewAssets } from "../../fetch-pexels.js";
import { reloadVideoLibrary } from "../../video-library.js";
import { reloadSourceImageLibrary } from "../../source-image-library.js";
import { getEnabledSources } from "../sources/registry.js";
import { emit } from "../streaming.js";
import type { StatusEvent } from "../state.js";
import type { PipelineStateType } from "../state.js";

const PER_QUERY = 3;

// For each missing query, fan over enabled sources until one returns at
// least one new asset. We fetch BOTH videos and images per query (small N)
// because the coverage analyst sometimes can't tell which the script will
// prefer. After all queries run, the cataloguers index the new files and we
// reload the in-process library views so the next analyze_coverage iteration
// sees them.
export async function fetchAssetsNode(
  state: PipelineStateType,
): Promise<Partial<PipelineStateType>> {
  if (!state.gap) {
    throw new Error("fetch_assets: gap analysis must run first");
  }
  const sources = getEnabledSources();
  if (sources.length === 0) {
    const warn = emit({
      node: "fetch_assets",
      level: "warn",
      message: "No asset sources configured (set PEXELS_API_KEY). Proceeding with current library.",
    });
    return {
      fetchAttempts: state.fetchAttempts + 1,
      status: [warn],
    };
  }

  const events: StatusEvent[] = [];
  let totalVideos = 0;
  let totalImages = 0;

  for (const query of state.gap.missing_queries) {
    let videoHit = 0;
    let imageHit = 0;
    let usedSource = "";

    for (const source of sources) {
      try {
        const v = await source.fetchVideos(query, { count: PER_QUERY, orientation: "portrait" });
        const i = await source.fetchImages(query, { count: PER_QUERY, orientation: "landscape" });
        videoHit = v.downloaded;
        imageHit = i.downloaded;
        if (v.downloaded + i.downloaded > 0) {
          usedSource = source.name;
          break;
        }
      } catch (err) {
        events.push(
          emit({
            node: "fetch_assets",
            level: "warn",
            message: `${source.name} "${query}" failed: ${(err as Error).message}`,
          }),
        );
      }
    }

    totalVideos += videoHit;
    totalImages += imageHit;
    events.push(
      emit({
        node: "fetch_assets",
        level: "info",
        message: `${usedSource || "(no source)"} → "${query}": ${videoHit} videos, ${imageHit} images`,
      }),
    );
  }

  if (totalVideos > 0 || totalImages > 0) {
    await catalogNewAssets({ videos: totalVideos > 0, images: totalImages > 0 });
    if (totalVideos > 0) reloadVideoLibrary();
    if (totalImages > 0) reloadSourceImageLibrary();
    events.push(
      emit({
        node: "fetch_assets",
        level: "info",
        message: `Catalogued ${totalVideos} videos + ${totalImages} images. Reloaded library.`,
      }),
    );
  }

  return {
    fetchAttempts: state.fetchAttempts + 1,
    status: events,
  };
}
