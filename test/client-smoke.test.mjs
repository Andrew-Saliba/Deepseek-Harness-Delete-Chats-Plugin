import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

// The browser bundle is a ModuleLoader factory, not a Node module. Capture its
// definition and exercise registration with a minimal React/service facade.
test('client factory loads, registers its two slots, and ships matched en/zh keys', async () => {
  let definition
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value } } }
  await import('../client.js')
  assert.equal(definition.id, 'dsh-delete-chats')

  const messages = {}
  const effects = []
  const registrations = []
  const fakeReact = {
    createElement: () => ({}),
    Fragment: Symbol('Fragment'),
    useCallback: fn => fn,
    useEffect: () => {},
    useId: () => 'synthetic',
    useRef: value => ({ current: value }),
    useState: value => [value, () => {}],
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  }
  const plugin = definition.factory(name => {
    assert.equal(name, 'react')
    return fakeReact
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale'])

  plugin.apply({
    locale: {
      bind(namespace) {
        assert.equal(namespace, 'chatDeletion')
        return (key, params = {}) => Object.entries(params).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key)
      },
      register(namespace, dictionaries) {
        messages[namespace] = dictionaries
        return () => {}
      },
    },
    slots: {
      inject(name, callback) {
        assert.ok(['sidebar.workspaces.session.menu.item', 'shell.overlay'].includes(name))
        callback()
      },
      register(config, component) {
        registrations.push({ config, component })
        return () => {}
      },
    },
    effect(callback) {
      const cleanup = callback()
      if (typeof cleanup === 'function') effects.push(cleanup)
    },
  })

  assert.deepEqual(registrations.map(entry => entry.config.id), ['delete-chats', 'delete-chats-dialog'])
  assert.deepEqual(registrations.map(entry => entry.config.order), [550, 550])
  assert.equal(registrations[0].config.name, 'sidebar.workspaces.session.menu.item')
  assert.equal(registrations[0].config.label(), 'menu.delete')
  assert.equal(registrations[1].config.name, 'shell.overlay')
  assert.equal(typeof registrations[0].component, 'function')
  assert.equal(typeof registrations[1].component, 'function')

  const { en, zh } = messages.chatDeletion
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), 'both locales define the same message keys')
  for (const [key, text] of Object.entries(en)) {
    assert.equal(typeof text, 'string')
    assert.ok(text.length > 0, `${key} has English text`)
    assert.ok(zh[key].length > 0, `${key} has Chinese text`)
  }
  for (const key of [
    'dialog.closeAndCheck', 'dialog.dismissNotice', 'failure.http', 'failure.unsafeStorage',
    'failure.archiveFailed', 'notice.untitled', 'notice.deleted', 'notice.deletedWarnings',
  ]) {
    assert.ok(Object.hasOwn(en, key), `new UI copy is localized: ${key}`)
  }
  assert.ok(en['notice.deleted'].includes('{title}'))
  assert.ok(zh['notice.deleted'].includes('{title}'))
  assert.ok(en['failure.network'].includes('check the chat list'))
  assert.ok(!zh['failure.network'].includes('重试。'), 'uncertain network copy does not instruct immediate retry')

  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const usedKeys = new Set([...source.matchAll(/\bt\('([^']+)'/g)].map(match => match[1]))
  for (const key of usedKeys) {
    assert.ok(Object.hasOwn(en, key), `literal t('${key}') exists in English`)
    assert.ok(Object.hasOwn(zh, key), `literal t('${key}') exists in Chinese`)
  }

  // Disposing the plugin-owned effects must not throw (locale + transient UI state).
  for (const cleanup of effects.reverse()) assert.doesNotThrow(() => cleanup())
  delete globalThis.window
})
