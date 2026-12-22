/**
 * Version-pinned adapter around the shipped AgentLoop.
 *
 * DSH 0.3.0-rc.4 exposes AgentHandle.dispose only to the caller of the agent
 * factory. SessionController keeps the Agent but drops its handle. This adapter
 * records future handles at the factory boundary and, for agents already open
 * when the plugin loads, invokes the exact labeled scope effect installed by
 * AgentLoop for that session id. It grants no new authority: only an idle
 * agent is closed and its normal ordered teardown still runs.
 */

const EFFECT_META = Symbol.for('cordis.effect')

export function createAgentCloser(ctx) {
  const handles = new Map()
  const restores = []
  let loop
  try {
    loop = typeof ctx.get === 'function' ? ctx.get('agentLoop') : ctx.agentLoop
  } catch {
    loop = undefined
  }
  const factory = loop?.factory

  const record = (handle) => {
    const id = handle?.agent?.id
    const originalDispose = handle?.dispose
    if (typeof id !== 'string' || typeof originalDispose !== 'function') return handle
    let disposed = false
    const dispose = async () => {
      if (disposed) return
      disposed = true
      try {
        await originalDispose.call(handle)
      } finally {
        if (handles.get(id) === dispose) handles.delete(id)
      }
    }
    handles.set(id, dispose)
    return { ...handle, dispose }
  }

  if (factory !== null && typeof factory === 'object') {
    for (const method of ['createAgent', 'resume', 'createFromData']) {
      const original = factory[method]
      if (typeof original !== 'function') continue
      const wrapped = async (...args) => record(await original.apply(factory, args))
      factory[method] = wrapped
      restores.push(() => {
        if (factory[method] === wrapped) factory[method] = original
      })
    }
  }

  const findExistingDisposer = (id) => {
    const candidates = loop?.runtime?.ctx?.fiber?._disposables
    if (candidates === undefined) return undefined
    const label = `agentLoop.scope(${id})`
    for (const candidate of candidates) {
      if (typeof candidate !== 'function') continue
      if (candidate[EFFECT_META]?.label === label) return candidate
    }
    return undefined
  }

  return {
    /** Whether this exact runtime offers a known safe close path for the id. */
    canClose(id, agent) {
      if (agent === undefined || handles.has(id)) return handles.has(id)
      return findExistingDisposer(id) !== undefined
    },

    /** Run the loop's own teardown for one idle agent and await its completion. */
    async close(id, agent) {
      const tracked = handles.get(id)
      if (tracked !== undefined) {
        await tracked()
        return
      }
      const existing = findExistingDisposer(id)
      if (existing === undefined) throw new Error('no AgentHandle or masked AgentLoop scope effect found')
      await existing()
      if (agent?.id !== id) throw new Error('agent identity changed during close')
    },

    /** Restore factory methods when the plugin is disabled or reloaded. */
    dispose() {
      for (const restore of restores.splice(0).reverse()) restore()
      handles.clear()
    },
  }
}
