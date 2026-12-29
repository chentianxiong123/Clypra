import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

for (const speed of [2, 0.5]) {
test(`Bcut: ${speed}x video and decoded audio use the same source position`, async ({ page }, info) => {
  test.setTimeout(60_000);
  const path = info.outputPath("av-markers.webm");
  // Synthetic test tones, not music: frequency changes exactly with the video color.
  execFileSync("ffmpeg", ["-loglevel", "error",
    "-f", "lavfi", "-i", "color=red:s=320x180:r=30:d=4",
    "-f", "lavfi", "-i", "color=blue:s=320x180:r=30:d=4",
    "-f", "lavfi", "-i", "aevalsrc='0.2*sin(2*PI*if(lt(t,4),440,880)*t)':s=48000:d=8",
    "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]",
    "-map", "[v]", "-map", "2:a", "-c:v", "libvpx-vp9", "-threads", "2", "-c:a", "libopus", path]);
  await page.goto("/?demo=1");
  await page.getByRole("button", { name: "开始创作" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("导入素材", { exact: true }).click();
  await (await chooser).setFiles(path);
  await page.getByText("av-markers.webm", { exact: true }).hover();
  await page.getByRole("button", { name: "加入轨道" }).click();
  await page.locator("[data-clip-id][data-clip-duration]").first().click();
  await page.getByText("变速", { exact: true }).click();
  await page.getByText(`${speed}×`, { exact: true }).click();
  await page.evaluate(async () => {
    const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/useAudioSyncEngine.ts"))!;
    const { getGlobalAudioEngine } = await import(/* @vite-ignore */ entry.name);
    const engine = getGlobalAudioEngine();
    const analyser = engine.ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;
    engine.masterGain.connect(analyser);
    (window as any).__audioProbe = { engine, analyser };
  });
  for (const { time, hz, blue } of [{ time: 5 / speed, hz: 880, blue: true }, { time: 0.5 / speed, hz: 440, blue: false }]) {
    await page.evaluate(async t => {
      const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
      const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
      getActiveSessionOrNull().transportAuthority.seek(t);
    }, time);
    await page.getByTitle("播放", { exact: true }).click();
    await expect.poll(() => page.evaluate(targetHz => {
      const { engine, analyser } = (window as any).__audioProbe;
      const spectrum = new Float32Array(analyser.frequencyBinCount);
      analyser.getFloatFrequencyData(spectrum);
      let peak = 1;
      for (let i = 2; i < spectrum.length; i++) if (spectrum[i] > spectrum[peak]) peak = i;
      return spectrum[peak] > -60
        ? Math.abs(peak * engine.ctx.sampleRate / analyser.fftSize - targetHz) : Infinity;
    }, hz), { timeout: 1500 }).toBeLessThan(50);
    await expect.poll(() => page.getByTestId("program-preview-canvas").evaluate((canvas, wantBlue) => {
      const c = canvas as HTMLCanvasElement;
      const [r, , b] = c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1).data;
      return wantBlue ? b > 220 && r < 20 : r > 220 && b < 20;
    }, blue)).toBe(true);
    // The short double-speed clip may have reached its end during sampling.
    await page.evaluate(async () => {
      const entry = performance.getEntriesByType("resource").find(x => x.name.includes("/ProjectSession.ts"))!;
      const { getActiveSessionOrNull } = await import(/* @vite-ignore */ entry.name);
      getActiveSessionOrNull().transportAuthority.pause();
    });
    await page.screenshot({ path: info.outputPath(`source-${blue ? "blue" : "red"}.png`) });
  }
});
}
