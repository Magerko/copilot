const { mkdirSync, readdirSync, writeFileSync } = require('node:fs')
const { dirname, join } = require('node:path')

/** What the NSIS installer adds to the packaged folder by itself. */
const ADDED = ['resources\\elevate.exe', 'Uninstall Copilot.exe']

function installedFiles(appOutDir) {
  return readdirSync(appOutDir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(appOutDir.length + 1).replaceAll('/', '\\'))
}

/** The list resources/installer.nsh deletes by; the uninstaller goes last, so a failed removal can be repeated. */
function manifest(packaged) {
  const files = [...new Set([...packaged, ...ADDED])].sort((a, b) => ADDED.indexOf(a) - ADDED.indexOf(b) || (a < b ? -1 : 1))
  const dirs = new Set()
  for (const f of files) for (let d = f; (d = d.slice(0, Math.max(0, d.lastIndexOf('\\')))); ) dirs.add(d)
  const shallow = [...dirs].sort()
  const top = [...new Set(files.map((f) => f.split('\\')[0]))].sort()
  const macro = (name, list) =>
    [`!macro ${name} DO`, ...list.map((v) => `  !insertmacro \${DO} "${v.replaceAll('$', '$$$$')}"`), '!macroend'].join('\n')
  return (
    [macro('copilotFiles', files), macro('copilotDirs', shallow), macro('copilotDirsDeepFirst', [...shallow].reverse()), macro('copilotTopNames', top)].join('\n\n') +
    '\n'
  )
}

module.exports = (context) => {
  if (context.electronPlatformName !== 'win32') return
  const out = join(__dirname, '..', 'resources', 'bin', 'installed-files.nsh')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, manifest(installedFiles(context.appOutDir)))
}
module.exports.manifest = manifest
module.exports.installedFiles = installedFiles
