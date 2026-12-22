import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'

import {
  ChatDeleter,
  DeletionError,
  activityKinds,
  createRouteHandler,
  errorResponse,
  jsonResponse,
  normalizeSessionId,
  readJsonRequest,
  sessionDirectoryFromSnapshot,
  supportsJsonlBackend,
} from '../lib/deletion.js'

const VERSION = { version: 4, createdAt: 1700000000000, isSeeded: false }

class FakePersistence {
  constructor(root) {
    this.root = root
    this.compression = 'zstd'
    this.config = { root }
    this.snapshots = new Map()
  }

  async stat(id) {
    const snapshot = this.snapshots.get(id)
    if (snapshot?.location !== undefined && !existsSync(snapshot.location.path)) return undefined
    return snapshot
  }

  /** Materialize a synthetic JSONL chat in an owned temporary root. */
  async add(id, options = {}) {
    const project = options.project ?? '--synthetic-project--'
    const directory = join(this.root, project, id)
    await mkdir(directory, { recursive: true })
    const file = join(directory, options.filename ?? 'session.v4.jsonl.zstd')
    await writeFile(file, 'synthetic fixture only\n', 'utf8')
    const snapshot = {
      header: { ...VERSION, id, ...(options.origin === undefined ? {} : { origin: options.origin }) },
      sizeBytes: 25,
      revision: 'fixture-revision',
      location: options.location ?? { kind: 'jsonl', path: file },
    }
    this.snapshots.set(id, snapshot)
    return { directory, file, snapshot }
  }
}

function fakeAgent(id, overrides = {}) {
  return {
    id,
    status: 'idle',
    inbox: { nextTurn: [], nextStep: [] },
    whenIdle: async () => {},
    session: { header: { ...VERSION, id } },
    ...overrides,
  }
}

/**
 * Build a fully in-memory service facade plus a real temporary JSONL directory.
 * Only filesystem effects touch the OS.
 */
async function fixture(t, options = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-delete-chats-test-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  const persistence = options.persistence ?? new FakePersistence(root)
  const agents = new Map((options.agents ?? []).map(agent => [agent.id, agent]))
  const events = []
  const warnings = []
  const errors = []
  const cache = new Map(options.cacheEntries ?? [])
  const calls = { close: [], rm: [], search: [], emitted: [] }
  let cacheDeleteFailures = options.cacheDeleteFailures ?? 0
  const cacheTable = {
    async delete(id) {
      events.push(`cache.delete:${id}`)
      if (cacheDeleteFailures > 0) {
        cacheDeleteFailures -= 1
        throw new Error('synthetic cache failure')
      }
      return cache.delete(id)
    },
  }
  const storageDomain = {
    get(name) {
      return name === 'session_projcache' && options.withCache !== false
        ? { table(table) { assert.equal(table, 'sessions'); return cacheTable } }
        : undefined
    },
  }
  const workspaces = options.workspaces ?? []
  const registry = options.withRegistry === false ? undefined : {
    async unpinSession(id) {
      events.push(`registry.unpin:${id}`)
      if (options.unpinError) throw new Error('synthetic unpin failure')
    },
    async unarchiveSession(id) {
      events.push(`registry.unarchive:${id}`)
      if (options.unarchiveError) throw new Error('synthetic unarchive failure')
    },
    list() { return workspaces },
  }
  const query = options.withSearch === false ? undefined : {
    async searchSessions(request) {
      calls.search.push(request)
      events.push('search.reconcile')
      if (options.searchError) throw options.searchError
      return { items: [] }
    },
  }
  const services = {
    sessionPersistence: persistence,
    agents: { get: id => agents.get(id) },
    sessions: { get: id => options.liveSessions?.get(id) },
    storageDomain,
    workspaceRegistry: registry,
    sessionQuery: query,
  }
  const ctx = {
    logger: {
      warn: (...args) => warnings.push(args.join(' ')),
      error: (...args) => errors.push(args.join(' ')),
    },
    get(name) { return services[name] },
    async waterfall(name, payload, next) {
      assert.equal(name, 'workspace/session-activity')
      events.push(`activity:${payload.sessionId}`)
      const activity = typeof options.activity === 'function' ? await options.activity(payload) : options.activity ?? []
      return [...activity, ...await next()]
    },
    emit(name, id) {
      calls.emitted.push([name, id])
      events.push(`emit:${name}:${id}`)
      if (options.emitError) throw new Error('synthetic emit failure')
    },
  }
  const closer = {
    canClose(id, agent) {
      return options.canClose === undefined ? true : options.canClose(id, agent)
    },
    async close(id, agent) {
      calls.close.push(id)
      events.push(`closer.close:${id}`)
      if (options.closeError) throw new Error('synthetic close failure')
      if (options.keepAgentLive !== true) agents.delete(id)
      if (options.onClose) await options.onClose(id, agent)
    },
  }
  const fs = {
    lstat: options.lstat ?? lstat,
    async rm(directory, rmOptions) {
      calls.rm.push(directory)
      events.push('fs.rm')
      if (options.rmDelay) await new Promise(resolve => setTimeout(resolve, options.rmDelay))
      if (options.rmError) throw options.rmError
      return rm(directory, rmOptions)
    },
  }
  const deleter = new ChatDeleter(ctx, {
    closer,
    fs,
    idleTimeoutMs: options.idleTimeoutMs ?? 50,
    cacheSettleMs: options.cacheSettleMs ?? 0,
    delay: async () => { await new Promise(resolve => setImmediate(resolve)) },
  })
  return {
    root, persistence, agents, events, warnings, errors, cache, calls, workspaces, deleter, ctx, services, closer, fs,
  }
}

