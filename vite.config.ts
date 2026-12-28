import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Emits sw.js with the list of built files to cache on install. */
function serviceWorker(): Plugin {
  return {
    name: 'ata-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html')
      const shell = ['./', ...files, 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png']
      const source = readFileSync('src/sw.js', 'utf8')
      const version = createHash('sha256').update(source + shell.join()).digest('hex').slice(0, 10)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source.replace("'__VERSION__'", JSON.stringify(version)).replace('/* __SHELL__ */ []', JSON.stringify(shell)),
      })
    },
  }
}

// SITE_URL is the public address, such as https://example.com/ or https://name.github.io/project/.
const base = process.env.SITE_URL ? new URL(process.env.SITE_URL).pathname.replace(/\/?$/, '/') : '/'

export default defineConfig(({ isSsrBuild }) => ({
  base,
  plugins: [react(), !isSsrBuild && serviceWorker()],
  build: { copyPublicDir: !isSsrBuild, target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  // Lazy imports, listed so the dev server does not reload the page when it first meets them.
  optimizeDeps: { include: ['@cantoo/pdf-lib', 'docx', 'jszip', 'mammoth', 'pptxgenjs', 'diff', 'tesseract.js', 'read-excel-file/browser', 'write-excel-file/browser'] },
}))
