# Clypra 中文 UI 表层扫描结论

> 记录时间：2026-11-15
> 目的：只让用户实际看得到的区域显示中文，不把“全源码英文化”误当成“UI 全部中文化”。
> 结论性质：本文只记录扫描结果与执行边界；本轮扫描没有修改业务代码。

## 一、结论先行

1. **不是大改，也不是另起炉灶。** 当前仍是“Bcut 外壳 + 原有编辑器内核”的方案 B：
   - 首页：`LaunchScreen` 内部渲染 `BcutLaunchWorkspace`。
   - 编辑器：`EditorLayout` 按 `layoutPreset` 分支，默认进入 `bcut-workbench`，由 `BcutWorkbenchLayout` 承载新视觉。
   - 项目、时间线、预览、渲染、导出引擎继续复用原实现。
2. **运行时可见区域已经大部分是中文。** 首页、编辑器主界面、项目信息、布局菜单、预览控制、时间线工具栏、设置大部分页签都已生效。
3. **剩余英文主要集中在少数可见组件和条件状态里。** 高优先级是：
   - 设置 → 编辑器页签
   - 设置 → 自动字幕页签
   - 设置 → 关于页签
   - 文本 tab 的分类 ID
   - 素材库占位页
   - 音频 tab 分类名
   - 更多菜单
   - 传片面板的指南、扫描、空状态、浏览器提示
4. **源码里的英文数量远大于用户实际看到的英文数量。** 运行时 i18n 会按精确字符串自动翻译，所以不能简单按源码英文行数判断缺口。
5. **本轮扫描没有触碰核心逻辑。** 没有修改 Rust、时间线、播放器、渲染、导出管线、项目存储格式。扫描阶段只读仓库，并将报告和截图写入 `/tmp`。

## 二、当前项目结构

### 首页

```text
App.tsx
└─ LaunchScreen.tsx                保留页面状态与项目入口
   └─ BcutLaunchWorkspace.tsx      新的 Bcut 首页视觉壳
      └─ bcut-home.css             首页专用样式
```

首页仍是原项目数据流：新建、打开、重命名、删除草稿都继续走原 store 与回调，只替换了视觉壳。

### 编辑器

```text
App.tsx
└─ EditorScreen.tsx
   └─ EditorLayout.tsx             保留原有 hooks、布局选择和回退能力
      ├─ BcutWorkbenchLayout.tsx   新的 Bcut 工作台分支
      │  ├─ TopBar.tsx             复用
      │  ├─ Sidebar.tsx            复用
      │  ├─ PreviewPanel           复用
      │  ├─ PropertiesPanel        复用
      │  ├─ Timeline                复用；空项目时显示 BcutEmptyTimeline
      │  └─ bcut-workbench.css     新壳专用样式
      └─ 原有 8 个布局预设          保留，可随时切回
```

### 中文表层机制

```text
src/i18n/I18nProvider.tsx          固定 zh-CN，并观察 DOM 文本与 title/placeholder/aria-label
src/i18n/i18nInstance.ts           初始化语言固定 zh-CN
src/i18n/locales/zh-CN.ts          裸字符串直译词典，当前约 881 个 key
```

该机制会精确匹配完整文本节点和常见属性值。因此：

- `Snap to grid`、`Magnetic snap` 这类已有词条的源码英文，运行时已经是中文。
- 未进入词典、或由多个片段拼起来的文本，仍会显示英文。

## 三、运行时扫描结果

扫描方式：Playwright 真实打开页面，遍历可见文本节点，忽略纯时间码、比例、数字。

### 首页

结果：**无可见英文**。

备注：浏览器/窗口标题仍是 `Clypra - A Premium Video Editor`，如果要做完整表层，可以单独改为中文标题；它不属于页面内容。

### 编辑器主界面

结果：只剩技术标签与内容名：

```text
Rec. 709 SDR
V1
1920 × 1080 · 30fps
B站热梗
项目名
```

结论：这些属于技术/内容标识，默认不翻译；如果必须中文化，可另做“技术标签本地化”开关。

### 设置 → 外观

结果：基本为中文。

剩余英文：`Aa`、字体名称 `Inter / Montserrat / Geist / Outfit / Roboto / Space Grotesk`。

结论：字体名是产品名，建议保留。

### 设置 → 编辑器

结果：仍有可见英文，属于高优先级缺口：