test('session ids are validated before any lookup', () => {
  assert.equal(normalizeSessionId('chat-abc_123'), 'chat-abc_123')
  for (const bad of ['', null, 42, 'x'.repeat(513), 'chat\nother', 'chat\u0000other']) {
    assert.throws(() => normalizeSessionId(bad), error => error instanceof DeletionError && error.code === 'INVALID_SESSION_ID' && error.status === 400)
  }
})

test('snapshot directory guard accepts only canonical JSONL session layouts', () => {
  const valid = join('C:', 'sessions', '--some-project--', 'chat-1', 'session.v4.jsonl.zstd')
  assert.equal(sessionDirectoryFromSnapshot({ location: { kind: 'jsonl', path: valid } }),
    join('C:', 'sessions', '--some-project--', 'chat-1'))
  const noCwd = join('/srv/sessions', '_no-cwd', 'id', 'session.jsonl')
  assert.equal(sessionDirectoryFromSnapshot({ location: { kind: 'jsonl', path: noCwd } }),
    join('/srv/sessions', '_no-cwd', 'id'))
  assert.equal(sessionDirectoryFromSnapshot({ header: {}, revision: 'pending' }), null)
  for (const path of [
    join('C:', 'sessions', '--some-project--', 'chat-1', 'notes.jsonl'),
    join('C:', 'sessions', '--some-project--', 'chat-1', 'session.v0.jsonl'),
    join('C:', 'sessions', 'not-a-project', 'chat-1', 'session.v4.jsonl'),
  ]) {
    assert.throws(() => sessionDirectoryFromSnapshot({ location: { kind: 'jsonl', path } }),
      error => error instanceof DeletionError && error.code === 'UNSAFE_STORAGE_PATH')
  }
  assert.throws(() => sessionDirectoryFromSnapshot({ location: { kind: 'sqlite', path: valid } }),
    error => error instanceof DeletionError && error.code === 'UNSUPPORTED_STORAGE')
})

test('only the pinned JSONL backend runtime shape is accepted', () => {
  class Backend {
    constructor(root) { this.root = root; this.compression = 'zstd'; this.config = { root } }
  }
  assert.equal(supportsJsonlBackend(new Backend('C:/sessions')), true)
  assert.equal(supportsJsonlBackend({ config: { path: 'C:/search.db' } }), false)
  assert.equal(supportsJsonlBackend({ root: 'C:/sessions', compression: 'zstd', config: { root: 'D:/elsewhere' } }), false)
  assert.equal(supportsJsonlBackend(undefined), false)
})

