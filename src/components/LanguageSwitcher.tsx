import React from "react";
import { useI18n } from "../i18n/I18nProvider";

/**
 * 语言切换下拉。选项来自 `PROJECT.locales`，选择结果持久化到 localStorage
 * 并同步 `<html lang>`，无需硬编码任何语言列表。
 */
const LanguageSwitcher: React.FC = () => {
  const { locale, setLocale, locales, t } = useI18n();

  return (
    <label className="language-switcher">
      <i className="fas fa-language" aria-hidden="true" />
      <span className="visually-hidden">{t("app.language")}</span>
      <select
        className="form-select form-select-sm language-switcher-select"
        aria-label={t("app.language")}
        value={locale}
        onChange={(event) => setLocale(event.target.value)}
      >
        {locales.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
};

export default LanguageSwitcher;
