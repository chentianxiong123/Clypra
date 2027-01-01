import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { analyzeUiMap, main as checkUiMap } from "../../scripts/regression/check-ui-map.mjs";

const toolkit = resolve(process.env.WEB_CLONE_ROOT ?? "../web-clone");
const pipelineFile = join(toolkit, "scripts/materials/run.mjs");

test("workbench: structured storyline map, generated clip and saved draft reopen", async ({ page, baseURL }, info) => {
  test.skip(!existsSync(pipelineFile), "Set WEB_CLONE_ROOT to the local web-clone checkout");
  test.setTimeout(180000);
  const configPath = resolve("tests/ui-maps/storyline.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  config.url = baseURL + "/";
  await page.setViewportSize(config.viewport);
  await page.goto(config.url);
  const { runPipeline } = await import(pathToFileURL(pipelineFile).href);
  const output = info.outputPath("ui-map");
  const report = await runPipeline(config, output, { page, side: "target", configPath });
  expect(report.stages.capture.status, JSON.stringify(report.issues)).not.toBe("BLOCKED");
  expect(report.stages.validate.status).toBe("PASS");
  expect(report.stages.capture.actions).toBe(config.actions.length);
  const transitions = JSON.parse(await readFile(join(output, "transitions.json"), "utf8"));
  expect(transitions).toHaveLength(config.actions.length);
  for (const step of transitions) {
    expect(step.execution, step.id).toBe("COMPLETED");
    expect(step.expectation.status, step.id).toBe("PASS");
  }
  const analysis = await analyzeUiMap(output, toolkit);
  expect(analysis.frames).toBe(9);
  expect(analysis.actions).toBe(8);
  for (const id of ["open-storyline", "create-storyline", "open-preview", "return-board", "enter-editor"]) {
    expect(analysis.transitions.find((t: { action: string }) => t.action === id)?.pixels.status, id).toBe("CHANGED");
  }
  const analysisPath = join(output, "ui-map-analysis.json");
  await writeFile(analysisPath, JSON.stringify(analysis, null, 2));
  // Replay reads only the package; no page or running server is passed to it.
  await checkUiMap([output]);
  await writeFile(analysisPath, JSON.stringify({ ...analysis, frames: 0 }));
  await expect(checkUiMap([output])).rejects.toThrow("analysis replay mismatch");
  await writeFile(analysisPath, JSON.stringify(analysis, null, 2));
  const clips = page.locator("[data-clip-id]");
  await expect(clips).toHaveCount(2);
  await expect(clips).toContainText(["Structured regression shot", "Second regression shot"]);
  await expect(page.locator(".bcut-timecode")).toContainText("00:00:10");
  await page.screenshot({ path: info.outputPath("editor.png") });
  await page.getByRole("button", { name: "剪辑工作台", exact: true }).click();
  const draft = page.locator(".bcut-draft").filter({ hasText: "UI-map regression" });
  await expect(draft).toHaveCount(1);
  await page.reload();
  await expect(draft).toBeVisible();
  await draft.click();
  await expect(clips).toHaveCount(2);
  await expect(clips).toContainText(["Structured regression shot", "Second regression shot"]);
  await expect(page.locator(".bcut-timecode")).toContainText("00:00:10");
  await page.screenshot({ path: info.outputPath("reopened.png") });
  await info.attach("ui-map-pipeline", { path: join(output, "pipeline.json"), contentType: "application/json" });
});
