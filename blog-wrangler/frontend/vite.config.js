import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'

export default defineConfig({
  plugins: [vue(), {
    name: 'media-visual-preview',
    generateBundle() {
      this.emitFile({ type:'asset', fileName:'visual-preview.html', source:readFileSync(new URL('./media/visual-preview.html', import.meta.url), 'utf8') })
    },
  }],
  // 开发时代理 /api → wrangler dev (localhost:8787)
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  // 构建产物到 dist/
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
})
