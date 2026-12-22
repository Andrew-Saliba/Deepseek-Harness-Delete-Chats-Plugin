import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { checkRelease, packedByManifest } from '../scripts/check-release.mjs'

test('public release manifest selects runtime resources only and passes privacy hygiene', async () => {
  const result = await checkRelease()
  assert.equal(result.name, 'dsh-delete-chats')
  assert.match(result.version, /^0\.1\.\d+/)
  assert.equal(result.packedFiles, 14)
})

test('package allowlist rules do not accidentally include development files', () => {
  const rules = ['index.js', 'lib', 'locale/*.json', 'docs', 'README.md']
  assert.equal(packedByManifest('index.js', rules), true)
  assert.equal(packedByManifest('lib/agent-closer.js', rules), true)
  assert.equal(packedByManifest('locale/en.json', rules), true)
  assert.equal(packedByManifest('docs/delete-confirmation.png', rules), true)
  assert.equal(packedByManifest('docs/delete-chat-menu.png', rules), true)
  for (const file of ['test/deletion.test.mjs', 'scripts/check-release.mjs', 'libra/file.js', 'locale/de.txt', '.github/workflows/ci.yml']) {
    assert.equal(packedByManifest(file, rules), false, `${file} is excluded`)
  }
})

test('public docs and manifest keep the supported DSH claim explicit', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')
  assert.ok(readme.includes('`0.3.0-rc.4`'))
  assert.ok(readme.includes('Not verified'))
  assert.ok(readme.includes('only been tested on **Windows**'))
  assert.ok(readme.includes('Contributions and pull requests from Linux or macOS users are very welcome'))
  assert.ok(readme.includes('Version-pinned integration points'))
  assert.ok(readme.includes('github:Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin'), 'README uses the operator-confirmed GitHub repository')
  assert.equal(readme.includes('<owner>'), false, 'no owner placeholder remains')
  assert.ok(readme.includes('https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin/releases/download/v0.1.0/dsh-delete-chats-0.1.0.tgz'))
  assert.ok(!readme.includes('TODO'))
})
