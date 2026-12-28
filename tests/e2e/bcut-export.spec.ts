import { test, expect } from "@playwright/test";

test("Bcut: cancel, retry and finish export", async ({ page }, info) => {
  test.setTimeout(90000);
  await page.route("**/@tauri-apps_plugin-dialog.js*", async (route) => {
    const response = await route.fetch();
    const body =
      (await response.text()) +
      ' \nsave = async () => "/tmp/很长的文件夹名称用于测试保存路径在不同窗口中的自动折行/导出测试.mp4";';
    await route.fulfill({ response, body });
  });
  await page.route("**/src/lib/export/videoExport.ts*", async (route) => {
    await route.fulfill({
      contentType: "text/javascript",
      body: `
      export const checkFFmpegAvailable = async () => true;
      export const getFFmpegVersion = async () => "7.0";
      let attempt = 0;
      export async function exportVideo({onProgress, signal}) {
        attempt++;
        if (attempt === 1) {
          onProgress({progress: .42, currentFrame: 42, totalFrames: 100, fps: 30, etaSeconds: 2});
          return new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("cancelled"))));
        }
        if (attempt === 2) throw new Error("磁盘空间不足");
        if (attempt === 3) throw {name: "ExportBlockedError", missingImageAssets: [{clipId:"1",clipName:"封面",assetId:"image-01"}]};
        return {totalFrames:100,totalTimeMs:2000,avgTimePerFrameMs:20,cancelled:false};
      }
    `,
    });
  });
  await page.goto("/?demo=1");
  await page.getByRole("button", { name: "开始创作" }).click();
  await expect(page.locator(".bcut-import-tile")).toBeVisible();
  await page.evaluate(async () => {
    const path = "/src/store/timelineStore.ts";
    const { useTimelineStore } = await import(path);
    useTimelineStore.setState({ getTimelineEndTime: () => 4 });
  });
  await page.locator(".bcut-export").click();
  const dialog = page.getByRole("dialog");
  const click = (name: string) =>
    dialog.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
  await click("浏览…");
  await expect(dialog).toContainText("导出测试.mp4");
  await click("导出");
  await expect(dialog).toContainText("42%");
  await page.keyboard.press("Escape");
  await expect(dialog).toContainText("42 / 100");
  await dialog.screenshot({ path: info.outputPath("progress.png") });
  await click("取消导出");
  await click("导出");
  await expect(dialog).toContainText("磁盘空间不足");
  await click("返回导出设置");
  await click("导出");
  await expect(dialog).toContainText("image-01");
  await expect(dialog.getByText("使用基础排版导出")).toHaveCount(0);
  await click("重试");
  await expect(dialog).toContainText("导出完成");
  await expect(dialog).toContainText("导出测试.mp4");
  await dialog.screenshot({ path: info.outputPath("complete.png") });
  await click("完成");
  await expect(dialog).toHaveCount(0);
});
