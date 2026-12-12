import { defineConfig } from 'vite'

export default defineConfig({
  build: { rollupOptions: { input: 'batteries/index.html' } },
  esbuild: { jsx: 'automatic' },
  envDir: false,
})
