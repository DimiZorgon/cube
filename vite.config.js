import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
const rootDir = fileURLToPath(new URL('.', import.meta.url))

function cubingWorkerFixPlugin() {
  return {
    name: 'cubing-worker-fix',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const normalizedId = id.replace(/\\/g, '/')
      if (!normalizedId.includes('/node_modules/cubing/')) return null

      let updated = code
      if (updated.includes('import.meta.resolve("./search-worker-entry.js")')) {
        updated =
          'import __cubingSearchWorkerUrl from "./search-worker-entry.js?worker&url";\n' +
          updated.replace(
            'import.meta.resolve("./search-worker-entry.js")',
            '__cubingSearchWorkerUrl'
          )
      }
      if (updated.includes('new URL("twsearch_wasm_bg.wasm", import.meta.url)')) {
        updated = updated.replace(
          'new URL("twsearch_wasm_bg.wasm", import.meta.url)',
          'new URL(/* @vite-ignore */ "twsearch_wasm_bg.wasm", import.meta.url)'
        )
      }
      return updated === code ? null : { code: updated, map: null }
    },
  }
}

export default defineConfig({
  plugins: [tailwindcss(), react(), cubingWorkerFixPlugin()],
  optimizeDeps: {
    exclude: ['cubing'],
  },
  worker: {
    format: 'es',
    plugins: () => [cubingWorkerFixPlugin()],
  },
  build: {
    rolldownOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        english: resolve(rootDir, 'en/index.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) {
            return 'three-vendor';
          }
        },
      },
    },
  },
  test: {
    // options de configuration de vitest
    environment: 'node',
    globals: true, // pour utiliser les fonctions expect, describe, etc. sans les importer
    include: ['**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    exclude: ['**/node_modules/**', '**/.git/**', 'e2e/**'],
  },
})
