import { expect, test } from "@playwright/test";

test("Bcut: recover from save failure, return home and edit again", async ({
  page,
}, info) => {
  await page.goto("/?demo=1");
  const create = page.getByRole("button", { name: "开始创作" });
  await create.click();
  const back = page.getByTitle("返回首页", { exact: true });
  await expect(back).toBeVisible();
  const panel = page.locator(".bcut-transition");
  await expect(panel).toHaveCount(0);
  await page.evaluate(async () => {
    const path = "/src/store/projectStore.ts";
    const { useProjectStore: store } = await import(path);
    const saveCurrentProject = store.getState().saveCurrentProject;
    store.setState({
      saveCurrentProject: async () => {
        store.setState({ saveCurrentProject });
        throw new Error("磁盘空间不足");
      },
    });
  });
  await back.click();
  await expect(page.getByRole("alertdialog")).toContainText("磁盘空间不足");
  await page.screenshot({ path: info.outputPath("close-error.png") });
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await back.click();
  await expect(panel).toHaveCount(0);
  await expect(create).toBeVisible();
  await create.click();
  await expect(back).toBeVisible();
  await expect(panel).toHaveCount(0);
});
