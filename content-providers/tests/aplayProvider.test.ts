import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

import { ManifestProvider } from "../src/manifest/ManifestProvider";
import aplayManifest from "../src/manifests/providers/aplay.json";
import { ContentProviderAuthData } from "../src/interfaces";

const auth: ContentProviderAuthData = { access_token: "at", refresh_token: "rt", token_type: "Bearer", created_at: 0, expires_in: 3600, scope: "" };

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test("APlay serves Mux videos as HLS (APlay is dropping the MP4 renditions)", async () => {
  globalThis.fetch = (async (url: unknown) => {
    if (String(url).endsWith("/prod/creators/libraries/lib1/media")) {
      return new Response(JSON.stringify({ data: [
        { mediaId: "v1", title: "Mux Video", mediaType: "Video", video: { muxPlaybackId: "abc123", thumbnailUrl: "https://x/v1.jpg" } },
        { mediaId: "v2", title: "Streaming Video", mediaType: "Video", video: { muxStreamingUrl: "https://x/v2.m3u8" } },
        { mediaId: "i1", title: "Image", mediaType: "Image", image: { src: "https://x/i1.jpg" } }
      ] }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;

  const files = await new ManifestProvider(aplayManifest).browse("/modules/m1/libraries/lib1", auth);
  assert.deepEqual(files.map(f => [f.id, (f as any).url, (f as any).mediaType, (f as any).muxPlaybackId]), [
    ["v1", "https://stream.mux.com/abc123.m3u8", "video", "abc123"],
    ["v2", "https://x/v2.m3u8", "video", undefined],
    ["i1", "https://x/i1.jpg", "image", undefined]
  ]);
});
