import { defineConfig } from 'vitepress';

export default defineConfig({
  base: '/lawnchair-layout-editor/',
  cleanUrls: true,
  ignoreDeadLinks: true,
  srcExclude: ['audit/**'],
  rewrites: {
    'index.en.md': 'en/index.md',
  },
  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      title: 'lawnchair-layout-editor',
      description: '浏览器内 Lawnchair 桌面布局可视化编辑器',
      themeConfig: {
        nav: [
          { text: '首页', link: '/' },
          { text: '架构', link: '/architecture' }, { text: '导出部署', link: '/export-and-deploy' },
          { text: 'GitHub', link: 'https://github.com/jiozhaoyue/lawnchair-layout-editor' },
        ],
      },
    },
    en: {
      label: 'English',
      lang: 'en-US',
      title: 'lawnchair-layout-editor',
      description: 'In-Browser Visual Lawnchair Layout Editor',
      themeConfig: {
        nav: [
          { text: 'Home', link: '/en/' },
          { text: 'GitHub', link: 'https://github.com/jiozhaoyue/lawnchair-layout-editor' },
        ],
      },
    },
  },
  themeConfig: {
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/jiozhaoyue/lawnchair-layout-editor' }],
  },
});
