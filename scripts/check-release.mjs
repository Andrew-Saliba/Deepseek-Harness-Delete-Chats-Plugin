#!/usr/bin/env node
/**
 * Dependency-free public-release hygiene check. This validates the checkout,
 * not a published artifact; npm pack's output is inspected separately.
 */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC_NAME = 'dsh-delete-chats'
const SUPPORTED_DSH = '^0.3.0-rc.4'
const EXPECTED_PACKED = [
  'LICENSE',
  'README.md',
  'SECURITY.md',
  'client.js',
  'cordis.patch.yml',
  'docs/delete-chat-menu.png',
  'docs/delete-confirmation.png',
  'icon.svg',
  'index.js',
  'lib/agent-closer.js',
  'lib/deletion.js',
  'locale/en.json',
  'locale/zh.json',
  'package.json',
]
const TEXT_EXTENSIONS = new Set(['.js', '.mjs', '.json', '.md', '.yml', '.yaml', '.svg', '.txt', ''])
const SKIP_DIRECTORIES = new Set([
  '.git', 'node_modules', 'release-artifacts', '.npm-cache', '.consumer-test',
])
const PRIVACY_DEFINITIONS = new Set([
  'scripts/check-release.mjs',
  'test/release.test.mjs',
])
// Built from fragments so this policy file does not match itself if it is audited.
const FORBIDDEN = [
  ['C:', 'Users', ''].join('\\'),
  ['C:', 'Users', ''].join('/') + '/',
  ['LERNER', 'AGENT'].join('-'),
  ['@local', PUBLIC_NAME].join('/'),
  ['asa', 'liba'].join(''),
  ['Lerner', 'Rowe'].join(' & '),
]

async function walk(directory) {
  const output = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIP_DIRECTORIES.has(entry.name)) continue
    const absolute = join(directory, entry.name)
    if (entry.isDirectory()) output.push(...await walk(absolute))
    else if (entry.isFile()) output.push(relative(root, absolute).split(sep).join('/'))
  }
  return output
}

/** npm's `files` entries: literal file, whole directory, or one-star extension glob. */
export function packedByManifest(file, rules) {
  return rules.some((rule) => {
    if (rule === file) return true
    if (!rule.includes('*')) return rule.endsWith('/') ? file.startsWith(rule) : file.startsWith(`${rule}/`)
    const directory = rule.slice(0, rule.lastIndexOf('/'))
    const suffix = rule.slice(rule.indexOf('*') + 1)
    return dirname(file) === directory && file.endsWith(suffix)
  })
}

export async function checkRelease() {
  const packagePath = join(root, 'package.json')
  const pkg = JSON.parse(await readFile(packagePath, 'utf8'))
  assert.equal(pkg.name, PUBLIC_NAME, 'public, unscoped package name')
  assert.match(pkg.version, /^0\.1\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'pre-1.0 public release version')
  assert.notEqual(pkg.private, true, 'package is publishable')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.repository?.type, 'git')
  assert.equal(pkg.repository?.url, 'git+https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin.git')
  assert.equal(pkg.bugs?.url, 'https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin/issues')
  assert.equal(pkg.homepage, 'https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin#readme')
  assert.equal(pkg.engines?.dsh, SUPPORTED_DSH, 'admitted DSH range matches the reviewed compatibility claim')
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'bundleDependencies']) {
    assert.equal(pkg[field], undefined, `no ${field}: dependency-free release`)
  }
  assert.deepEqual(Object.keys(pkg.scripts ?? {}).sort(), ['check', 'test'], 'no lifecycle or build scripts')
  assert.equal(pkg.exports['.'], './index.js')
  assert.equal(pkg.exports['./client'], './client.js')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh?.client?.platform, 'web')
  assert.equal(pkg.dsh?.client?.immediately, true)
  assert.ok(Array.isArray(pkg.dsh?.client?.inject))

  const requiredPublic = [
    'LICENSE', 'README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'CHANGELOG.md',
    'index.js', 'client.js', 'lib/deletion.js', 'lib/agent-closer.js', 'cordis.patch.yml',
    'locale/en.json', 'locale/zh.json', 'icon.svg', 'docs/delete-chat-menu.png', 'docs/delete-confirmation.png',
    '.github/workflows/ci.yml', 'test/run-tests.mjs', 'test/release.test.mjs',
  ]
  for (const file of requiredPublic) {
    assert.ok(existsSync(join(root, file)), `required public file exists: ${file}`)
  }

  const patch = await readFile(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id:\s*delete-chats/)
  assert.ok(patch.includes(`name: '${PUBLIC_NAME}'`), 'patch inserts the public package name')
  const clientSource = await readFile(join(root, 'client.js'), 'utf8')
  assert.ok(clientSource.includes(`id: '${PUBLIC_NAME}'`), 'client module id is the public package name')
  for (const locale of ['en', 'zh']) {
    const messages = JSON.parse(await readFile(join(root, 'locale', `${locale}.json`), 'utf8'))
    assert.ok(messages.meta?.title?.length > 0, `${locale} title present`)
    assert.ok(messages.meta?.description?.length > 0, `${locale} description present`)
    assert.equal(messages.meta.detail, undefined, 'README is the single detail source')
  }

  const iconInfo = await stat(join(root, 'icon.svg'))
  assert.ok(iconInfo.isFile() && iconInfo.size > 100 && iconInfo.size <= 256 * 1024, 'icon within DSH resource limit')
  const icon = await readFile(join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg[\s>]/)
  assert.match(icon, /<\/svg>\s*$/)
  assert.ok(!/<script\b|<foreignObject\b|\son\w+\s*=|javascript:|href\s*=\s*["']https?:/i.test(icon), 'icon is static, self-contained vector artwork')

  const rules = pkg.files
  assert.ok(Array.isArray(rules) && rules.length > 0)
  const allFiles = await walk(root)
  const packed = ['package.json', ...allFiles.filter(file => packedByManifest(file, rules))].sort()
  assert.deepEqual(packed, EXPECTED_PACKED, 'manifest packs exactly the reviewed runtime resources')
  for (const file of ['test/deletion.test.mjs', 'scripts/check-release.mjs', 'CHANGELOG.md', '.github/workflows/ci.yml']) {
    assert.equal(packed.includes(file), false, `development file is not packed: ${file}`)
  }

  for (const file of allFiles) {
    if (PRIVACY_DEFINITIONS.has(file) || !TEXT_EXTENSIONS.has(extname(file))) continue
    const text = await readFile(join(root, file), 'utf8')
    for (const token of FORBIDDEN) {
      assert.equal(text.toLowerCase().includes(token.toLowerCase()), false, `public file ${file} does not contain internal identifier ${token}`)
    }
    assert.equal(text.includes('<owner>'), false, `public file ${file} contains no unresolved owner placeholder`)
  }

  return { name: pkg.name, version: pkg.version, packedFiles: packed.length }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await checkRelease()
  console.log(`Release check passed: ${result.name}@${result.version}; ${result.packedFiles} files selected for the package.`)
}
