import { defineConfig } from 'vite'
import { env } from 'node:process'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => {
  const preview = env.VERCEL_ENV === 'preview'
  const local = command === 'serve'
  if (preview && (!env.PREVIEW_API_URL || env.PREVIEW_API_URL === env.VITE_BASE_URL)) {
    throw new Error('Preview requires a dedicated PREVIEW_API_URL')
  }
  const base = local ? 'http://127.0.0.1:5000' : env.PREVIEW_API_URL
  return {
    server: { host: '127.0.0.1', strictPort: true },
    define: local || preview ? { 'import.meta.env.VITE_BASE_URL': JSON.stringify(base) } : {},
    plugins: [react(), tailwindcss()],
  }
})
