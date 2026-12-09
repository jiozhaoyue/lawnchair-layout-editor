import React from "react";
import { PROJECT } from "../config/project";
import { useI18n } from "../i18n/I18nProvider";

/**
 * 站点页脚：仓库链接、文档链接、许可证与上游衍生归属。
 *
 * 所有地址与署名取自 `PROJECT`，不在这里写死；上游未声明许可证时
 * 显式标注「上游未附带许可证文件」，不伪造任何许可。
 */
const SiteFooter: React.FC = () => {
  const { t } = useI18n();
  const { upstream } = PROJECT;

  return (
    <footer>
      <div className="footer-content container">
        <span>
          {t("footer.upstreamCredit", { name: upstream.name, author: upstream.author })}
        </span>
        <span className="footer-separator" aria-hidden="true">
          &bull;
        </span>
        <span>
          <a
            href={upstream.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            {upstream.name}
          </a>
        </span>
        <span className="footer-separator" aria-hidden="true">
          &bull;
        </span>
        <a
          href={PROJECT.repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="footer-link"
        >
          <i className="fab fa-github" aria-hidden="true"></i> {t("footer.github")}
        </a>
        <span className="footer-separator" aria-hidden="true">
          &bull;
        </span>
        <a href={PROJECT.docsUrl} target="_blank" rel="noopener noreferrer" className="footer-link">
          <i className="fas fa-book" aria-hidden="true"></i> {t("footer.docs")}
        </a>
        <span className="footer-separator" aria-hidden="true">
          &bull;
        </span>
        <span>{t("footer.runsOnDevice")}</span>
      </div>
    </footer>
  );
};

export default SiteFooter;
