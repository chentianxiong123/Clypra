/**
 * Single source of truth for text effect categories.
 * Used in the effect catalog panel, API queries, and any
 * other place that needs to enumerate or validate a text effect category.
 *
 * Must stay in sync with clypra-studio and clypra-api TEXT_EFFECT_CATEGORIES.
 */

export const TEXT_EFFECT_CATEGORY_IDS = [
  "essentials",
  "neon",
  "3d",
  "glitch",
  "gradient",
  "outline",
  "cinematic",
  "retro",
  "minimal",
  "grunge",
  "metallic",
  "handwritten",
  "caption",
] as const;

export type TextEffectCategoryId = (typeof TEXT_EFFECT_CATEGORY_IDS)[number];

export const TEXT_EFFECT_CATEGORY_OPTIONS: ReadonlyArray<{
  id: TextEffectCategoryId;
  name: string;
  description: string;
}> = [
  {
    id: "caption",
    name: "字幕",
    description: "高对比、易读的字幕排版，包含描边、胶囊底和阴影",
  },
  {
    id: "essentials",
    name: "基础",
    description: "干净百搭的基础样式，适合作为创作起点",
  },
  {
    id: "neon",
    name: "霓虹",
    description: "发光电子文字，创作者常用风格",
  },
  {
    id: "3d",
    name: "3D",
    description: "深度、立体与透视，适合封面和缩略图",
  },
  {
    id: "glitch",
    name: "故障",
    description: "VHS 与数字失真，带复古未来感",
  },
  {
    id: "gradient",
    name: "渐变",
    description: "平滑多彩填充，适配各类内容",
  },
  {
    id: "outline",
    name: "描边",
    description: "清晰描边，适合字幕、下三分之一标题和片头",
  },
  {
    id: "cinematic",
    name: "电影感",
    description: "电影级标题质感与戏剧化光效",
  },
  {
    id: "retro",
    name: "复古",
    description: "怀旧复古的老派字体风格",
  },
  {
    id: "minimal",
    name: "极简",
    description: "克制留白的排版构图",
  },
  {
    id: "grunge",
    name: "做旧",
    description: "带纹理与风化感的原始有机质感",
  },
  {
    id: "metallic",
    name: "金属",
    description: "黄金、铬合金与拉丝金属表面",
  },
  {
    id: "handwritten",
    name: "手写",
    description: "毛笔字与手工书写效果",
  },
];

/** Flat array of just the string IDs — useful for API calls and dropdowns */
export const TEXT_EFFECT_CATEGORIES = TEXT_EFFECT_CATEGORY_IDS;