test('cold chat deletion removes the primary directory and every derived reference', async (t) => {
  const world = await fixture(t, { cacheEntries: [['chat-cold', { identity: {}, rows: {} }]] })
  const { directory } = await world.persistence.add('chat-cold')
  world.workspaces.push({
    sessionIds: ['chat-cold', 'chat-keep'],
    async detachSession(id) {
      world.events.push(`ws.detach:${id}`)
      this.sessionIds = this.sessionIds.filter(candidate => candidate !== id)
    },
  })

  const result = await world.deleter.delete('chat-cold')
  assert.equal(result.ok, true)
  assert.equal(result.sessionId, 'chat-cold')
  assert.equal(result.closedLiveAgent, false)
  assert.equal(result.removedSessionDirectory, true)
  assert.deepEqual(result.warnings, [])
  assert.equal(existsSync(directory), false)
  assert.equal(world.cache.has('chat-cold'), false)
  assert.deepEqual(world.workspaces[0].sessionIds, ['chat-keep'])
  assert.equal(world.calls.close.length, 0)
  assert.equal(world.calls.search.length, 1)
  assert.deepEqual(world.calls.emitted, [['api-session/removed', 'chat-cold']])
  assert.equal(await world.persistence.stat('chat-cold'), undefined)
  assert.deepEqual(world.events.filter(event => !event.startsWith('activity:')), [
    'fs.rm',
    'registry.unpin:chat-cold',
    'registry.unarchive:chat-cold',
    'ws.detach:chat-cold',
    'cache.delete:chat-cold',
    'cache.delete:chat-cold',
    'search.reconcile',
    'emit:api-session/removed:chat-cold',
  ])
})

test('missing chats are refused without any mutation', async (t) => {
  const world = await fixture(t)
  await assert.rejects(world.deleter.delete('absent'), error => error.code === 'SESSION_NOT_FOUND' && error.status === 404)
  await assert.rejects(world.deleter.preflight('absent'), error => error.code === 'SESSION_NOT_FOUND' && error.status === 404)
  assert.deepEqual(world.calls, { close: [], rm: [], search: [], emitted: [] })
  assert.deepEqual(world.events, [])
})

test('running chats are refused before activity checks or writes', async (t) => {
  const world = await fixture(t, { agents: [fakeAgent('chat-running', { status: 'running' })] })
  const { directory } = await world.persistence.add('chat-running')
  await assert.rejects(world.deleter.delete('chat-running'), error => error.code === 'SESSION_RUNNING' && error.status === 409)
  assert.equal(existsSync(directory), true)
  assert.deepEqual(world.calls.close, [])
  assert.deepEqual(world.calls.rm, [])
  assert.equal(world.events.some(event => event.startsWith('registry.') || event.startsWith('cache.') || event.startsWith('search.') || event.startsWith('emit:')), false)
})

test('queued inbox messages are refused even while the driver reports idle', async (t) => {
  const agent = fakeAgent('chat-queued', { inbox: { nextTurn: [{ role: 'user' }], nextStep: [] } })
  const world = await fixture(t, { agents: [agent] })
  const { directory } = await world.persistence.add('chat-queued')
  await assert.rejects(world.deleter.delete('chat-queued'), error => error.code === 'SESSION_HAS_PENDING_INPUT')
  await assert.rejects(world.deleter.preflight('chat-queued'), error => error.code === 'SESSION_HAS_PENDING_INPUT')
  assert.equal(existsSync(directory), true)
  assert.equal(world.events.length, 0)
})

test('maintenance that does not settle within the bound is refused as busy', async (t) => {
  const agent = fakeAgent('chat-busy', { whenIdle: () => new Promise(() => {}) })
  const world = await fixture(t, { agents: [agent], idleTimeoutMs: 5 })
  const { directory } = await world.persistence.add('chat-busy')
  await assert.rejects(world.deleter.delete('chat-busy'), error => error.code === 'SESSION_BUSY')
  assert.equal(existsSync(directory), true)
  assert.equal(world.calls.close.length, 0)
})