```text
⚡ Performance & Proxies
Preview Resolution
Lower resolution speeds up editing on large files. Final export always uses full quality.
Full
Med
Proxy
Proxy Editing Mode
Forces low-res proxy preview throughout your session. Ideal for 1-hour+ projects.
Auto-clear cache on project close
Automatically frees GPU frame cache when closing a project.
```

### 设置 → 自动字幕

结果：仍有可见英文，属于高优先级缺口：

```text
Auto-detect
Auto-detect works well for most content. Set a language explicitly to improve accuracy for accented or mixed-language speech.
Fast, lower accuracy. Good for drafts.
Balanced for everyday use.
Good quality. Recommended for most users.
High accuracy. Better for accents.
Best quality. Ideal for Nigerian/African accents and multilingual content.
32× faster than large
16× faster than large
6× faster than large
2× faster than large
1× (baseline)
```

另外，源码中还有本地优先隐私说明、未下载模型提示、未选择模型提示等条件文案，需要一起补。

模型 ID `tiny / base / small / medium / large-v3` 建议保留，速度与质量说明改中文。

### 设置 → 关于

结果：仍有可见英文，属于中高优先级缺口：

```text
Support the Project
Free & open-source
Clypra is built with love and released for free. If it saves you time, consider supporting its development.
Tiered
Monthly
One-time
Stickers & Media Credits
Animated emojis by ... under CC BY 4.0. Vector shapes by ... under CC0 1.0.
Third-Party Licenses
Update needs attention
Retry download
Try Again
An unknown error occurred.
```

品牌名 `GitHub / Patreon / Buy Me a Coffee / Google Noto Emoji / Kenney / Tauri / React / FFmpeg` 建议保留，周围说明改中文。

### 设置 → 存储与缓存 / 诊断

状态：源码 AST 扫描显示 `CacheSettings.tsx` 有 66 条英文候选，`PreviewDiagnosticsTab.tsx` 有 48 条英文候选；但本次运行时点击脚本未稳定进入这两个页签，因此需要下一轮人工点开确认。

其中一部分可能是缓存技术字段、状态值和单位，不应全部翻译。下一轮应只处理页面标题、说明、按钮和空状态。

### 文本 tab

结果：文字效果分类直接显示分类 ID，属于高优先级结构性问题：

```text
essentials / neon / 3d / glitch / gradient / outline / cinematic / retro
minimal / grunge / metallic / handwritten / caption
```

原因：分类源数据已经有中文 `name`，但 `TextEffectGrid` 当前直接渲染分类字符串数组的 ID，没有查中文名。

这是本次扫描里最明确的“源码已中文化但 UI 未生效”问题。

### 素材库 tab

结果：占位页仍有英文：

```text
In development
Effects are in development
Apply visual effects to clips and tracks.
Video effects with live preview
Adjustable intensity and timing
Follow progress
```

### 音频 tab

结果：分类名仍是英文：

```text
music
Sound Effects
ambient
UI & Interface
```

建议对应：音乐、音效、环境声、界面音效。

### 更多菜单

结果：仍有英文：

```text
MP4, MOV, ProRes with GPU acceleration
Create Thumbnail
NEW
YouTube, Shorts, TikTok frame compositing
```

格式名和平台名建议保留，说明文案改中文。

### 传片面板

主界面结果：主体已经中文。

仍可见或条件出现的英文：

```text
Hotspot tip: Keep Mobile Data turned ON on your phone
Required for phone routing · 0 MB mobile data is consumed · 100% local Wi-Fi
Decline / Accept Transfer
Point your phone camera at the QR code.
Tap the link banner to open Clypra Web Hub in browser.
Select photos or 4K videos and tap "Send to Clypra".
Accept the transfer prompt on your laptop.
Lossless Direct Local Transfer
Recent Inbound Transfers
Scanning WiFi… / Scan Network
No LocalSend devices discovered automatically yet.
Open LocalSend on your phone, or simply scan the QR code above with your camera!
Method 3 / Laptop Host / USB Cable Tethering
Android Chrome / iPhone / iPad Safari 浏览器提示正文
View Image / Open / Image / Video / File
```

保留项：`LocalSend v2`、端口号、`~/Downloads/Clypra Transfers`、`http://192.168.x.x` 等真实路径/协议/产品名。

### 导出弹窗

结果：业务文案已基本中文，剩余主要是技术格式：

```text
720p / 1080p / 4K
H.264 / H.265 / HEVC / ProRes / ProRes 422 HQ
WebM / VP9
30 fps
CRF 23
yuv420p
```

