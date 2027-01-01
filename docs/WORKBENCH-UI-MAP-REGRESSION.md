# 剪辑工作台：结构化采集实战回归

## 范围

回到原剪辑项目（目录仍为 Clypra，界面名称为剪辑工作台），不改剪辑引擎、不另建演示应用。使用真实 React 页面、项目初始化、时间线及浏览器本地存储，无 IPC 模拟、无 store 注入。工具来自相邻 web-clone 仓库；产品选择器与业务断言保留在剪辑项目，避免进入通用工具层。

## 可复用命令

在本仓库执行：

```sh
WEB_CLONE_ROOT=../web-clone npm run test:e2e -- tests/e2e/workbench-ui-map.spec.ts tests/e2e/bcut-edit.spec.ts
```

Playwright 自动使用 5173 端口，测试上下文隔离，不读取用户现有草稿。缺少 web-clone 时新用例显示跳过，不算通过；本次本机实际运行，未跳过。常规界面可另用 `npm run dev -- --host 127.0.0.1 --port 1420`，访问 http://127.0.0.1:1420/。

## 故事线地图

配置：[storyline.json](../tests/ui-maps/storyline.json)。执行及业务断言：[workbench-ui-map.spec.ts](../tests/e2e/workbench-ui-map.spec.ts)。

```text
首页
  → 故事线列表
    → 新建分镜表
      → 命名、填写两个分镜描述
      → 镜头预览 → 关闭预览 → 分镜表
      → 去剪辑 → 真实时间线
        → 保存并返回首页 → 刷新 → 重开草稿
```

前八次操作由 web-clone runPipeline 采集，生成 9 帧、14 个显式选定实体的 UI Graph、几何/样式、动作记录和 review.html。随后用 Playwright 验证两段真实文字片段及 10 秒总时长，再保存、刷新、重开验证内容和时长。保存重开部分另有截图，不属于前八步采集包。当前是选定路径地图，不是全应用自动遍历。

同时运行已有 bcut-edit 的按钮导入及拖拽导入两条视频流程：实际生成合成视频，导入、播放、读取变化的预览像素、分割、撤销重做、打开导出设置。默认不启用 CLYPRA_NATIVE_FLOW，不将打开导出设置当成导出成功。

## 动态差分和离线复验

产物位于 `test-results/playwright/workbench-ui-map-*/ui-map/`，每次 Playwright 运行可能清理先前产物。重点文件：

- graph.json：9 帧 UI Graph。
- captures/：截图与 DOM、几何、样式观察。
- transitions.json：动作与可见性预期检查。
- ui-map-analysis.json：布局候选与逐步像素变化区域。
- review.html：采集包可视化审阅。
- ../editor.png、../reopened.png：生成片段及重开后的界面。

离线命令（把目录替换为实际产物目录）：

```sh
node scripts/regression/check-ui-map.mjs test-results/playwright/<case>/ui-map
node ../web-clone/clone.mjs validate --bundle test-results/playwright/<case>/ui-map
```

check-ui-map 先验证采集包，重新生成 UI Graph 并比较保存图，再解码截图、逐步计算像素差异和布局候选，最后比较保存的分析结果；不连接浏览器或服务器。新测试包含故意修改分析帧数应被拒绝的反例。像素变化不能证明业务因果或目标 UI 对齐；布局候选仍为推断。

## 必须保留的限制

- 采集整体为 PARTIAL，而非全量采集成功：编辑器 Canvas 内容只体现在截图，没有进入 DOM 结构；另有两个引用资源未归档。完整性复验 PASS 不升级这些缺口。
- 只验证浏览器本地草稿。原生可执行进程已尝试启动，但当前桌面工具未识别到可控窗口，原生导入/保存/导出不算通过。
- 尚未对照本轮真实必剪截图，所以不能宣称组件位置、图标或比例已对齐。
- 一格描述、一格空白时，现有故事线实现保留两格编排总时长，只生成非空文字片段。本次用两格均有描述作为明确基线，没有据此擅改空镜头规则。
- 本轮不改已有未提交的 StorylineDialog 改动或三份复刻指导书。

## 下一批

本轮联合实跑结果：3 项 Chromium 测试全部通过（约 46.5 秒），独立离线命令再次返回 MATCH，9 帧、8 次操作、8 处操作前后有显著像素变化。通用工具基线为 web-clone 的 949bdfa。未执行原生导出，也未运行全仓单测；这份结果只覆盖上述明确路径。

先定位原生窗口无法被宿主识别的问题，完成桌面端导入测试视频、编辑、保存重开和实际导出；然后扩大到素材库下载落盘与故事线素材拖放。对照必剪时必须同页面、同状态、同视口，功能验收与视觉对齐分别记录。MinIO 仍留给未来。
