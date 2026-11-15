import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "./catalogs";

const resources = {
  en: { translation: catalogs.en },
  ru: { translation: catalogs.ru },
  es: { translation: catalogs.es },
  ja: { translation: catalogs.ja },
  de: { translation: catalogs.de },
  fr: { translation: catalogs.fr },
  ko: { translation: catalogs.ko },
  "zh-CN": { translation: catalogs["zh-CN"] },
  "zh-TW": { translation: catalogs["zh-TW"] },
};

export const STORAGE_KEY = "clypra.language";

export function getInitialLanguage(): string {
  // UI 表层统一使用简体中文；忽略浏览器语言与历史语言偏好。
  return "zh-CN";
}

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: getInitialLanguage(),
    fallbackLng: "en",
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false,
    },
  });
}

export default i18n;