结论：这些是导出格式技术名，默认保留。

## 四、源码全量扫描数据

扫描范围：`src/**/*.tsx`，排除测试目录。

```text
包含英文候选的 TSX 文件：127
英文候选总出现次数：1211
去重后的唯一字符串：1044
```

行数最多的文件：

| 文件 | 候选数 | 说明 |
| --- | ---: | --- |
| `TransferPanel.tsx` | 109 | 面板大，条件状态和指南多 |
| `CacheSettings.tsx` | 66 | 设置缓存页，待运行时逐项确认 |
| `bubblePresets.tsx` | 60 | 气泡模板内容，不属于 UI 外壳 |
| `SettingsModal.tsx` | 58 | 设置弹窗，实际缺口集中 |
| `CaptionsTab.tsx` | 52 | 字幕页，部分可能由词典兜底 |
| `PreviewDiagnosticsTab.tsx` | 48 | 诊断页，技术字段多 |
| `ExportDialog.tsx` | 38 | 格式名多，业务文案已基本中文 |
| `EditorLayout.tsx` | 37 | 旧布局保留文案 |
| `TransformSection.tsx` | 35 | 属性面板 |
| `AdjustmentsSection.tsx` | 30 | 调色属性 |
| `CurveEditorModal.tsx` | 26 | 曲线编辑器 |
| `VideoAdjustTab.tsx` | 23 | 视频调整 |
| `LaunchScreen.tsx` | 23 | 首页逻辑层，运行时多数已翻译 |

注意：这份源码统计不能直接当作待办数。它是“候选”，包含：

- 已被运行时词典翻译的字符串
- 旧布局和未使用组件
- 模板示例内容
- 技术单位、格式名、产品名
- JSX 属性、标题、空状态

## 五、不建议翻译的内容

以下内容建议保持原样，避免把技术信息翻坏：

1. 模板素材里的示例文字，例如气泡模板中的 `Hello / Happy / Notes`。
2. 生成字幕的示例句子，例如 `Welcome back everyone...`。
3. 视频格式、编码器、色彩空间、轨道编号、时间码。
4. 文件路径、端口、协议、IP 地址。
5. 产品名、品牌名、字体名、模型 ID。
6. 日志、测试断言、`data-testid`、SVG、代码注释。

## 六、波及面确认

### 本轮扫描

- 只读仓库源码。
- 只生成 `/tmp/english-jsx-report.json` 和 `/tmp/*.png` 截图。
- 没有新增、删除或修改仓库文件。
- 没有改 Rust、时间线、播放器、渲染、导出、项目存储。

### 当前工作区已有的历史改动

当前工作区里本来就存在此前方案的改动，不应算到本轮扫描上：

- Bcut 首页壳与编辑器布局分支。
- 预编译/清理/历史重写相关文件。
- 中文化词条与若干组件表层文案。
- 开发预览用 Web 平台适配器，涉及 `src/core/platform/`。

其中 `src/core/platform/` 是此前为了浏览器开发预览增加的适配层，不是本次扫描新增，也不是中文表层翻译的核心依赖。生产逻辑仍走原平台判断。

## 七、建议的下一轮执行边界

只做“用户看得到”的一轮，按下面顺序：

1. 文本 tab 分类：ID → 中文显示名。
2. 设置 → 编辑器页签。
3. 设置 → 自动字幕页签。
4. 设置 → 关于页签。
5. 素材库占位页与音频分类名。
6. 更多菜单。
7. 传片面板条件状态、指南和浏览器提示。
8. 最后重新点开存储缓存/诊断页签，只处理标题、说明、按钮和空状态。

不在这一轮处理：

- 旧编辑器的所有属性面板。
- Thumbnail / Creator 工具全量英文。
- 模板素材内容。
- 所有技术字段和日志。
- 任何核心引擎、时间线、渲染和导出逻辑。

## 八、验收口径

下一轮完成后，用同一套运行时扫描验收，而不是看源码英文数量：

- 首页：无可见英文。
- Bcut 编辑器主界面：只允许项目名、技术标签、产品名。
- 首页/编辑器/设置/导出/传片实际可见文案：中文。
- 打开各设置页签和传片 tab：不出现整句英文说明。
- 文本分类、音频分类、素材库占位页：中文。
- `npm run typecheck` 通过。
- 桌面与移动宽度截图不出现中文撑破布局。

