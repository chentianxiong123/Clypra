# React 真对接调研：Bcut 首页与编辑器 Mock

> 记录时间：2026-11-15
> 范围：方案 B 首版已落地到 `src/`，包含首页重壳、`bcut-workbench` 编辑器预设、开发预览通道。
> 参考：
> - `docs/mockups/bcut-home-draft.html`
> - `docs/mockups/bcut-layout-draft.html`
> - `docs/UI-LAYOUT-COMPARISON.md`
> - `docs/BCUT-TIMELINE-CONTROLS.md`
> - `docs/CODEBASE-AUDIT.md`

## 一、结论

推荐 **方案 B**：首页直接替换 `LaunchScreen` 的视觉壳并复用现有项目数据逻辑；编辑器保留现有布局体系，新增一个 `bcut-workbench` 布局预设。两个 mock 都不做成 iframe，也不能用静态 HTML 冒充正接。

当前 `App.tsx` 是状态切换而非路由系统，`project == null` 显示 `LaunchScreen`，有项目时显示 `EditorScreen`，录制中显示 `FloatingWidget`。因此不需要引入 React Router，也不需要改写应用入口。

## 二、首页（bcut-home-draft）对接映射

| Mock 区块 | 现有能力 | 处理方式 |
| --- | --- | --- |
| 左侧活动/运营海报区 | 无同构区块 | 新增 `PromoRail`，先接本地素材占位 |
| 开始创作 | `handleStartNewProject` + 新建项目弹窗 | 直接复用入口 |
| 音色克隆、故事线 | 无对应功能入口 | 新增 `QuickActions` 入口，功能未完备前先占位 |
| 草稿箱/本地作品 | `recentProjects` + `platform.getRecentProjects()` | 直接复用数据 |
| 草稿卡（缩略图/比例/时间） | 现有最近项目卡 | 新增 `DraftCard`，接 `onProjectOpen` |
| 卡上重命名/删除 | `renameProject`、`deleteProject` | 复用 store 方法 |
| 不可读项目恢复卡 | `entry.kind === "unreadable"` 分支 | 保留现有恢复逻辑，只换视觉 |
| 录制入口 | 录制模态 + 全局 `isRecording` | 保留现状 |

建议首页拆分：

```text
LaunchScreen.tsx                  保留壳与状态，props 契约不变
components/launch/Workspace.tsx   页面网格
components/launch/PromoRail.tsx   左侧运营位
components/launch/CreateHero.tsx  开始创作主卡
components/launch/QuickActions.tsx
components/launch/DraftGrid.tsx   草稿箱
components/launch/DraftCard.tsx   草稿卡
```

这样视觉整体重做，但 `onProjectCreate`、`onProjectOpen`、项目 store 和录制逻辑全部不动。

## 三、编辑器（bcut-layout-draft）对接映射

编辑器已有 8 个布局预设，`EditorLayout.tsx` 按 `layoutPreset` 条件渲染，并且所有 hooks 在条件分支前调用。最安全的做法是给预设列表加一个 `bcut-workbench`，而不是推翻 `EditorLayout`：

```text
LayoutPreset 增加 "bcut-workbench"
LayoutPresetMenu 增加选项
EditorLayout 新增一个专用布局分支
themeRegistry 新增一套 bcut 深色 token
```

| Mock 区块 | 复用组件 | 需要新增/改动的视觉 |
| --- | --- | --- |
| 顶栏 | `TopBar` | 密度、标题区、按钮排列 |
| 左侧素材栏 | `Sidebar` | B站热梗 tab/数据源入口 |
| 中央预览 | `PreviewPanel` / `SourcePreview` | 面板占位比例 |
| 右侧属性区 | `PropertiesPanel` | 画面/音频/变速/调色/片段信息分组视觉 |
| 下半时间线 | `Timeline` / `TimelineToolbar` | 控制列、轨道高度、状态条 |

右侧属性区不需要新做属性引擎。现有 `properties/data.ts` 已有 `video`、`audio`、`speed`、`adjust`、`animation` 等页签，Bcut 的“画面/音频/变速/调色/片段信息”可以通过页签重排和视觉包装映射，底层 handler 不动。

下半屏功能清单已记录在 `BCUT-TIMELINE-CONTROLS.md`。注意：轨道控制列第一项仍是“待确认”，正式对接前需要一次真机核对，不能猜。

## 四、可选方案对比

| 方案 | 做法 | 真数据 | 风险 | 成本（估） | 结论 |
| --- | --- | --- | --- | --- | --- |
| A. 直接重写两个页面 | 就地改 `LaunchScreen`、`EditorLayout` 全部结构 | 有 | 最大：布局预设、响应式、面板拖拽、主题全部重来，回归面广 | 1.5~2 周 | 不推荐 |
| B. 首页重壳 + 编辑器新预设（推荐） | 首页保留 props/store，编辑器加 `bcut-workbench` 分支，复用核心组件 | 有 | 中低：改动集中在壳与预设，可回退 | 首页 2~3 天，编辑器 4~6 天 | 推荐 |
| C. 独立 skin/adapter 包 | `src/components/skins/bcut/` + `src/features/bcut-workbench/`，先抽接口再接入 | 有 | 抽象成本高，第一版容易过度设计 | 2 周以上 | 适合 B 稳定后迁移 mybilibili 时再演进 |
| D. iframe 嵌入静态 mock | React 只加载两个 HTML | 无 | 假对接，项目/时间线/播放/导出全不可用 | 1~2 天 | 仅临时视觉评审用 |

## 五、推荐实施路线

