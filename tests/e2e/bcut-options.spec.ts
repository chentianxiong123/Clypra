import { expect, test } from "@playwright/test";

test("Bcut: search, cancel capture and reset a shortcut", async ({ page }) => {
  await page.goto("/?demo=1");
  await page.getByRole("button", { name: "开始创作" }).click();
  await page.getByRole("button", { name: "快捷键", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("navigation").getByText("标记").click();
  await dialog.getByPlaceholder("搜索快捷键…").fill("撤销");
  const binding = dialog.getByTitle("点击重新绑定");
  await expect(binding).toHaveCount(1);
  const original = await binding.innerText();
  await binding.click();
  await page.keyboard.press("Escape");
  await expect(binding).toHaveText(original, { useInnerText: true });
  await binding.click();
  await page.keyboard.press("Shift+F8");
  await expect(binding).toContainText("F8");
  await dialog.getByTitle("恢复默认", { exact: true }).click();
  await expect(binding).toHaveText(original, { useInnerText: true });
});

test("Bcut: presets and export actions remain reachable in short windows", async ({ page }) => {
  await page.goto("/?demo=1");
  await page.getByRole("button", { name: "开始创作" }).click();
  await page.locator(".bcut-export").click();
  const dialog = page.getByRole("dialog");
  for (const width of [920, 680]) {
    await page.setViewportSize({ width, height: 480 });
    await dialog.locator(".bcut-presets").getByText("720p", { exact: true }).click();
    await expect(dialog.locator(".bcut-export-details")).toContainText("1280×720");
    await dialog.getByText("浏览…").scrollIntoViewIfNeeded();
    for (const name of ["浏览…", "取消", "导出"]) {
      await expect(dialog.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
  }
});
