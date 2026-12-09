/**
 * 字典键结构类型 —— 由英文基准字典推导，供各语言字典做 `satisfies` 校验。
 *
 * 单独放在这里是为了避免 `locales/zh-CN.ts` 与 `i18n/index.ts` 循环引用。
 */
import type en from "./locales/en";

type Widen<T> = {
  [K in keyof T]: T[K] extends string ? string : Widen<T[K]>;
};

/** 任意语言字典必须满足的键结构。 */
export type Dictionary = Widen<typeof en>;
