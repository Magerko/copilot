import { t } from '@shared/i18n'
import { MAC_SCREEN_HINT, type MediaAccessReport, type PrivacyPane } from '@shared/media'
import { desktopCapturer, shell, systemPreferences } from 'electron'

const PANES: Record<PrivacyPane, string> = {
  microphone: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
  screen: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'
}

const isMac = () => process.platform === 'darwin'

export function mediaAccess(): MediaAccessReport {
  if (!isMac()) return { gated: false, microphone: 'granted', screen: 'granted' }
  return {
    gated: true,
    microphone: systemPreferences.getMediaAccessStatus('microphone'),
    // Electron never answers «not-determined» here: before the first request it is «denied» already.
    screen: systemPreferences.getMediaAccessStatus('screen')
  }
}

/** macOS shows the microphone prompt only once; later calls just report the stored answer. */
export async function ensureMicrophone(): Promise<boolean> {
  if (!isMac() || systemPreferences.getMediaAccessStatus('microphone') === 'granted') return true
  return systemPreferences.askForMediaAccess('microphone').catch(() => false)
}

/**
 * desktopCapturer.getSources; on a Mac without the permission it fails, returns nothing or never answers, and all of
 * that becomes one error that says what to switch on. The first call also makes macOS show its own prompt.
 */
export async function screenSources(options: Electron.SourcesOptions, timeoutMs = 10_000): Promise<Electron.DesktopCapturerSource[]> {
  if (!isMac()) return desktopCapturer.getSources(options)
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('getSources timed out')), timeoutMs)
  })
  try {
    const sources = await Promise.race([desktopCapturer.getSources(options), late])
    if (sources.length) return sources
    throw new Error('no screens')
  } catch (e) {
    throw mediaAccess().screen === 'granted' ? e : new Error(t(MAC_SCREEN_HINT))
  } finally {
    clearTimeout(timer)
  }
}

export async function openPrivacyPane(kind: PrivacyPane): Promise<void> {
  if (!isMac() || !Object.hasOwn(PANES, kind)) return
  // Until it has asked once, the app is not in the list the user is about to see.
  if (kind === 'screen') await screenSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }, 3000).catch(() => {})
  else await ensureMicrophone()
  await shell.openExternal(PANES[kind])
}
