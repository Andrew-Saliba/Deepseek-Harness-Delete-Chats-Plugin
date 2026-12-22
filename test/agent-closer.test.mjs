import assert from 'node:assert/strict'
import test from 'node:test'

import { createAgentCloser } from '../lib/agent-closer.js'

const EFFECT_META = Symbol.for('cordis.effect')

function runtime(initialDisposables = []) {
  const calls = []
  const factory = {
    prefix: 'bound',
    async createAgent(id) {
      calls.push(['createAgent', this.prefix, id])
      return {
        agent: { id },
        async dispose() {
          calls.push(['handle.dispose', id])
          await new Promise(resolve => setTimeout(resolve, 2))
        },
      }
    },
    async resume(id) {
      calls.push(['resume', id])
      return { agent: { id }, dispose: async () => { calls.push(['resume.dispose', id]) } }
    },
    async createFromData(id) {
      calls.push(['createFromData', id])
      return { agent: { id }, dispose: async () => { calls.push(['fromData.dispose', id]) } }
    },
  }
  const originals = { ...factory }
  const loop = {
    factory,
    runtime: { ctx: { fiber: { _disposables: initialDisposables } } },
  }
  const ctx = { get: name => name === 'agentLoop' ? loop : undefined }
  return { loop, factory, originals, calls, ctx }
}

test('agent factory calls are wrapped, handles are tracked, and restore is exact', async () => {
  const world = runtime()
  const closer = createAgentCloser(world.ctx)
  assert.equal(closer.canClose('chat-new', { id: 'chat-new' }), false, 'no handle exists before creation')
  const created = await world.factory.createAgent('chat-new')
  assert.deepEqual(world.calls, [['createAgent', 'bound', 'chat-new']], 'original factory keeps its this binding')
  assert.equal(created.agent.id, 'chat-new')
  assert.equal(closer.canClose('chat-new', created.agent), true)
  assert.equal(closer.canClose('chat-new', undefined), true, 'captured handles are found without the agent argument')

  await closer.close('chat-new', created.agent)
  assert.deepEqual(world.calls.at(-1), ['handle.dispose', 'chat-new'])
  assert.equal(closer.canClose('chat-new', created.agent), false, 'a closed handle is forgotten')
  await closer.close('chat-new', created.agent).catch(() => {})
  assert.equal(world.calls.filter(call => call[0] === 'handle.dispose').length, 1)

  for (const [method, expected] of [['resume', 'resume.dispose'], ['createFromData', 'fromData.dispose']]) {
    const handle = await world.factory[method](`chat-${method}`)
    assert.equal(closer.canClose(`chat-${method}`, handle.agent), true)
    await closer.close(`chat-${method}`, handle.agent)
    assert.deepEqual(world.calls.at(-1), [expected, `chat-${method}`])
  }

  closer.dispose()
  for (const method of ['createAgent', 'resume', 'createFromData']) {
    assert.equal(world.factory[method], world.originals[method], `${method} is restored to the original function`)
  }
})

test('teardown is memoized even on failure and the tracked handle is released', async () => {
  const world = runtime()
  let attempts = 0
  world.factory.createAgent = async id => ({
    agent: { id },
    async dispose() {
      attempts += 1
      await Promise.resolve()
      throw new Error(`synthetic teardown failure ${attempts}`)
    },
  })
  const closer = createAgentCloser(world.ctx)
  const handle = await world.factory.createAgent('chat-failing')
  await assert.rejects(closer.close('chat-failing', handle.agent), /synthetic teardown failure 1/)
  assert.equal(closer.canClose('chat-failing', handle.agent), false, 'failed disposal is not silently retried')
  await assert.rejects(closer.close('chat-failing', handle.agent), /no AgentHandle/)
  assert.equal(attempts, 1)
  closer.dispose()
})

test('handles that do not have an id and dispose method pass through untouched', async () => {
  const world = runtime()
  const malformed = { agent: { id: 7 }, dispose: async () => {} }
  const withoutDispose = { agent: { id: 'chat-no-dispose' } }
  world.factory.createAgent = async mode => mode === 'malformed' ? malformed : withoutDispose
  const closer = createAgentCloser(world.ctx)
  assert.equal(await world.factory.createAgent('malformed'), malformed)
  assert.equal(await world.factory.createAgent('missing'), withoutDispose)
  assert.equal(closer.canClose('chat-no-dispose', withoutDispose.agent), false)
  closer.dispose()
})

test('an agent opened before loading is found by its labeled AgentLoop scope effect', async () => {
  const calls = []
  const labeled = async (...args) => { calls.push(['labeled.scope', ...args]) }
  labeled[EFFECT_META] = { label: 'agentLoop.scope(chat-existing)', children: [] }
  const unrelated = async () => { calls.push(['unrelated']) }
  unrelated[EFFECT_META] = { label: 'agentLoop.scope(chat-other)', children: [] }
  const plainFunction = () => { calls.push(['plain']) }
  const world = runtime([plainFunction, 42, unrelated, labeled])
  const closer = createAgentCloser(world.ctx)
  const existingAgent = { id: 'chat-existing' }

  assert.equal(closer.canClose('chat-existing', existingAgent), true)
  assert.equal(closer.canClose('chat-absent', { id: 'chat-absent' }), false)
  assert.equal(closer.canClose('chat-existing', { id: 'chat-other-object' }), true, 'lookup keys on the stable session id')
  await closer.close('chat-existing', existingAgent)
  assert.deepEqual(calls, [['labeled.scope']], 'the exact matching scope disposer runs normally')
  assert.equal(closer.canClose('chat-existing', existingAgent), true, 'fallback remains lookup-based; deletion verifies the agent is gone')
})

test('a missing loop or missing factory degrades to a clean refusal, never a partial close', async () => {
  for (const ctx of [
    { get: () => undefined },
    { get: () => { throw new Error('service unavailable') } },
    { get: () => ({ factory: null }) },
  ]) {
    const closer = createAgentCloser(ctx)
    assert.equal(closer.canClose('chat-1', { id: 'chat-1' }), false)
    await assert.rejects(closer.close('chat-1', { id: 'chat-1' }), /no AgentHandle|not.*found/i)
    assert.doesNotThrow(() => closer.dispose())
  }
})

test('restore leaves a method untouched if another wrapper replaced ours meanwhile', async () => {
  const world = runtime()
  const original = world.factory.createAgent
  const closer = createAgentCloser(world.ctx)
  const wrappedByUs = world.factory.createAgent
  assert.notEqual(wrappedByUs, original)
  const foreign = async () => 'foreign'
  world.factory.createAgent = foreign
  closer.dispose()
  assert.equal(world.factory.createAgent, foreign)
  closer.dispose()
  assert.equal(world.factory.createAgent, foreign)
})
