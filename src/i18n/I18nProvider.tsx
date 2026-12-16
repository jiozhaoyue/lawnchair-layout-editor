import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { PROJECT } from "../config/project";
import { DICTIONARIES, dictionaryFor, interpolate, type InterpolationValues } from "./index";

/**
 * 把嵌套字典类型扁平化成 `a.b.c` 形式的键联合。
 * 这样 `t()` 的入参在编译期就能校验，拼错键直接报错。
 */
type FlattenKeys<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : FlattenKeys<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = FlattenKeys<typeof DICTIONARIES.en>;

/** 按点路径从字典取值。 */
function lookup(dict: unknown, path: string): string | undefined {
  let cursor: unknown = dict;
  for (const part of path.split(".")) {
    if (typeof cursor !== "object" || cursor === null) return undefined;
    cursor = (cursor as Record<string, unknown>)[part];
  }
  return typeof cursor === "string" ? cursor : undefined;
}

export interface I18nContextValue {
  /** 当前生效的语言码 */
  locale: string;
  /** 切换语言并持久化 */
  setLocale: (locale: string) => void;
  /** 取文案，支持 `{name}` 插值 */
  t: (key: MessageKey, values?: InterpolationValues) => string;
  /** 可选语言列表 */
  locales: { code: string; label: string }[];
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

/** 读 localStorage 里记住的语言，不存在则跟随浏览器，最后回退默认值。 */
function readInitialLocale(): string {
  try {
    const stored = window.localStorage.getItem(PROJECT.localeStorageKey);
    if (stored && stored in DICTIONARIES) return stored;
  } catch {
    // 隐私模式下 localStorage 可能抛错，忽略并继续探测
  }
  const candidates = [
    ...(typeof navigator !== "undefined" ? navigator.languages ?? [] : []),
    typeof navigator !== "undefined" ? navigator.language : "",
  ].filter(Boolean);
  for (const tag of candidates) {
    const exact = tag.toLowerCase();
    for (const code of Object.keys(DICTIONARIES)) {
      if (code.toLowerCase() === exact) return code;
    }
    const base = exact.split("-")[0];
    for (const code of Object.keys(DICTIONARIES)) {
      if (code.toLowerCase().split("-")[0] === base) return code;
    }
  }
  return PROJECT.defaultLocale;
}

export const I18nProvider: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<string>(() => readInitialLocale());

  const setLocale = useCallback((next: string) => {
    const resolved = next in DICTIONARIES ? next : PROJECT.defaultLocale;
    setLocaleState(resolved);
    try {
      window.localStorage.setItem(PROJECT.localeStorageKey, resolved);
    } catch {
      // 存不下也不影响本次会话
    }
  }, []);

  // 同步 <html lang>，让读屏器与浏览器翻译拿到正确语言
  useEffect(() => {
    document.documentElement.setAttribute("lang", locale);
  }, [locale]);

  const dict = useMemo(() => dictionaryFor(locale), [locale]);

  const t = useCallback(
    (key: MessageKey, values?: InterpolationValues): string => {
      const text = lookup(dict, key) ?? lookup(DICTIONARIES.en, key) ?? key;
      return interpolate(text, values);
    },
    [dict],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t, locales: PROJECT.locales }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

/**
 * 无 Provider 环境的回退值（如单元测试里 `renderToStaticMarkup` 单独渲染组件）。
 * 使用英文基准字典，行为与 Provider 内的默认语言一致。
 */
const FALLBACK_CONTEXT: I18nContextValue = {
  locale: PROJECT.defaultLocale,
  setLocale: () => undefined,
  t: (key, values) => interpolate(lookup(DICTIONARIES.en, key) ?? key, values),
  locales: PROJECT.locales,
};

/** 取当前语言的文案与切换能力。必须在 `I18nProvider` 内使用。 */
export function useI18n(): I18nContextValue {
  return useContext(I18nContext) ?? FALLBACK_CONTEXT;
}