test('background work reported by workspace/session-activity refuses deletion', async (t) => {
  const activity = [{ kind: 'job', items: [{ id: 'synthetic-job' }] }, { kind: 'schedule' }, { kind: 'job' }]
  assert.deepEqual(activityKinds(activity), ['job', 'schedule'])
  const world = await fixture(t, { agents: [fakeAgent('chat-jobs')], activity })
  const { directory } = await world.persistence.add('chat-jobs')
  await assert.rejects(world.deleter.delete('chat-jobs'), error =>
    error.code === 'SESSION_ACTIVE' && error.status === 409 && error.details.activityKinds.join(',') === 'job,schedule')
  await assert.rejects(world.deleter.preflight('chat-jobs'), error => error.code === 'SESSION_ACTIVE')
  assert.equal(existsSync(directory), true)
  assert.equal(world.calls.close.length, 0)
  assert.equal(world.calls.rm.length, 0)
  assert.equal(world.events.filter(event => event.startsWith('registry.') || event.startsWith('cache.') || event.startsWith('search.')).length, 0)
})

test('idle live chat closes through the normal agent teardown before files are removed', async (t) => {
  const world = await fixture(t, {
    agents: [fakeAgent('chat-live')],
    cacheEntries: [['chat-live', { stale: true }]],
    onClose: async (id) => {
      // Model the projection-cache disposal checkpoint landing after teardown begins.
      await new Promise(resolve => setImmediate(resolve))
      world.cache.set(id, { resurrectedByDisposal: true })
    },
  })
  const { directory } = await world.persistence.add('chat-live')
  world.workspaces.push({
    sessionIds: ['chat-live'],
    async detachSession(id) {
      world.events.push(`ws.detach:${id}`)
      this.sessionIds = this.sessionIds.filter(candidate => candidate !== id)
    },
  })

  const result = await world.deleter.delete('chat-live')
  assert.equal(result.ok, true)
  assert.equal(result.closedLiveAgent, true)
  assert.equal(result.removedSessionDirectory, true)
  assert.equal(world.agents.has('chat-live'), false)
  assert.equal(existsSync(directory), false)
  assert.equal(world.cache.has('chat-live'), false, 'the late disposal checkpoint is deleted by the second cache delete')
  assert.equal(world.calls.close[0], 'chat-live')
  const closeIndex = world.events.indexOf('closer.close:chat-live')
  const rmIndex = world.events.indexOf('fs.rm')
  const unpinIndex = world.events.indexOf('registry.unpin:chat-live')
  assert.ok(closeIndex >= 0 && rmIndex > closeIndex && unpinIndex > rmIndex)
  assert.equal(world.calls.search.length, 1)
})

test('a blank live session with no durable artifact can be closed and cleaned up', async (t) => {
  const world = await fixture(t, { agents: [fakeAgent('chat-blank')] })
  const result = await world.deleter.delete('chat-blank')
  assert.equal(result.ok, true)
  assert.equal(result.closedLiveAgent, true)
  assert.equal(result.removedSessionDirectory, false)
  assert.equal(world.calls.close[0], 'chat-blank')
  assert.equal(world.calls.rm.length, 0)
  assert.deepEqual(world.calls.emitted, [['api-session/removed', 'chat-blank']])
  assert.equal(world.calls.search.length, 1)
})

test('missing lifecycle adapter refuses an open chat without touching its log', async (t) => {
  const world = await fixture(t, { agents: [fakeAgent('chat-open')], canClose: () => false })
  const { directory } = await world.persistence.add('chat-open')
  await assert.rejects(world.deleter.preflight('chat-open'), error => error.code === 'LIVE_AGENT_CLOSE_UNAVAILABLE')
  await assert.rejects(world.deleter.delete('chat-open'), error => error.code === 'LIVE_AGENT_CLOSE_UNAVAILABLE')
  assert.equal(existsSync(directory), true)
  assert.equal(world.calls.close.length, 0)
  assert.equal(world.calls.rm.length, 0)
})

