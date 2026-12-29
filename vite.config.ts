import { readFileSync } from 'node:fs'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { fortune } from './build/fortune.ts'

export default defineConfig({
  plugins: [
    react(), tailwind(), fortune(),
    VitePWA({
      strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', registerType: 'prompt', injectRegister: null,
      // Trình soạn Excel, Word nặng: chỉ tải khi mở tệp đầu tiên, sw.ts giữ lại để dùng khi mất mạng
      injectManifest: { globPatterns: ['**/*.{js,css,html,woff2,png,webp}'], globIgnores: ['**/{SheetEditor,DocEditor,workbook,worddoc}-*', '**/cow{,-noel}-????????.webp'] },
      manifest: {
        id: '/', name: 'Embo Daily', short_name: 'Embo Daily', description: 'Hôm nay làm gì, việc nào trước, lúc mấy giờ.', lang: 'vi',
        start_url: '/', scope: '/', display: 'standalone', background_color: '#f6f7f9', theme_color: '#27467f', categories: ['productivity'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        share_target: { action: '/share', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        shortcuts: [{ name: 'Thêm việc', url: '/?new=1', icons: [{ src: '/icon-192.png', sizes: '192x192' }] }, { name: 'Kế hoạch', url: '/plan' }],
      },
    }),
  ],
  build: { target: ['es2022', 'safari16.4'] },
  // Chạy thử với đúng các tiêu đề bảo mật của bản thật
  preview: { headers: Object.fromEntries((JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }).headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value])) },
  test: { include: ['tests/**/*.test.ts'] },
})
