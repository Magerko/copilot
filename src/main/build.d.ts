/** Set by electron.vite.config.ts: true only in a build made with `--mode qa`. */
declare const __COPILOT_QA__: boolean

/** pdfjs ships no types for it; I only hand it to pdfjs itself. */
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs'
