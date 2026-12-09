import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

import { ManifestProvider } from "../src/manifest/ManifestProvider";
import { validateManifest } from "../src/manifest/validate";
import { loadBundledManifests } from "../src/manifest/bundled";
import briteManifest from "../src/manifests/providers/brite.json";
import { ContentProviderAuthData } from "../src/interfaces";

// Brite is an unlisted copy of the Awana manifest with Brite's name and logos.
const BriteProvider = class extends ManifestProvider {
  constructor() { super(briteManifest); }
} as unknown as new () => any;

const auth: ContentProviderAuthData = { access_token: "at", refresh_token: "rt", token_type: "Bearer", created_at: 0, expires_in: 60, scope: "" };
const DEV = "https://awanabritedev.wpengine.com/wp-json/content/v1";

const library = {
  courses: [
    {
      id: 7,
      name: "Elementary",
      image: "https://x/elem.png",
      units: [
        { id: 46, name: "Patriarchs", image: "https://x/patriarchs.jpg", has_files: true, lessons: [{ id: 389, name: "Abraham and Lot", chapters: [] }] },
        { id: 47, name: "Exodus", has_files: false, lessons: [{ id: 400, name: "Moses", chapters: [] }] }
      ]
    }
  ]
};

const lesson = {
  id: 389,
  name: "Abraham and Lot",
  files: [
    { id: 1, name: "Intro Video", group: "Audio & Video", type: "video", mime: "video/mp4", size: 36749649, url: "https://x/intro.mp4" },
    { id: 2, name: "Song", group: "Audio & Video", type: "audio", mime: "audio/mpeg", size: 2969776, url: "https://x/song.mp3" },
    { id: 3, name: "Image 1", group: "Images", type: "image", mime: "image/png", size: 322392, url: "https://x/img1.png" },
    { id: 4, name: "Powerpoint", group: "Chapters", type: "document", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", size: 0, url: "https://x/l.pptx" },
    { id: 5, name: "Full Lesson Download", group: "Lesson", type: "document", mime: "application/zip", size: 0, url: "https://x/full.zip" }
  ]
};

const unit = { id: 46, name: "Patriarchs", files: [{ id: 9, name: "Find It Video", group: "Unit", type: "video", mime: "video/mp4", size: 40792691, url: "https://x/findit.mp4" }] };

type Call = { url: string; init?: RequestInit };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function mockApi(routes: Record<string, { status?: number; body: unknown }>): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const route = routes[url];
    if (!route) return new Response(JSON.stringify({ code: "api/not_found" }), { status: 404 });
    return new Response(JSON.stringify(route.body), { status: route.status ?? 200 });
  }) as typeof fetch;
  return calls;
}

const devRoutes = { [`${DEV}/library`]: { body: library }, [`${DEV}/lessons/389`]: { body: lesson }, [`${DEV}/units/46`]: { body: unit } };

test("brite.json is a valid manifest", () => {
  const m = validateManifest(briteManifest);
  assert.equal(m.id, "brite");
  assert.equal(m.name, "Brite");
  assert.equal(m.defaultEnvironment, "dev");
});

test("brite is not bundled", () => {
  const { index, files } = loadBundledManifests();
  assert.ok(!index.providers.some(p => p.id === "brite"));
  assert.ok(!("providers/brite.json" in files));
});

test("browse walks courses → units → lessons, with a Unit Files leaf only when the unit has files", async () => {
  const calls = mockApi(devRoutes);
  const p = new BriteProvider();

  const courses = await p.browse("/", auth);
  assert.deepEqual(courses.map((c: any) => [c.id, c.title, c.path]), [["7", "Elementary", "/7"]]);

  const units = await p.browse("/7", auth);
  assert.deepEqual(units.map((u: any) => u.path), ["/7/46", "/7/47"]);

  const withFiles = await p.browse("/7/46", auth);
  assert.deepEqual(withFiles.map((l: any) => [l.path, l.isLeaf]), [["/7/46/unit", true], ["/7/46/389", true]]);
  assert.deepEqual((await p.browse("/7/47", auth)).map((l: any) => l.id), ["400"]);

  assert.equal(calls.filter(c => c.url === `${DEV}/library`).length, 1);
  assert.equal((calls[0].init?.headers as Record<string, string>).Authorization, "Bearer at");
});

test("lesson media is the playlist, documents are instruction downloads", async () => {
  mockApi(devRoutes);
  const p = new BriteProvider();

  const playlist = await p.getPlaylist("/7/46/389", auth);
  assert.deepEqual(playlist?.map((f: any) => [f.id, f.mediaType, f.url]), [["1", "video", "https://x/intro.mp4"], ["2", "audio", "https://x/song.mp3"], ["3", "image", "https://x/img1.png"]]);

  const instructions = await p.getInstructions("/7/46/389", auth);
  assert.deepEqual(instructions?.downloads?.map((d: any) => [d.title, d.url]), [["Powerpoint", "https://x/l.pptx"], ["Full Lesson Download", "https://x/full.zip"]]);
});

test("Unit Files leaf loads from /units/{id}", async () => {
  const calls = mockApi(devRoutes);
  const playlist = await new BriteProvider().getPlaylist("/7/46/unit", auth);
  assert.deepEqual(playlist?.map((f: any) => [f.title, f.url]), [["Find It Video", "https://x/findit.mp4"]]);
  assert.ok(calls.some(c => c.url === `${DEV}/units/46`));
});

test("logos are safe", () => {
  const dark = briteManifest.logos.dark;
  const prefix = "data:image/svg+xml;base64,";
  assert.ok(dark.startsWith(prefix));
  const svg = Buffer.from(dark.slice(prefix.length), "base64").toString("utf8");
  assert.ok(svg.includes("<svg"));
  assert.ok(!/<script/i.test(svg));
  assert.ok(!/\bon(load|error)\s*=/i.test(svg));
  assert.ok(!/javascript:/i.test(svg));
  assert.equal(briteManifest.logos.light, "https://britecurriculum.com/wp-content/themes/genesis-platform-child/assets/images/brand/logo.svg");
});
