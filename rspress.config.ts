import { defineConfig } from '@rspress/core';

export default defineConfig({
  description: 'Compare build artifacts and manage releases in Git repositories and monorepos.',
  siteOrigin: 'https://mvm.b12k.com',
  themeConfig: { socialLinks: [{ content: 'https://github.com/b12k/mvm', icon: 'github', mode: 'link' }] },
  title: 'Monorepo Versions Manager',
});
