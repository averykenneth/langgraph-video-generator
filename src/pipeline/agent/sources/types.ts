export type Orientation = "portrait" | "landscape";

export type FetchResult = { downloaded: number; ids: number[] };

export interface AssetSource {
  name: string;
  isConfigured(): boolean;
  fetchVideos(
    query: string,
    opts: { count: number; orientation: Orientation },
  ): Promise<FetchResult>;
  fetchImages(
    query: string,
    opts: { count: number; orientation: Orientation },
  ): Promise<FetchResult>;
}
