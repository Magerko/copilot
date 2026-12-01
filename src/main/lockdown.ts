/** With any of these Chromium hands the windows, and through them history and the microphone, to another program. */
export const DEBUG_SWITCHES = ['remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins'] as const

/** These start a foreign program in place of a child process, so it talks to the app as if it were the app's own window. */
export const LAUNCHER_SWITCHES = ['browser-subprocess-path', 'renderer-cmd-prefix', 'utility-cmd-prefix', 'gpu-launcher'] as const

export interface LockdownHost {
  getAppPath(): string
  commandLine: { hasSwitch(name: string): boolean }
}

/**
 * I look at where the code was loaded from instead of app.isPackaged, which only checks the name of the .exe: a copy
 * renamed to electron.exe would count as development.
 */
function released(host: LockdownHost): boolean {
  return host.getAppPath().endsWith('.asar')
}

/** The command-line switch a released app must not start with. */
export function forbiddenSwitch(host: LockdownHost, qa: boolean): string | null {
  if (!released(host)) return null
  return [...(qa ? [] : DEBUG_SWITCHES), ...LAUNCHER_SWITCHES].find((name) => host.commandLine.hasSwitch(name)) ?? null
}

/**
 * NODE_USE_ENV_PROXY sends Node's fetch through HTTP_PROXY, and with it the sound meant for whisper-server: to another
 * machine, past the offline mode. The proxy is already chosen by now, but NO_PROXY is read again for every request.
 */
export function bypassProxyForLoopback(env: NodeJS.ProcessEnv): void {
  const add = (set: string | undefined) => (set ? `${set},` : '') + '127.0.0.1,localhost,[::1]'
  // Node prefers no_proxy, so a list given only as NO_PROXY has to go into both. On Windows they are one variable.
  const [lower, upper] = [env.no_proxy ?? env.NO_PROXY, env.NO_PROXY ?? env.no_proxy]
  env.no_proxy = add(lower)
  env.NO_PROXY = add(upper)
}

/** electron-vite names its dev server in this variable; a released app would load any page from it, with the preload. */
export function ignoreDevServer(host: LockdownHost, env: NodeJS.ProcessEnv): void {
  if (released(host)) delete env.ELECTRON_RENDERER_URL
}

/** With this variable Node accepts any certificate, and the keys are sent to whoever answers. It is read at every connection. */
export function requireValidCertificates(host: LockdownHost, env: NodeJS.ProcessEnv): void {
  if (released(host)) delete env.NODE_TLS_REJECT_UNAUTHORIZED
}
