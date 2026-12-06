const BING_API = "https://www.bing.com/HPImageArchive.aspx";
const BING_HOSTS = new Set(["www.bing.com", "bing.com"]);
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;

export type BingResolution = "1920x1080" | "UHD";

export interface BingImageMeta {
  date: string;
  title: string;
  copyright: string;
  url: string;
  urlbase?: string;
}

export interface BingImage extends BingImageMeta {
  buffer: Buffer;
}

export interface FetchBingImageOptions {
  market?: string;
  resolution?: BingResolution;
  timeoutMs?: number;
}

interface BingApiImage {
  startdate?: string;
  enddate?: string;
  url?: string;
  urlbase?: string;
  title?: string;
  copyright?: string;
}

interface BingApiResponse {
  images?: BingApiImage[];
}

export function buildApiUrl(market = "zh-CN"): string {
  const url = new URL(BING_API);
  url.searchParams.set("format", "js");
  url.searchParams.set("idx", "0");
  url.searchParams.set("n", "1");
  url.searchParams.set("mkt", market);
  return url.toString();
}

export function parseBingResponse(data: unknown): BingImageMeta {
  const images = (data as BingApiResponse | undefined)?.images;
  const image = Array.isArray(images) ? images[0] : undefined;
  if (!image) throw new Error("Bing API 未返回图片");
  if (!image.url && !image.urlbase) throw new Error("Bing API 未返回图片地址");
  return {
    date: String(image.enddate ?? image.startdate ?? ""),
    title: String(image.title ?? ""),
    copyright: String(image.copyright ?? ""),
    url: String(image.url ?? ""),
    urlbase: image.urlbase ? String(image.urlbase) : undefined,
  };
}

export function buildImageUrl(meta: BingImageMeta, resolution: BingResolution = "1920x1080"): string {
  const raw =
    resolution === "UHD" && meta.urlbase
      ? `${meta.urlbase}_UHD.jpg`
      : meta.url || (meta.urlbase ? `${meta.urlbase}_1920x1080.jpg` : "");
  if (!raw) throw new Error("没有可用的 Bing 图片地址");

  const url = new URL(raw, "https://www.bing.com");
  if (!BING_HOSTS.has(url.hostname)) {
    throw new Error(`Bing 图片域名不受信任：${url.hostname}`);
  }
  return url.toString();
}

export async function fetchBingImage(options: FetchBingImageOptions = {}): Promise<BingImage> {
  const market = options.market ?? "zh-CN";
  const resolution = options.resolution ?? "1920x1080";
  const timeoutMs = options.timeoutMs ?? 15_000;
  const headers = {
    "User-Agent": "Mozilla/5.0 (qqbot-kit bing-image)",
    Accept: "application/json,image/*",
  };

  const apiResponse = await fetch(buildApiUrl(market), {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!apiResponse.ok) throw new Error(`Bing API HTTP ${apiResponse.status}`);

  const meta = parseBingResponse(await apiResponse.json());
  const imageUrl = buildImageUrl(meta, resolution);

  const imageResponse = await fetch(imageUrl, {
    headers: { "User-Agent": headers["User-Agent"] },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!imageResponse.ok) throw new Error(`Bing 图片 HTTP ${imageResponse.status}`);

  const contentType = imageResponse.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    throw new Error(`Bing 返回的不是图片：${contentType || "unknown"}`);
  }

  const contentLength = Number(imageResponse.headers.get("content-length") ?? 0);
  if (contentLength > MAX_IMAGE_BYTES) throw new Error("Bing 图片超过 30 MB 限制");

  const buffer = Buffer.from(await imageResponse.arrayBuffer());
  if (buffer.length === 0) throw new Error("Bing 图片为空");
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error("Bing 图片超过 30 MB 限制");

  return { ...meta, url: imageUrl, buffer };
}
