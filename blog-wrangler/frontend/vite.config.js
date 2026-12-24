import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'

export default defineConfig({
  plugins: [vue(), {
    name: 'media-visual-preview',
    generateBundle() {
      this.emitFile({ type:'asset', fileName:'visual-preview.html', source:readFileSync(new URL('./media/visual-preview.html', import.meta.url), 'utf8') })
    },
  }, {
    name: 'font-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, context) {
        if (!context.bundle) return html
        const font = Object.keys(context.bundle).find(name => name.endsWith('.woff2'))
        const mascot = Object.keys(context.bundle).find(name => /(^|\/)mascot-[^/]+\.webp$/.test(name))
        if (!font) return html
        return {
          html,
          tags: [
            {
              tag: 'link',
              attrs: { rel: 'preload', href: '/' + font, as: 'font', type: 'font/woff2', crossorigin: '' },
              injectTo: 'head',
            },
            ...(mascot ? [{
              tag: 'link',
              attrs: { rel: 'preload', href: '/' + mascot, as: 'image', type: 'image/webp' },
              injectTo: 'head',
            }] : []),
          ],
        }
      },
    },
  }, {
    name: 'game-artwork-manifest',
    generateBundle(_options, bundle) {
      const catalog=JSON.parse(readFileSync(new URL('./media/catalog.json',import.meta.url),'utf8'))
      const images=Object.fromEntries(Object.entries(catalog.images).map(([role,name])=>{
        if(/^https:\/\//.test(name)) return [role,name]
        const asset=Object.values(bundle).find(item=>item.type==='asset' && item.name?.split('/').pop()===name)
        if(!asset) throw new Error('Missing game artwork: '+name)
        return [role,'/'+asset.fileName]
      }))
      const entry=Object.values(bundle).find(item=>item.type==='chunk' && item.isEntry)
      this.emitFile({type:'asset',fileName:'game-media.json',source:JSON.stringify({version:entry.fileName,images})})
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
