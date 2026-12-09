import React from "react";
import { PROJECT } from "../config/project";
import { useI18n } from "../i18n/I18nProvider";
import LanguageSwitcher from "./LanguageSwitcher";

/**
 * 站点页头：产品名与语言切换。全部文案与仓库信息取自配置与 i18n，
 * 组件内不含任何硬编码字符串。
 */
const SiteHeader: React.FC = () => {
  const { t } = useI18n();

  return (
    <header>
      <div className="container site-header-inner">
        <h1 className="site-title">
          <a href={PROJECT.repoUrl} target="_blank" rel="noopener noreferrer" className="site-title-link">
            {t("app.title")}
          </a>
        </h1>
        <LanguageSwitcher />
      </div>
    </header>
  );
};

export default SiteHeader;
