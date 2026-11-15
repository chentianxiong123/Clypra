# 像素级比对方法（Mock 与真实页面）

> 2026-11-16 成功跑通。用途：把静态 Mock（`docs/mockups/bcut-layout-draft.html`）
> 与真实 Vite 工作台（`?demo=1`）拉到同一 1920x1080 画布，逐按钮、逐区块对拍。

## 一、工具链

- Playwright：无头浏览器截图、注入 localStorage 种子工程、读 DOM rect
- ImageMagick：`convert` / `compare`，算 AE / RMSE、裁区域、拼对比图
- chafa：把截图渲染成终端字符画，肉眼检查图标形状和槽位

这两步前置依赖：

```bash
npm run dev -- --port 5199 --strictPort
python3 -m http.server 4173 -d docs/mockups
```

## 二、为什么不能只看整图 AE

整页 AE/RMSE 会被预览区、左右栏的真内容主导；两个页面内容不同时，
整图数字永远不低。真正决定“套皮是否到位”的是：

1. 骨架坐标：工具栏、标尺、V1 行、底栏的 `x/y/w/h`
2. 组件按钮坐标：每个按钮的 `getBoundingClientRect()`
3. 同一 x 槽位上有没有“看起来对应的图标”

所以结论线是：先对 DOM 坐标，再对区域像素，最后字符画确认形状。

## 三、标准流程

### 1. 截图两个页面

```bash
node docs/pixel-compare/capture-both.mjs
```

脚本会同时打开：

- `http://127.0.0.1:4173/bcut-layout-draft.html`，设置 `data-layout=bcut`
- `http://127.0.0.1:5199/?demo=1`，先往 localStorage 注入“1 条视频轨 + 1 个图片片段”
  的种子工程，再点击草稿进入真实工作台

输出 `/tmp/pixel-compare/mock.png`、`/tmp/pixel-compare/demo.png`，
以及 demo 骨架坐标 `demo-struct.json`。

### 2. 按钮坐标对拍

```bash
node docs/pixel-compare/inventory-buttons.mjs
```

输出两份 JSON：mock 的 `.toolbar-icon` / `.zoom-action` / `.track-action` /
`.track-collapse`，demo 的 `.bcut-shell-tool-btn` / `.bcut-shell-zoom-range` /
`.bcut-shell-track-btn` / `.bcut-shell-track-collapse`。按 `y/x` 排序后逐行对齐，
坐标一致才算过。

### 3. 区域像素差

```bash
compare -metric AE -highlight-color '#ff3b6b' -lowlight-color '#111217' \
  /tmp/pixel-compare/mock.png /tmp/pixel-compare/demo.png diff.png
```

区域裁剪示例：

```bash
convert mock.png -crop 1920x34+0+518 +repage mock-toolbar.png
convert demo.png -crop 1920x34+0+518 +repage demo-toolbar.png
convert mock-toolbar.png demo-toolbar.png -append toolbar-stack.png
```

只对比时间线壳层（`y=517 h=563`）、工具栏（`y=518 h=34`）、V1 行
（`y=791 h=65`）、底栏（`y=1056 h=24`）。

### 4. 字符画确认形状

```bash
chafa --format=symbols --colors=16 --size=100x12 toolbar-stack.png
```

字符画能看到每个槽位是否有图标，避免“坐标对了但按钮是空的”。

## 四、这次踩到的关键坑

1. `data-timeline-interactive="true"` 不能当作工具栏唯一选择器，它同时挂在
   clip、播放头、过渡指示器上；旧规则把 clip 压成 31px。后来新增
   `data-timeline-toolbar="true"` 只命中工具栏。
2. 元素截图对 `visibility:hidden` 的真实工具栏会超时。诊断脚本只能截
   `.bcut-shell-toolbar` 这类可见元素。
3. 区域裁剪坐标会随 CSS 变化失效，改完一行高必须重新量 DOM，不能沿用旧 crop。
4. 轨控按钮坐标要算 border：mock 是“1px 边框 + 20px 内容起点”，直接抄 21px
   会差 1px。
5. 百分比栅格（mock）和固定像素（真实组件）不要硬比绝对值；先比“是否有一行、
   是否同高、按钮是否在同一 x 槽位”。

## 五、本次成功坐标基线

工具栏 `y=526 h=18`：选择/分割 `29/52`，撤销 `101`，重做 `131`，分割 `182`，
定格 `212`，倒放 `242`，镜像 `272`，标记 `302`；中心语音转文字 `895/919`；
右侧磁吸 `1520`、吸附 `1546`、主轨联动 `1572`、预览线 `1598`、自适应 `1624`、
缩小 `1667`、滑杆 `1693/126`、放大 `1827`、百分比 `1853`。

V1 轨控 `y=791 h=65`：五键 `x=18/43/68/93/118`、`y=812`、`20x22`；
折叠把手 `x=148`、`y=805`、`17x36`。

详细结论见 [UI-LAYOUT-COMPARISON.md](UI-LAYOUT-COMPARISON.md) 第十节，
对比图在 [mockups](mockups/toolbar-compare-2026-11-16.png)。
