import { afterEach, describe, expect, it, vi } from "vitest";
import { CommandRegistry } from "@qqbot-kit/core";
import { noopLogger } from "@qqbot-kit/core";
import plugin from "../src/index.js";
import { buildImageUrl, fetchBingImage, parseBingResponse } from "../src/bing.js";

const fixture = {
  images: [
    {
      startdate: "20261205",
      enddate: "20261206",
      url: "/th?id=OHR.TestWallpaper_1920x1080.jpg&pid=hp",
      urlbase: "/th?id=OHR.TestWallpaper",
      title: "测试壁纸",
      copyright: "© Test / Bing",
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bing image", () => {
  it("parses Bing API response", () => {
    const meta = parseBingResponse(fixture);
    expect(meta.date).toBe("20261206");
    expect(meta.title).toBe("测试壁纸");
    expect(meta.copyright).toContain("Bing");
    expect(buildImageUrl(meta)).toBe("https://www.bing.com/th?id=OHR.TestWallpaper_1920x1080.jpg&pid=hp");
    expect(buildImageUrl(meta, "UHD")).toBe("https://www.bing.com/th?id=OHR.TestWallpaper_UHD.jpg");
  });

  it("rejects untrusted image hosts", () => {
    const meta = parseBingResponse(fixture);
    expect(() => buildImageUrl({ ...meta, url: "https://evil.example/x.jpg" })).toThrow(/不受信任/);
  });

  it("fetches and returns image bytes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(Buffer.from([1, 2, 3]), {
          status: 200,
          headers: { "content-type": "image/jpeg", "content-length": "3" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const image = await fetchBingImage({ market: "zh-CN", resolution: "1920x1080" });
    expect(image.buffer).toEqual(Buffer.from([1, 2, 3]));
    expect(image.url).toContain("bing.com");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("registers /image and sends the image", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(Buffer.from([9, 8, 7]), {
          status: 200,
          headers: { "content-type": "image/jpeg", "content-length": "3" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const commands = new CommandRegistry();
    plugin.apply(
      {
        commands,
        logger: noopLogger,
        config: {},
        app: {},
        container: {},
        events: {},
        middleware: {},
        storage: {},
        effect: () => undefined,
        provide: () => undefined,
        resolve: async () => undefined,
      } as never,
      { market: "en-US", resolution: "1920x1080", caption: true },
    );

    const command = commands.get("image");
    expect(command).toBeDefined();

    const sendImage = vi.fn(async () => ({ upload: {}, message: { id: "sent" } }));
    const reply = vi.fn(async () => ({ id: "text" }));
    await command!.run({
      bot: { sendImage },
      reply,
      replyTarget: { scope: "c2c", targetId: "user-1" },
      message: { senderId: "user-1", kind: "c2c" },
      args: {},
      options: {},
      rawArgs: [],
      command: { name: "image", args: [], raw: "image" },
      state: {},
      logger: noopLogger,
    } as never);

    expect(sendImage).toHaveBeenCalledOnce();
    const call = sendImage.mock.calls[0] as unknown[];
    expect(call[0]).toEqual({ scope: "c2c", targetId: "user-1" });
    expect(call[1]).toEqual({ buffer: Buffer.from([9, 8, 7]) });
    expect(call[2]).toEqual({ content: "测试壁纸\n© Test / Bing" });
  });
});
