import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const alias = { '@shared': resolve(__dirname, 'src/shared') }

// Acceptance tests drive a packaged app through the debugging port, so `--mode qa` builds one that still has it. It is
// decided here and not when the app starts; scripts/before-pack.cjs finds the banner and keeps such a build out of release/.
export default defineConfig(({ mode }) => {
  const qa = mode === 'qa'
  return {
    main: {
      resolve: { alias },
      define: { __COPILOT_QA__: JSON.stringify(qa) },
      build: {
        externalizeDeps: true,
        rollupOptions: {
          external: ['node:sqlite'],
          input: { index: resolve(__dirname, 'src/main/index.ts'), 'import-process': resolve(__dirname, 'src/main/context/import-process.ts') },
          output: qa ? { banner: '/* copilot-qa-build */' } : {}
        }
      }
    },
    preload: {
      resolve: { alias },
      build: { externalizeDeps: true }
    },
    renderer: {
      root: 'src/renderer',
      resolve: { alias },
      plugins: [react()],
      build: {
        rollupOptions: {
          input: {
            index: resolve(__dirname, 'src/renderer/index.html'),
            overlay: resolve(__dirname, 'src/renderer/overlay.html'),
            picker: resolve(__dirname, 'src/renderer/picker.html')
          }
        }
      }
    }
  }
})
