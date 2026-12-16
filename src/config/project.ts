/**
 * 项目元信息唯一真源 —— 仓库、站点、上游归属、支持的后端格式。
 *
 * 全部界面文案与页脚链接从这里取值，禁止在组件内硬编码仓库地址、
 * 作者名或产品名。改仓库只需改本文件。
 */

export interface UpstreamCredit {
  /** 上游项目名，用于衍生作品归属声明 */
  name: string;
  /** 上游作者署名 */
  author: string;
  /** 上游仓库完整地址 */
  repoUrl: string;
  /** 上游作者站点 */
  authorUrl: string;
  /** 上游是否带许可证；false 表示上游未声明任何许可 */
  hasLicense: boolean;
}

export interface ProjectMeta {
  /** 包名（package.json name 与之保持一致） */
  slug: string;
  /** 展示用产品名 */
  displayName: string;
  /** 一句话定位，用于 title 与页脚 */
  tagline: string;
  /** 本项目仓库地址 */
  repoUrl: string;
  /** 本项目 issue 地址 */
  issuesUrl: string;
  /** 本项目文档地址 */
  docsUrl: string;
  /** 本项目许可证标识，用于页脚与 README */
  licenseId: string;
  /** 上游衍生来源 */
  upstream: UpstreamCredit;
  /** 支持的导入扩展名到格式说明的映射 */
  importFormats: Record<string, string>;
  /** 启动时自动加载的 Lawnchair 数据库标识，对应 public/launcher_<值>.db */
  defaultLawnchairDbGrid: string;
  /** 无 Lawnchair 库时的回退示例备份 */
  fallbackSamplePath: string;
  /** 界面语言选项 */
  locales: { code: string; label: string }[];
  /** 默认界面语言 */
  defaultLocale: string;
  /** 记住语言选择的 localStorage 键 */
  localeStorageKey: string;
}

export const PROJECT: ProjectMeta = {
  slug: "lawnchair-layout-editor",
  displayName: "Lawnchair Layout Editor",
  tagline:
    "Open, edit, and convert Lawnchair launcher databases and Nova Launcher / Samsung Home Up backups locally in your browser.",
  repoUrl: "https://github.com/jiozhaoyue/lawnchair-layout-editor",
  issuesUrl: "https://github.com/jiozhaoyue/lawnchair-layout-editor/issues",
  docsUrl: "https://github.com/jiozhaoyue/lawnchair-layout-editor/tree/main/docs",
  licenseId: "LicenseRef-Proprietary",
  upstream: {
    name: "novalaunchereditor",
    author: "Sam Leatherdale",
    repoUrl: "https://github.com/SamLeatherdale/novalaunchereditor",
    authorUrl: "https://samleatherdale.com",
    hasLicense: false,
  },
  importFormats: {
    novabackup: "Nova Launcher",
    lawnchairbackup: "Lawnchair 15/16 backup",
    zip: "Nova Launcher / Microsoft Launcher",
    db: "Lawnchair database",
    exml: "Samsung Home Up",
    xml: "Samsung Home Up",
    json: "Launcher Layout Studio",
  },
  defaultLawnchairDbGrid: "6_4_4",
  fallbackSamplePath: "/sample/sample.novabackup",
  locales: [
    { code: "zh-CN", label: "简体中文" },
    { code: "en", label: "English" },
  ],
  defaultLocale: "zh-CN",
  localeStorageKey: "lawnchair-layout-editor.locale",
};
