const { build } = require('../package.json')

// The same package as a release except for the debugging port, under names nobody can publish by mistake.
module.exports = {
  ...build,
  extraMetadata: { qa: true },
  directories: { ...build.directories, output: 'release-qa' },
  nsis: { ...build.nsis, artifactName: 'Copilot-QA-${version}.${ext}' },
  dmg: { ...build.dmg, artifactName: 'Copilot-QA-${version}-${arch}.${ext}' }
}
