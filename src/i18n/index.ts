import en from "./locales/en";
import zhCN from "./locales/zh-CN";
import type { Dictionary } from "./types";

export type { Dictionary } from "./types";

/**
 * 界面字典索引。新增语言只需在此登记，并同步 `PROJECT.locales`。
 */
export const DICTIONARIES = {
  en,
  "zh-CN": zhCN,
} as const;

export type LocaleCode = keyof typeof DICTIONARIES;

/** 允许在文案里插值的具名参数。 */
export type InterpolationValues = Record<string, string | number>;

/**
 * 把 `{name}` 形式的占位符替换为实际值。
 * 缺失的参数保留原占位符，便于开发期发现漏传。
 */
export function interpolate(template: string, values?: InterpolationValues): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}

/** 按语言码取字典，未知语言回退到英文。 */
export function dictionaryFor(locale: string): Dictionary {
  return (DICTIONARIES as Record<string, Dictionary>)[locale] ?? en;
}
