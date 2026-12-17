import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' keeps the build portable: it works from any folder or sub-path.
export default defineConfig({
  // VS Code terminals may start in "c:\\" while Node resolves "C:\\"; Vitest needs one spelling.
  root: fs.realpathSync.native(import.meta.dirname),
  base: './',
  plugins: [react(), tailwindcss()],
  // Flags stay separate files: inlined, all 500+ would sit in the stylesheet and slow down every page.
  build: { assetsInlineLimit: (file) => (file.includes('flag-icons') ? false : undefined) },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
