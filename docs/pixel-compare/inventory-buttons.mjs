import { chromium } from "playwright";

const now = Date.now();
const projectId = "pixel-compare-buttons";
const poster =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
const payload = {
  id: projectId,
  name: "按钮坐标比对",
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

function collect(page, selectors) {
  return page.evaluate((selectors) => {
    const out = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const s = getComputedStyle(el);
        if (s.display === "none" || s.visibility === "hidden") continue;
        out.push({
          selector,
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          title: (el.getAttribute("title") || el.getAttribute("aria-label") || "").slice(0, 40),
        });
      }
    }
    return out.sort((a, b) => a.y - b.y || a.x - b.x);
  }, selectors);
}

const browser = await chromium.launch({ headless: true });

const mctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const mock = await mctx.newPage();
await mock.goto("http://127.0.0.1:4173/bcut-layout-draft.html", {
  waitUntil: "networkidle",
});
await mock.evaluate(() => document.documentElement.setAttribute("data-layout", "bcut"));
const mockButtons = await collect(mock, [
  ".toolbar-icon",
  ".zoom-action",
  ".zoom-scale",
  ".zoom-value",
  ".track-action",
  ".track-collapse",
]);
await mctx.close();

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
await app.locator(".bcut-draft").filter({ hasText: "按钮坐标比对" }).first().click();
await app.waitForSelector(".bcut-workbench", { timeout: 60000 });
await app.waitForTimeout(1200);
const demoButtons = await collect(app, [
  ".bcut-shell-tool-btn",
  ".bcut-shell-zoom-range",
  ".bcut-shell-zoom-value",
  ".bcut-shell-track-btn",
  ".bcut-shell-track-collapse",
]);

console.log(JSON.stringify({ mock: mockButtons, demo: demoButtons }, null, 2));
await browser.close();
