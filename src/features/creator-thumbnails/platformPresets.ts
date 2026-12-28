import type { ThumbnailPlatformPreset } from "@/types";

export const PLATFORM_PRESETS: ThumbnailPlatformPreset[] = [
  {
    kind: "bilibili",
    label: "哔哩哔哩",
    width: 1920,
    height: 1080,
    aspectRatioLabel: "16:9",
  },
  {
    kind: "youtube",
    label: "YouTube 横屏",
    width: 1280,
    height: 720,
    aspectRatioLabel: "16:9",
  },
  {
    kind: "shorts",
    label: "YouTube 竖屏",
    width: 1080,
    height: 1920,
    aspectRatioLabel: "9:16",
  },
  {
    kind: "tiktok",
    label: "TikTok 竖屏",
    width: 1080,
    height: 1920,
    aspectRatioLabel: "9:16",
  },
  {
    kind: "instagram",
    label: "Instagram 方图",
    width: 1080,
    height: 1080,
    aspectRatioLabel: "1:1",
  },
  {
    kind: "custom",
    label: "高清横屏",
    width: 1920,
    height: 1080,
    aspectRatioLabel: "16:9",
  },
];
