import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(), tailwind(),
    VitePWA({
      strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', registerType: 'prompt', injectRegister: null,
      injectManifest: { globPatterns: ['**/*.{js,css,html,woff2,svg,png}'] },
      manifest: {
        id: '/', name: 'Embo Daily', short_name: 'Embo Daily', description: 'Hôm nay làm gì, việc nào trước, lúc mấy giờ.', lang: 'vi',
        start_url: '/', scope: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#1e5b3e', categories: ['productivity'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Thêm việc', url: '/?new=1', icons: [{ src: '/icon-192.png', sizes: '192x192' }] }, { name: 'Kế hoạch', url: '/plan' }],
      },
    }),
  ],
  build: { target: ['es2022', 'safari16.4'] },
  test: { include: ['tests/**/*.test.ts'] },
})
