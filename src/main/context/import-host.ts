import { app, utilityProcess } from 'electron'
import { join } from 'node:path'
import type { ExtractJob, ExtractResult } from './extract'
import { extractIsolated } from './isolate'

function memoryMb(pid: number): number | null {
  const m = app.getAppMetrics().find((p) => p.pid === pid)?.memory
  return m ? Math.max(m.workingSetSize, m.privateBytes ?? 0) / 1024 : null
}

export function extractInProcess(job: ExtractJob): Promise<ExtractResult> {
  return extractIsolated(job, {
    start: () =>
      utilityProcess.fork(join(__dirname, 'import-process.js'), [], {
        serviceName: 'Copilot document import',
        stdio: 'ignore',
        execArgv: ['--max-old-space-size=768']
      }),
    memoryMb,
    timeoutMs: 60_000,
    // The heap limit does not count the buffers PDF streams and zip entries are unpacked into.
    limitMb: 1024,
    forceKill: (pid) => {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // it has left in the meantime
      }
    }
  })
}
