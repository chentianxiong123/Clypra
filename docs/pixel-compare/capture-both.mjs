import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = process.env.OUT_DIR || "/tmp/pixel-compare";
mkdirSync(OUT, { recursive: true });

const now = Date.now();
const projectId = "pixel-compare-seed";
// 1x1 PNG poster is enough for layout comparison; filmstrip targets load paths.
const poster =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
const payload = {
  id: projectId,
  name: "像素比对工程",
  created_at: now - 3600000,
  modified_at: now - 60000,
  aspect_ratio: "16:9",
  canvas_width: 1920,
  canvas_height: 1080,
  frame_rate: 30,
  duration: 12,
  timeline_schema_version: 1,
  main_video_track_id: "track-v1",
  media_assets: [
    {
      id: "media-i1",
      name: "poster.png",
      path: poster,
      previewPath: poster,
      posterFrame: poster,
      coverArt: poster,
      type: "image",
      duration: 0,
      width: 320,
      height: 180,
      size: 1,
    },
  ],
  tracks: [
    { id: "track-v1", type: "video", name: "Video Track", muted: false, locked: false, visible: true, height: 68 },
  ],
  clips: [
    {
      id: "clip-i1",
      kind: "image",
      trackId: "track-v1",
      mediaId: "media-i1",
      startTime: 0,
      duration: 6,
      trimIn: 0,
      trimOut: 6,
      x: 0,
      y: 0,
      width: 320,
      height: 180,
      opacity: 1,
      rotation: 0,
      sourceAspectRatio: 16 / 9,
      fitMode: "contain",
      name: "poster.png",
    },
  ],
};

const browser = await chromium.launch({ headless: true });

// Static mock page.
const mctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const mock = await mctx.newPage();
await mock.goto("http://127.0.0.1:4173/bcut-layout-draft.html", {
  waitUntil: "networkidle",
});
await mock.evaluate(() =>
  document.documentElement.setAttribute("data-layout", "bcut"),
);
await mock.waitForTimeout(500);
await mock.screenshot({ path: `${OUT}/mock.png` });
await mctx.close();

// Vite demo with the same seeded project injected into localStorage.
const actx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await actx.addInitScript(
  ({ payload, projectId, now }) => {
    localStorage.clear();
    localStorage.setItem(
      "clypra_web_projects",
      JSON.stringify([
        {
          id: projectId,
          name: payload.name,
          created_at: now - 3600000,
          modified_at: now - 60000,
          aspect_ratio: "16:9",
          canvas_width: 1920,
          canvas_height: 1080,
          frame_rate: 30,
          duration: 12,
        },
      ]),
    );
    localStorage.setItem(`clypra_web_project_${projectId}`, JSON.stringify(payload));
  },
  { payload, projectId, now },
);
const app = await actx.newPage();
await app.goto("http://127.0.0.1:5199/?demo=1", { waitUntil: "domcontentloaded" });
await app.waitForSelector(".bcut-draft", { timeout: 30000 });
await app.locator(".bcut-draft").filter({ hasText: "像素比对工程" }).first().click();
await app.waitForSelector(".bcut-workbench", { timeout: 60000 });
await app.waitForTimeout(1500);
await app.screenshot({ path: `${OUT}/demo.png` });

const struct = await app.evaluate(() => {
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  return {
    toolbar: rect("[data-timeline-toolbar='true']"),
    ruler: rect("[data-timeline-ruler-header='true']"),
    track: rect("[data-track-label]"),
    clip: rect("[data-clip-id]"),
    statusbar: rect(".bcut-timeline-statusbar"),
  };
});
writeFileSync(`${OUT}/demo-struct.json`, JSON.stringify(struct, null, 2));
console.log(JSON.stringify({ demo: struct }, null, 2));
await browser.close();