1. 冻结 mock：以 `bcut-layout-draft.html` 与 `bcut-home-draft.html` 为唯一视觉基线，继续沉淀比例与坐标，不再改 mock 本身。
2. 首页（2~3 天）：替换 `LaunchScreen` 壳，按第二节拆分组件，复用项目 store 与入口；跑一遍新建、打开、重命名、删除、录制。
3. 编辑器（4~6 天）：新增 `bcut-workbench` 预设与主题 token，做顶栏/热梗栏/时间线控制列/属性分组的视觉包装，不重写时间线、播放、渲染。
4. 联调验证：`1920×970` 编辑器与 `966×668` 首页截图检查，逐项验证面板拖拽、比例切换、主题切换、项目打开、时间线剪辑、导出入口。
5. 未来并入 mybilibili：等 B 版稳定后，再把首页块和 `bcut-workbench` 分支抽成可移植 skin，直接给 mybilibili 复用。

## 六、首版落地状态（2026-11-15）

已实现：

- 首页 `LaunchScreen` 的主视觉替换为 `BcutLaunchWorkspace`，项目新建/打开/重命名/删除/录制模态仍复用原逻辑。
- 首页按 `966 × 668` 基准做居中舞台，内部坐标直接对齐 `bcut-home-draft.html`。实测 `966 × 668` 下：
  - 运营位：`x=27, y=94, w=308, h=496`
  - 开始创作：`x=369, y=95, w=418, h=128`
  - 草稿区首卡：`x=365, y=305, w=120, h≈122`
- 编辑器新增 `bcut-workbench` 预设，并设为新安装/旧默认用户的默认工作台。
- 编辑器 `1920 × 970` 实测：
  - 顶栏：`61px`（6.3%）
  - 左/中/右：`486 / 943 / 491px`（25.3% / 49.1% / 25.6%）
  - 底部时间线整区：`505px`（52.1%），起点 `y=465`
- 新增仅 `import.meta.env.DEV` 生效的 Web 平台适配器，浏览器预览不再被 Tauri 平台检测拦死；生产构建仍只允许 Tauri/Capacitor。

开发预览：

```bash
npm run dev -- --port 5199 --strictPort
```

- 首页空数据：`http://localhost:5199/`
- 首页三张演示草稿：`http://localhost:5199/?demo=1`
- 编辑器：进入首页后点“开始创作”，再从 `Layout` 菜单选择 `Bcut Workbench`；新安装会默认使用该预设。

已验证：

- `npm run typecheck` 通过。
- Playwright 在 `1300 × 720`、`966 × 668`、`1920 × 970` 下加载首页与编辑器，无页面级异常。
- 编辑器五区几何与 `UI-LAYOUT-COMPARISON.md` 的 Bcut 目标一致。

### 第二轮实测对齐（2026-11-15）

继续在 `1920 × 970` 对真实编辑器页做坐标复测，本轮差异集中在纵向密度和内部组件，而不是五区外框：

| 区域 | 本轮实测 | 目标 |
| --- | ---: | ---: |
| 左侧轨道 rail | `97px` | `5.05vw ≈ 97px` |
| 预览黑场 | `x=638-1275`，约 `637px` 宽 | 参考图约 `x=646-1268` |
| 预览控制条 | `40px`，独立于黑场下方 | mock `40px` |
| 右栏片段页签 | `33px` | mock `33px` |
| 时间线工具栏 | `31px` | 实测约 `31px` |
| 空时间线标尺 | `30px`，从 `x=166` 开始 | v3 实测 |
| V1 空轨道 | `58px`，起点 `y≈711` | 参考图 `y≈710` |
| 底部状态条 | `22px`，终点 `y≈970` | 参考图约 `y=945-967` |

本轮同时做了三处结构性修正：

- 预览控制条从预览框内拆到 `bcut-center` 的独立 40px 行，不再被预览框压缩成 17px；
- 隐藏了 `ProgramPreview` 自带的内部播放条，让黑场铺满 Bcut 预览框，避免出现两套播放控件；
- 空时间线改为 `BcutEmptyTimeline`：复用 `TimelineToolbar` 和原拖拽落区，下方按必剪坐标排布标尺、空白区、V1 轨道和状态条；拖入素材后自动切回完整 `Timeline`。

新增/修改：

- `src/components/editor/layout/BcutWorkbenchLayout.tsx`
- `src/components/editor/layout/BcutEmptyTimeline.tsx`
- `src/components/editor/layout/bcut-workbench.css`

截图：`docs/mockups/bcut-editor-react-aligned.png`（当前 React 编辑器，`1920 × 970`）。

## 七、不碰清单

- `core/`、`lib/`、`workers/`、Rust 层
- 时间线轨道数据、剪辑命令、代理/渲染管线
- 播放器与 `NativeProgramPreview`
- 项目序列化、导入导出流程
- 现有测试策略：`Timeline.test.tsx`、`TimelineToolbar.test.tsx` 仍会约束下半屏；改 DOM 结构前先看这两个测试

## 八、风险提示

- 全仓 `src` 约 29.4 万行，组件非测试代码约 6.7 万行，直接改旧组件回归面大；方案 B 用新增预设隔离风险。
- 主题注册已有 9 套运行时变量，新增 Bcut token 需要同步 `themeRegistry.ts` 与 `index.css`，不要往组件里散写色值。
- 全仓任意 Tailwind 颜色约 1,099 个、唯一 hex 色值约 685 个，像素级复刻前应先清理旧壳里的硬编码。
- `LaunchScreen`、`EditorLayout`、`TopBar` 目前没有直接同名测试，新增壳与分支比就地重写更安全。