test('a rejected or ineffective close never removes the chat files', async (t) => {
  for (const options of [
    { closeError: true },
    { keepAgentLive: true },
  ]) {
    const world = await fixture(t, { agents: [fakeAgent('chat-live')], ...options })
    const { directory } = await world.persistence.add('chat-live')
    await assert.rejects(world.deleter.delete('chat-live'), error => error.code === 'AGENT_CLOSE_FAILED' && error.status === 500)
    assert.equal(existsSync(directory), true)
    assert.equal(world.calls.rm.length, 0)
    assert.equal(world.events.some(event => event.startsWith('registry.') || event.startsWith('cache.') || event.startsWith('search.') || event.startsWith('emit:')), false)
  }
})

test('storage removal failure propagates as an error and skips metadata cleanup', async (t) => {
  const world = await fixture(t, { rmError: Object.assign(new Error('synthetic rm failure'), { code: 'EACCES' }) })
  const { directory } = await world.persistence.add('chat-locked')
  await assert.rejects(world.deleter.delete('chat-locked'), error => error.code === 'STORAGE_DELETE_FAILED' && error.status === 500)
  assert.equal(existsSync(directory), true)
  assert.deepEqual(world.events, ['activity:chat-locked', 'fs.rm'])
})

test('a symlink at the session directory is refused before rm', async (t) => {
  const world = await fixture(t, {
    lstat: async () => ({ isSymbolicLink: () => true, isDirectory: () => false }),
  })
  await world.persistence.add('chat-link')
  await assert.rejects(world.deleter.delete('chat-link'), error => error.code === 'UNSAFE_STORAGE_PATH')
  assert.equal(world.calls.rm.length, 0)
  assert.equal(world.events.some(event => event.startsWith('registry.') || event.startsWith('cache.')), false)
})

test('non-JSONL backends and subagent records are refused before lookup side effects', async (t) => {
  const world = await fixture(t)
  world.services.sessionPersistence = { stat: async () => { throw new Error('must not stat an unsupported backend') }, config: { path: 'fake.db' } }
  await assert.rejects(world.deleter.delete('chat-any'), error => error.code === 'UNSUPPORTED_STORAGE' && error.status === 409)
  assert.equal(world.events.length, 0)

  const subWorld = await fixture(t)
  const { directory } = await subWorld.persistence.add('subagent-1', { origin: 'subagent' })
  await assert.rejects(subWorld.deleter.delete('subagent-1'), error => error.code === 'NOT_A_CHAT' && error.status === 403)
  assert.equal(existsSync(directory), true)
  assert.deepEqual(subWorld.calls.close, [])
})

test('primary deletion succeeds even when best-effort metadata cleanup fails', async (t) => {
  const world = await fixture(t, {
    cacheEntries: [['chat-warn', {}]],
    cacheDeleteFailures: 2,
    unpinError: true,
    searchError: new Error('synthetic search failure'),
    emitError: true,
  })
  const { directory } = await world.persistence.add('chat-warn')
  world.workspaces.push({
    sessionIds: ['chat-warn'],
    async detachSession(id) { this.sessionIds = this.sessionIds.filter(candidate => candidate !== id) },
  })

  const result = await world.deleter.delete('chat-warn')
  assert.equal(result.ok, true)
  assert.equal(result.removedSessionDirectory, true)
  assert.deepEqual(new Set(result.warnings), new Set(['workspace-pin', 'projection-cache', 'search-index', 'ui-notice']))
  assert.equal(existsSync(directory), false)
  assert.equal(world.warnings.length, 4)
})

test('search-disabled deployments treat the missing index as a clean no-op', async (t) => {
  const disabled = Object.assign(new Error('disabled by config'), { code: 'SESSION_QUERY_SEARCH_DISABLED' })
  const world = await fixture(t, { searchError: disabled })
  await world.persistence.add('chat-no-index')
  const result = await world.deleter.delete('chat-no-index')
  assert.equal(result.ok, true)
  assert.deepEqual(result.warnings, [])
  assert.equal(world.calls.search.length, 1)
})

