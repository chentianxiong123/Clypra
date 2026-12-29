import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";

for (const speed of [2, 0.5]) {
  for (const side of ["left", "right"] as const) {
    for (const ripple of [false, true]) {
      test(
        `Bcut trims ${side} at ${speed}x (ripple=${ripple}) without drifting source time`,
        async ({ page }, info) => {
          test.setTimeout(60_000);
          const video = info.outputPath("red-blue.webm");
          execFileSync("ffmpeg", [
            "-loglevel", "error", "-f", "lavfi", "-i", "color=red:s=320x180:d=5",
            "-f", "lavfi", "-i", "color=blue:s=320x180:d=5",
            "-filter_complex", "concat=n=2:v=1:a=0", "-c:v", "libvpx-vp9", "-threads", "2", video,
          ]);
          await page.goto("/?demo=1");
          await page.getByRole("button", { name: "开始创作" }).click();
          const chooser = page.waitForEvent("filechooser");
          await page.getByText("导入素材", { exact: true }).click();
          await (await chooser).setFiles(video);
          await page.getByText("red-blue.webm", { exact: true }).hover();
          await page.getByRole("button", { name: "加入轨道" }).click();
          const clip = page.locator("[data-clip-id][data-clip-duration]").first();
          await clip.click();
          await page.getByText("变速", { exact: true }).click();
          await page.getByText(`${speed}×`, { exact: true }).click();
          await page.getByTitle("关闭自动吸附", { exact: true }).click();

          const snapshot = () => page.evaluate(async () => {
            const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/store/timelineStore.ts"))!;
            const { useTimelineStore } = await import(/* @vite-ignore */ entry.name);
            const c = useTimelineStore.getState().clips[0];
            return { startTime: c.startTime, duration: c.duration, trimIn: c.trimIn, trimOut: c.trimOut };
          });
          await expect.poll(async () => (await snapshot()).duration).toBeCloseTo(10 / speed);
          const before = await snapshot();
          const box = (await clip.boundingBox())!;
          const handle = clip.locator(`[data-testid$="resize-${side}"]`);
          const grip = (await handle.boundingBox())!;
          const x = grip.x + grip.width / 2;
          const y = grip.y + grip.height / 2;
          if (ripple) await page.keyboard.down("Shift");
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + (side === "left" ? 1 : -1) * box.width / before.duration, y, { steps: 6 });
          await page.mouse.up();
          if (ripple) await page.keyboard.up("Shift");
          const after = await snapshot();
          expect(after.duration).toBeCloseTo(before.duration - 1, 1);
          expect(after.trimOut - after.trimIn).toBeCloseTo(after.duration * speed, 4);
          expect(after.startTime).toBeCloseTo(side === "left" && !ripple ? 1 : 0, 1);
          expect(after.trimIn).toBeCloseTo(side === "left" ? speed : 0, 1);
          expect(after.trimOut).toBeCloseTo(side === "right" ? 10 - speed : 10, 1);

          // At 2x the remaining clip crosses red->blue 1.5 seconds after a left trim.
          if (side === "left" && speed === 2) {
            await page.evaluate(async time => {
              const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
              const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
              getActiveSessionOrNull().transportAuthority.seek(time);
            }, after.startTime + 1.75);
            await expect.poll(() => page.getByTestId("program-preview-canvas").evaluate(canvas => {
              const c = canvas as HTMLCanvasElement;
              const [r, , b] = c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1).data;
              return b > 200 && r < 40;
            })).toBe(true);
          }
          await page.getByTitle("撤销", { exact: true }).click();
          expect(await snapshot()).toEqual(before);
          await page.getByTitle("重做", { exact: true }).click();
          expect(await snapshot()).toEqual(after);
          await expect.poll(() => page.evaluate(async () => {
            const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
            const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
            return getActiveSessionOrNull().playback.duration;
          })).toBeCloseTo(after.startTime + after.duration, 1);
          await page.screenshot({ path: info.outputPath("trimmed.png") });
          await page.getByTitle("返回首页", { exact: true }).click();
          await page.locator(".bcut-draft").first().click();
          await expect(clip).toBeVisible();
          const reopened = await snapshot();
          for (const key of ["startTime", "duration", "trimIn", "trimOut"] as const) {
            expect(reopened[key]).toBeCloseTo(after[key], 4);
          }
        },
      );
    }
  }
}
