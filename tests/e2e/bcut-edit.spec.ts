import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

for (const method of ["button", "drag"]) {
  test(
    "Bcut: import via " + method + ", play, split, undo and open export",
    async ({ page }, info) => {
      const video = info.outputPath("flow.mp4");
      const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
      const target =
        process.platform === "darwin"
          ? "apple-darwin"
          : process.platform === "win32"
            ? "pc-windows-msvc.exe"
            : "unknown-linux-gnu";
      const bundled = join("src-tauri/bin", "ffmpeg-" + arch + "-" + target);
      execFileSync(existsSync(bundled) ? bundled : "ffmpeg", [
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=640x360:rate=30",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440",
        "-t",
        "6",
        "-c:v",
        "libx264",
        "-c:a",
        "aac",
        video,
      ]);
      await page.goto("/?demo=1");
      await page.getByRole("button", { name: "开始创作" }).click();
      await expect(page.locator(".bcut-import-tile")).toBeVisible();
      const chooser = page.waitForEvent("filechooser");
      await page.getByText("导入素材", { exact: true }).click();
      await (await chooser).setFiles(video);
      const card = page.getByText("flow.mp4", { exact: true });
      if (method === "drag") {
        await card.dragTo(page.locator('[data-dnd-target="empty-timeline"]'));
      } else {
        await card.hover();
        await page.getByRole("button", { name: "加入轨道" }).click();
      }
      const clips = page.locator("[data-clip-id]");
      await expect(clips).toHaveCount(1);
      const clock = page.locator(".bcut-timecode");
      await expect(clock).toContainText("00:00:06");
      const position = clock.locator("span").first();
      const initial = await position.innerText();
      await page.getByTitle("播放", { exact: true }).click();
      await expect(position).not.toHaveText(initial);
      const frame = () =>
        page.getByTestId("program-preview-canvas").evaluate((canvas) => {
          const sample = document.createElement("canvas");
          sample.width = 64;
          sample.height = 36;
          const ctx = sample.getContext("2d")!;
          ctx.drawImage(canvas as HTMLCanvasElement, 0, 0, 64, 36);
          const pixels = ctx.getImageData(0, 0, 64, 36).data;
          // The generated test pattern has saturated color bars and moving shapes.
          return pixels.some(
            (value, i) => i % 4 === 0 && value > pixels[i + 1] + 80,
          )
            ? sample.toDataURL()
            : "";
        });
      await expect.poll(frame, { timeout: 3000 }).not.toBe("");
      const firstFrame = await frame();
      await expect
        .poll(async () => {
          const next = await frame();
          return next !== "" && next !== firstFrame;
        })
        .toBe(true);
      await page.getByTitle("暂停", { exact: true }).click();
      await page.getByTitle("分割", { exact: true }).click();
      await expect(clips).toHaveCount(2);
      await page.getByTitle("撤销", { exact: true }).click();
      await expect(clips).toHaveCount(1);
      await page.getByTitle("重做", { exact: true }).click();
      await expect(clips).toHaveCount(2);
      await page.locator(".bcut-export").click();
      await expect(page.getByText(/导出引擎/).first()).toBeVisible();

      // Opt in on desktop builders with the native sidecars and Rust toolchain.
      if (!process.env.CLYPRA_NATIVE_FLOW) return;
      test.setTimeout(600_000);
      const output = info.outputPath("edited.mp4");
      const plan = await page.evaluate(
        async ({ video, output }) => {
          const load = (path: string) => import(path);
          const { useTimelineStore } = await load(
            "/src/store/timelineStore.ts",
          );
          const { useProjectStore } = await load("/src/store/projectStore.ts");
          const { analyzeNativeTimelineExport } = await load(
            "/src/lib/export/nativeTimelineExport.ts",
          );
          const { clips, tracks, transitions, getTimelineEndTime } =
            useTimelineStore.getState();
          const { project, mediaAssets } = useProjectStore.getState();
          // The desktop picker supplies a filesystem path instead of a browser blob URL.
          const result = analyzeNativeTimelineExport({
            clips,
            tracks,
            transitions,
            project,
            startTime: 0,
            endTime: getTimelineEndTime(),
            assets: mediaAssets.map((asset: { path: string }) => ({
              ...asset,
              path: video,
            })),
            outputPath: output,
            width: 640,
            height: 360,
            frameRate: project.frameRate,
            codec: "h264",
            preset: "fast",
            crf: 23,
            pixelFormat: "yuv420p",
          });
          if (!result.eligible) throw new Error(result.reasons.join(", "));
          return result.plan;
        },
        { video, output },
      );
      expect(plan.clips).toHaveLength(2);
      expect(plan.totalDuration).toBeCloseTo(6, 2);
      execFileSync(
        "cargo",
        ["run", "--offline", "--example", "edit_flow_export"],
        {
          cwd: "src-tauri",
          input: JSON.stringify(plan),
          timeout: 540_000,
        },
      );
      const probe = bundled.replace("ffmpeg-", "ffprobe-");
      const report = JSON.parse(
        execFileSync(
          existsSync(probe) ? probe : "ffprobe",
          ["-v", "error", "-show_streams", "-of", "json", output],
          { encoding: "utf8" },
        ),
      );
      for (const kind of ["video", "audio"]) {
        const stream = report.streams.find(
          (s: { codec_type: string }) => s.codec_type === kind,
        );
        expect(stream).toBeDefined();
        expect(Math.abs(Number(stream.duration) - 6)).toBeLessThan(0.1);
      }
      await info.attach("edited", { path: output, contentType: "video/mp4" });
    },
  );
}
