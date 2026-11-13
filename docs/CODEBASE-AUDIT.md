# Clypra 本地仓库代码量评估与前端改造路径

> 记录时间：2026-11-13  
> 状态：v1.6.2 基线已编译通过，应用已启动验证；本文用于前端“套皮”改造前评估。

## 一、总体代码量

统计范围：`src/`（前端源码）、`crates/` 与 `src-tauri/src`（Rust），
不含 `node_modules`、`target`、`vendor`、锁文件和生成产物。

| 部分 | 行数 | 说明 |
| --- | ---: | --- |
| 前端 TS/TSX/CSS | 295,744 | 其中测试约 103,400 |
| 前端非测试代码 | 约 192,000 | 去掉 `__tests__` 后的实现 |
| Rust（src-tauri + crates） | 85,157 | `src-tauri/src` 81,639，crates 3,518 |
| 源文件总数 | 约 1,400 | TSX 249、TS 875、测试文件 448 |

前端目录拆分（TS/TSX，含测试）：

| 目录 | 行数 |
| --- | ---: |
| components | 93,238 |
| core | 77,106 |
| lib | 49,926 |
| features | 26,012 |
| store | 14,400 |
| hooks | 9,185 |
| services | 9,868 |
| workers | 2,629 |
| i18n | 5,633 |
| types | 3,943 |
| index.css | 1,179 |

components 中：

- 非测试组件代码：66,806 行
- 组件测试代码：26,432 行

## 二、前端技术栈与主题现状

- React 19 + TypeScript + Vite 7 + Tailwind 4
- 组件体系：shadcn/radix + class-variance-authority + lucide-react
- 样式入口：[`src/index.css`](../src/index.css)（约 1,179 行）
- 主题入口：[`src/store/themeRegistry.ts`](../src/store/themeRegistry.ts)
- 已有 9 套主题（dark/midnight/ocean 等），约 275 行主题变量
- 布局结构已是视频编辑器常见形态：顶部工具条、左侧素材、中央预览、右侧属性、底部时间线

## 三、改“套皮”的有利条件

1. 主题变量集中，换色换字体可以不动业务代码
2. 布局天然接近 CapCut 结构，不需要推翻再搭
3. UI 与 `core/`、`lib/`、`workers/`、Rust 分层清楚，视觉改造可以完全不碰核心逻辑
4. UI primitives 已抽象出 Button/Modal/Tooltip/Slider 等，改一套基础组件即可扩散全站

## 四、风险与硬骨头

| 项 | 数量 | 影响 |
| --- | ---: | --- |
| `className` 使用量 | 4,459 | 样式分散在组件里，全量换肤工作量大 |
| 任意 Tailwind 颜色 | 1,099 | 不经过主题变量，需要逐个迁移 |
| 唯一 hex 色值（非测试） | 685 | 像素级复刻前必须清理 |
| inline style | 337 | 部分布局是运行时计算的，改皮肤要保留逻辑 |
| 测试文件 | 448（10.3 万行） | 改 label/role/DOM 结构会连锁破坏测试 |
| 语言目录 | 9 种 | 改可见文案要同步 i18n |

大文件集中点（改壳主要战场）：

| 文件 | 行数 |
| --- | ---: |
| `src/components/screens/LaunchScreen.tsx` | 1,350 |
| `src/App.tsx` | 1,334 |
| `src/components/editor/timeline/Timeline.tsx` | 1,131 |
| `src/components/editor/EditorLayout.tsx` | 959 |
| `src/components/editor/properties/core/PropertiesPanel.tsx` | 467 |
| `src/components/editor/TopBar.tsx` | 259 |

## 五、难易判断

- 全局换色、字体、圆角、按钮风格：**容易**，主要改主题 token + UI primitives
- CapCut 风格布局密度、顶栏、素材栏、属性面板、时间线视觉：**中等**，
  集中在 6~8 个壳组件
- 像素级复刻全部面板与交互：**中等偏难**，按周迭代，不建议一次性重写

## 六、推荐改造顺序

1. 新增一套 CapCut 风格主题并写入 `themeRegistry.ts` + `index.css`
2. 重做 UI primitives（Button/Tooltip/Modal/Slider/PropertyControl）
3. 改壳：`LaunchScreen.tsx`、`EditorLayout.tsx`、`TopBar.tsx`、
   `sidebar/Sidebar.tsx`、`timeline/Timeline.tsx`、`properties/core/PropertiesPanel.tsx`
4. 清理硬编码颜色与任意 Tailwind 色值
5. 像素级校准，保留组件语义与测试用的 label/role，避免 448 个测试大面积崩

代码库不需要重写。核心逻辑、时间线数据模型、原生渲染层全部保留，
前端套皮只动 `components`、`index.css`、`themeRegistry.ts`、`i18n`。
