import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

test("Bcut: two real videos blend while seeking and playing across a cut", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.route("**/transitions/**", route =>
    ["fetch", "xhr"].includes(route.request().resourceType()) ? route.abort() : route.continue());
  await page.goto("/?demo=1");
  await page.getByRole("button", { name: "开始创作" }).click();
  for (const color of ["red", "blue"]) {
    const path = info.outputPath(`${color}.webm`);
    execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i",
      `color=${color}:s=320x180:r=30:d=3`, "-c:v", "libvpx-vp9", "-threads", "2", path]);
    const chooser = page.waitForEvent("filechooser");
    await page.getByText("导入素材", { exact: true }).click();
    await (await chooser).setFiles(path);
    await page.getByText(`${color}.webm`, { exact: true }).hover();
    await page.getByRole("button", { name: "加入轨道" }).click();
    if (color === "red") {
      await page.evaluate(async () => {
        const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
        const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
        getActiveSessionOrNull().transportAuthority.seek(3);
      });
    }
  }
  const clips = page.locator("[data-clip-id][data-clip-duration]");
  await expect(clips).toHaveCount(2);
  await clips.nth(0).click();
  await clips.nth(1).click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "更多面板", exact: true }).click();
  await page.locator(".bcut-rail").getByText("转场", { exact: true }).click();
  await page.getByText("交叉淡化", { exact: true }).click();
  const seek = (time: number) => page.evaluate(async t => {
    const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
    const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
    getActiveSessionOrNull().transportAuthority.seek(t);
  }, time);
  const pixel = () => page.getByTestId("program-preview-canvas").evaluate(canvas => {
    const c = canvas as HTMLCanvasElement;
    return Array.from(c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1).data);
  });
  const transitionCount = await page.evaluate(async () => {
    const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/store/timelineStore.ts"))!;
    const { useTimelineStore } = await import(/* @vite-ignore */ entry.name);
    return useTimelineStore.getState().transitions.length;
  });
  expect(transitionCount).toBe(1);
  for (const time of [3, 1, 4, 3]) {
    await seek(time);
    await expect.poll(async () => {
      const [r, , b, a] = await pixel();
      return time === 3 ? r > 80 && b > 80 && a > 240 :
        time === 1 ? r > 220 && b < 20 : b > 220 && r < 20;
    }, { message: `frame at ${time}s` }).toBe(true);
  }
  await page.screenshot({ path: info.outputPath("midpoint.png") });
  await seek(2.4);
  await expect.poll(async () => { const [r, , b] = await pixel(); return r > 220 && b < 20; }).toBe(true);
  // Start sampling before the click: Playwright can return from click after
  // this short transition has already finished on a busy machine.
  const sampling = page.getByTestId("program-preview-canvas").evaluate(async canvas => {
    const c = canvas as HTMLCanvasElement;
    const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
    const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
    const values: { time: number; rgba: number[] }[] = [];
    const start = performance.now();
    while (performance.now() - start < 5000) {
      const time = getActiveSessionOrNull().playback.time;
      values.push({ time,
        rgba: Array.from(c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1).data) });
      if (time > 4.1) break;
      await new Promise(requestAnimationFrame);
    }
    return values;
  });
  await page.getByTitle("播放", { exact: true }).click();
  const frames = await sampling;
  await page.getByTitle("暂停", { exact: true }).click();
  await info.attach("playback-samples", { body: JSON.stringify(frames), contentType: "application/json" });
  expect(frames[0].time).toBeLessThan(2.8);
  expect(frames.at(-1)!.time).toBeGreaterThan(3.3);
  expect(frames.some(({ rgba: [r, , b] }) => r > 40 && b > 40)).toBe(true);
  expect(frames.at(-1)!.rgba[2]).toBeGreaterThan(220);
  expect(frames.filter(({ rgba: [r, , b, a] }) => a < 240 || r + b < 100)).toHaveLength(0);
  let previousBlue = 0;
  for (const { rgba } of frames) {
    expect(rgba[2]).toBeGreaterThanOrEqual(previousBlue - 12);
    previousBlue = Math.max(previousBlue, rgba[2]);
  }
});
