import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

const e2e = process.env.TABULA_E2E === '1';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  manifest: {
    name: 'Tabula',
    // Screenshot access is optional and asked for on first use; the e2e build grants it
    // up front because Playwright cannot answer Chrome's permission prompt.
    permissions: ['storage', 'unlimitedStorage', ...(e2e ? ['scripting'] : [])],
    optional_permissions: e2e ? [] : ['scripting'],
    host_permissions: e2e ? ['<all_urls>'] : [],
    optional_host_permissions: e2e ? [] : ['<all_urls>'],
  },
  vite: () => ({
    plugins: [tailwindcss()],
    build: { modulePreload: { polyfill: false } },
  }),
});
