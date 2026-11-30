const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const buildLoopback = require('./build-loopback.cjs')

/** A QA build keeps the debugging port open, so I never let it into the folder releases are published from. */
function checkQa(bundle, config) {
  const qa = bundle.includes('copilot-qa-build')
  if (qa !== !!config.extraMetadata?.qa) {
    throw new Error(qa ? 'out/ holds a QA build: run "npm run dist" to package a release' : 'out/ holds a release build: run "npm run dist:qa"')
  }
}

module.exports = (context) => {
  checkQa(readFileSync(join(__dirname, '..', 'out', 'main', 'index.js'), 'utf8'), context.packager.config)
  buildLoopback()
}
module.exports.checkQa = checkQa