test('destructive requests are serialized; preflight remains read-only', async (t) => {
  const world = await fixture(t, {
    agents: [fakeAgent('chat-a'), fakeAgent('chat-b')],
    rmDelay: 15,
  })
  await world.persistence.add('chat-a')
  await world.persistence.add('chat-b')
  const preflight = await world.deleter.preflight('chat-a')
  assert.equal(preflight.ok, true)
  assert.equal(preflight.liveAgent, true)
  assert.deepEqual(world.calls.close, [])
  assert.deepEqual(world.calls.rm, [])
  assert.deepEqual(world.calls.emitted, [])

  const both = await Promise.all([world.deleter.delete('chat-a'), world.deleter.delete('chat-b')])
  assert.deepEqual(both.map(result => result.ok), [true, true])
  assert.equal(world.calls.close.length, 2)
  assert.deepEqual(world.calls.close, ['chat-a', 'chat-b'])
  assert.equal(world.calls.emitted.length, 2)
  const firstEmit = world.events.indexOf('emit:api-session/removed:chat-a')
  const secondClose = world.events.indexOf('closer.close:chat-b')
  assert.ok(firstEmit >= 0 && secondClose > firstEmit, 'second delete starts only after first cleanup completes')
})

test('JSON route handler validates transport shape and maps failures without leaking internals', async () => {
  const calls = []
  const fakeDeleter = {
    async preflight(id) { calls.push(['preflight', id]); return { ok: true, sessionId: id, liveAgent: false, persisted: true } },
    async delete(id) { calls.push(['delete', id]); return { ok: true, sessionId: id, closedLiveAgent: false, removedSessionDirectory: true, warnings: [] } },
  }
  const post = createRouteHandler(fakeDeleter, 'delete')
  const preflight = createRouteHandler(fakeDeleter, 'preflight')
  const request = (body, type = 'application/json; charset=utf-8') => new Request('http://127.0.0.1/api/chat-deletion', {
    method: 'POST', headers: { 'content-type': type }, body,
  })

  let response = await preflight(request(JSON.stringify({ sessionId: 'chat-1' })))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { ok: true, sessionId: 'chat-1', liveAgent: false, persisted: true })
  response = await post(request(JSON.stringify({ sessionId: 'chat-2' })))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).removedSessionDirectory, true)

  response = await post(request(JSON.stringify({ sessionId: 'chat-3' }), 'text/plain'))
  assert.equal(response.status, 415)
  assert.equal((await response.json()).error.code, 'UNSUPPORTED_MEDIA_TYPE')

  response = await post(request('{not json'))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'INVALID_REQUEST')

  response = await post(request(JSON.stringify({ sessionId: 'x'.repeat(5000) })))
  assert.equal(response.status, 413)
  assert.equal((await response.json()).error.code, 'REQUEST_TOO_LARGE')

  response = await post(request('[]'))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'INVALID_REQUEST')
  assert.deepEqual(calls, [['preflight', 'chat-1'], ['delete', 'chat-2']])

  const secretPath = 'C:/private/client/chat.jsonl'
  const mapped = errorResponse(new DeletionError('SESSION_RUNNING', 'This chat is still working.', 409, { activityKinds: ['turn'] }))
  assert.equal(mapped.status, 409)
  assert.deepEqual(await mapped.json(), {
    ok: false,
    error: { code: 'SESSION_RUNNING', message: 'This chat is still working.', details: { activityKinds: ['turn'] } },
  })
  const logged = []
  const generic = errorResponse(new Error(secretPath), { error: message => logged.push(message) })
  assert.equal(generic.status, 500)
  const text = await generic.text()
  assert.equal(text.includes(secretPath), false)
  assert.equal(logged.length, 1)
  assert.equal(JSON.parse(text).error.code, 'INTERNAL_ERROR')
})

test('JSON response helper emits private JSON and readJsonRequest rejects primitives', async () => {
  const response = jsonResponse(200, { synthetic: true })
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(await response.json(), { synthetic: true })
  await assert.rejects(readJsonRequest(new Request('http://local/', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '42',
  })), error => error.code === 'INVALID_REQUEST')
})
