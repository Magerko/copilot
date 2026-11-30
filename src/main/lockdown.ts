/** With any of these Chromium hands the windows, and through them history and the microphone, to another program. */
export const DEBUG_SWITCHES = ['remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins'] as const

export interface LockdownHost {
  getAppPath(): string
  commandLine: { hasSwitch(name: string): boolean }
}

/**
 * The command-line switch a released app must not start with. I look at where the code was loaded from instead of
 * app.isPackaged, which only checks the name of the .exe: a copy renamed to electron.exe would count as development.
 */
export function forbiddenSwitch(host: LockdownHost): string | null {
  if (!host.getAppPath().endsWith('.asar')) return null
  return DEBUG_SWITCHES.find((name) => host.commandLine.hasSwitch(name)) ?? null
}
