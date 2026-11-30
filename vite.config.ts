import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  build:
    mode === 'demo'
      ? { outDir: 'dist-demo' }
      : {
          lib: {
            entry: fileURLToPath(new URL('./src/bundle.ts', import.meta.url)),
            formats: ['es'],
            fileName: 'calendar',
            cssFileName: 'calendar',
          },
          rolldownOptions: {
            external: /^(react|react-dom|@ui-sdk\/core|@ui-sdk\/react)(\/|$)/,
          },
        },
}));
