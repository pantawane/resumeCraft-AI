import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  server: { host: '127.0.0.1', strictPort: true },
  define: process.env.NODE_ENV === 'development'
    ? { 'import.meta.env.VITE_BASE_URL': JSON.stringify('http://127.0.0.1:5000') }
    : {},
  plugins: [react(), tailwindcss()],
})
