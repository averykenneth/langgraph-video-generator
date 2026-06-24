import { fetchImages, fetchVideos } from "../../fetch-pexels.js";
import type { AssetSource, FetchResult, Orientation } from "./types.js";

export const pexelsSource: AssetSource = {
  name: "pexels",
  isConfigured: () => Boolean(process.env.PEXELS_API_KEY),

  async fetchVideos(query: string, opts: { count: number; orientation: Orientation }): Promise<FetchResult> {
    return fetchVideos({ query, count: opts.count, orientation: opts.orientation });
  },

  async fetchImages(query: string, opts: { count: number; orientation: Orientation }): Promise<FetchResult> {
    return fetchImages({ query, count: opts.count, orientation: opts.orientation });
  },
};
