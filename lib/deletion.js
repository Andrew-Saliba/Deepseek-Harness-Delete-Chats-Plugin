/**
 * Host-side permanent deletion of one idle DeepSeek Harness chat.
 *
 * This module is deliberately independent of Cordis: the context, filesystem,
 * and agent closer are injected so the destructive paths can be exercised
 * against temporary fixtures before the bundle is linked into a live profile.
 */

import { lstat, rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

/** Canonical raw-log basenames produced by the JSONL persistence backend. */
export const LOG_FILE_PATTERN = /^session(?:\.v[1-9][0-9]*)?\.jsonl(?:\.zstd)?$/

/** Project-directory names produced by the JSONL backend. */
export const PROJECT_DIR_PATTERN = /^(?:--.*--|_no-cwd)$/

const MAX_SESSION_ID_LENGTH = 512
const MAX_REQUEST_BYTES = 4096

/** A refusal or failure with a stable code safe to show through the API. */
export class DeletionError extends Error {
  /**
   * @param {string} code stable machine-readable code.
   * @param {string} message operator-facing explanation (never includes file contents).
   * @param {number} status HTTP status for the delete API.
   * @param {Record<string, unknown>} details non-sensitive structured context.
   * @param {{ cause?: unknown }} [options] retained only for host-side diagnostics.
   */
  constructor(code, message, status = 409, details = {}, options = {}) {
    super(message, options)
    this.name = 'DeletionError'
    this.code = code
    this.status = status
    this.details = details
  }
}

/** Validate the wire shape before any persistence lookup. */
export function normalizeSessionId(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_SESSION_ID_LENGTH) {
    throw new DeletionError('INVALID_SESSION_ID', 'A valid chat identifier is required.', 400)
  }
  if (/[\u0000-\u001f\u007f]/u.test(value)) {
    throw new DeletionError('INVALID_SESSION_ID', 'The chat identifier contains unsupported characters.', 400)
  }
  return value
}

/**
 * Derive the one directory owned by a JSONL session from a persistence snapshot.
 * Only paths shaped exactly like the installed backend's artifact paths qualify.
 * @param {unknown} snapshot a SessionPersistenceSnapshot.
 * @returns {string | null} the session directory, or null for an unmaterialized session.
 */
export function sessionDirectoryFromSnapshot(snapshot) {
  const location = snapshot?.location
  if (location === undefined) return null
  if (location?.kind !== 'jsonl' || typeof location.path !== 'string') {
    throw new DeletionError(
      'UNSUPPORTED_STORAGE',
      'Permanent deletion is supported only for the JSONL chat storage backend.',
      409,
    )
  }
  const artifact = location.path
  const directory = dirname(artifact)
  const projectDirectory = dirname(directory)
  if (!LOG_FILE_PATTERN.test(basename(artifact)) || !PROJECT_DIR_PATTERN.test(basename(projectDirectory))) {
    throw new DeletionError(
      'UNSAFE_STORAGE_PATH',
      'The chat storage path did not match the expected JSONL layout; nothing was deleted.',
      409,
    )
  }
  return directory
}

/**
 * The plugin is pinned to the JSONL backend. Its public config and private runtime
 * root agree for that provider; another backend is refused before any mutation.
 */
export function supportsJsonlBackend(persistence) {
  return typeof persistence?.root === 'string'
    && typeof persistence?.compression === 'string'
    && persistence?.config?.root === persistence.root
}

/** Await an agent's quiescence for a bounded time without waiting forever on maintenance. */
export async function waitForQuiescence(agent, timeoutMs) {
  let timer
  try {
    const result = await Promise.race([
      Promise.resolve(agent.whenIdle()).then(() => true),
      new Promise((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs) }),
    ])
    return result
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** Return a compact, non-sensitive summary of activity families. */
export function activityKinds(activity) {
  return [...new Set((activity ?? []).map(entry => String(entry?.kind ?? 'other')))]
}

function service(ctx, name) {
  return typeof ctx.get === 'function' ? ctx.get(name) : ctx[name]
}

/**
 * Coordinates validation and removal against the live DSH services.
 */
export class ChatDeleter {
  /**
   * @param {any} ctx plugin Context with optional DSH services.
   * @param {object} options injected runtime collaborators.
   * @param {{ canClose: (id: string) => boolean, close: (id: string) => Promise<void> }} options.closer idle Agent lifecycle adapter.
   * @param {Pick<typeof import('node:fs/promises'), 'lstat'|'rm'>} [options.fs] filesystem primitives.
   * @param {number} [options.idleTimeoutMs] bounded wait for an idle agent's maintenance work.
   * @param {number} [options.cacheSettleMs] wait before the second projection-cache delete.
   * @param {(ms: number) => Promise<void>} [options.delay] timer used for cache settling.
   */
  constructor(ctx, options) {
    this.ctx = ctx
    this.closer = options.closer
    this.fs = options.fs ?? { lstat, rm }
    this.idleTimeoutMs = options.idleTimeoutMs ?? 1500
    this.cacheSettleMs = options.cacheSettleMs ?? 35
    this.delay = options.delay ?? (ms => new Promise(resolve => setTimeout(resolve, ms)))
    this.tail = Promise.resolve()
    this.logger = ctx.logger ?? console
  }

  /** Serialize destructive calls; validation-only preflights do not enter this queue. */
  serialize(operation) {
    const result = this.tail.then(operation)
    this.tail = result.then(() => undefined, () => undefined)
    return result
  }

  /**
   * Report whether one chat may be permanently deleted. Performs no writes.
   * @param {string} rawId requested chat identity.
   */
  async preflight(rawId) {
    const id = normalizeSessionId(rawId)
    const persistence = service(this.ctx, 'sessionPersistence')
    if (persistence === undefined) {
      throw new DeletionError('SERVICE_UNAVAILABLE', 'Chat storage is not available.', 503)
    }
    if (!supportsJsonlBackend(persistence)) {
      throw new DeletionError(
        'UNSUPPORTED_STORAGE',
        'Permanent deletion is supported only for the JSONL chat storage backend.',
        409,
      )
    }

    const agents = service(this.ctx, 'agents')
    const agent = agents?.get?.(id)
    const snapshot = await persistence.stat(id)
    if (agent === undefined && snapshot === undefined) {
      throw new DeletionError('SESSION_NOT_FOUND', 'This chat no longer exists.', 404)
    }

    const header = agent?.session?.header ?? snapshot?.header
    if (header?.origin === 'subagent') {
      throw new DeletionError('NOT_A_CHAT', 'Subagent sessions cannot be deleted from the chat list.', 403)
    }
    if (snapshot !== undefined) sessionDirectoryFromSnapshot(snapshot)

    if (agent !== undefined) await this.assertLiveAgentIdle(id, agent)
    await this.assertNoBackgroundActivity(id)
    if (agent !== undefined && !this.closer?.canClose?.(id, agent)) {
      throw new DeletionError(
        'LIVE_AGENT_CLOSE_UNAVAILABLE',
        'This open chat cannot be closed safely by the installed lifecycle adapter. Nothing was deleted.',
        409,
      )
    }

    return {
      ok: true,
      sessionId: id,
      liveAgent: agent !== undefined,
      persisted: snapshot !== undefined,
    }
  }

  /**
   * Permanently remove one idle chat and its app-managed metadata.
   * @param {string} rawId requested chat identity.
   * @returns deletion result, including non-fatal cleanup warnings.
   */
  delete(rawId) {
    const id = normalizeSessionId(rawId)
    return this.serialize(() => this.deleteSerialized(id))
  }

  async deleteSerialized(id) {
    const persistence = service(this.ctx, 'sessionPersistence')
    if (persistence === undefined) {
      throw new DeletionError('SERVICE_UNAVAILABLE', 'Chat storage is not available.', 503)
    }
    if (!supportsJsonlBackend(persistence)) {
      throw new DeletionError(
        'UNSUPPORTED_STORAGE',
        'Permanent deletion is supported only for the JSONL chat storage backend.',
        409,
      )
    }

    const agents = service(this.ctx, 'agents')
    let agent = agents?.get?.(id)
    let snapshot = await persistence.stat(id)
    if (agent === undefined && snapshot === undefined) {
      throw new DeletionError('SESSION_NOT_FOUND', 'This chat no longer exists.', 404)
    }

    const header = agent?.session?.header ?? snapshot?.header
    if (header?.origin === 'subagent') {
      throw new DeletionError('NOT_A_CHAT', 'Subagent sessions cannot be deleted from the chat list.', 403)
    }
    if (snapshot !== undefined) sessionDirectoryFromSnapshot(snapshot)

    // Validation and the liveness check finish before the first mutation.
    if (agent !== undefined) await this.assertLiveAgentIdle(id, agent)
    await this.assertNoBackgroundActivity(id)

    let closedLiveAgent = false
    if (agent !== undefined) {
      if (!this.closer?.canClose?.(id, agent)) {
        throw new DeletionError(
          'LIVE_AGENT_CLOSE_UNAVAILABLE',
          'This open chat cannot be closed safely by the installed lifecycle adapter. Nothing was deleted.',
          409,
        )
      }
      try {
        await this.closer.close(id, agent)
      } catch (error) {
        throw new DeletionError(
          'AGENT_CLOSE_FAILED',
          'DeepSeek Harness could not close the open chat. Nothing was deleted.',
          500,
          {},
          { cause: error },
        )
      }
      closedLiveAgent = true
      if (agents?.get?.(id) !== undefined || service(this.ctx, 'sessions')?.get?.(id) !== undefined) {
        throw new DeletionError(
          'AGENT_CLOSE_FAILED',
          'The chat is still open in memory after the close request. Nothing was deleted.',
          500,
        )
      }
      // A blank live session may have materialized during graceful teardown.
      snapshot = await persistence.stat(id)
      agent = undefined
    }

    const directory = snapshot === undefined ? null : sessionDirectoryFromSnapshot(snapshot)
    let removedDirectory = false
    if (directory !== null) {
      try {
        const info = await this.fs.lstat(directory)
        if (info.isSymbolicLink() || !info.isDirectory()) {
          throw new DeletionError(
            'UNSAFE_STORAGE_PATH',
            'The chat storage directory did not have the expected type; nothing was deleted.',
            409,
          )
        }
        await this.fs.rm(directory, { recursive: true, force: false, maxRetries: 4, retryDelay: 50 })
        removedDirectory = true
      } catch (error) {
        if (error instanceof DeletionError) throw error
        if (error?.code !== 'ENOENT') {
          throw new DeletionError(
            'STORAGE_DELETE_FAILED',
            'DeepSeek Harness could not remove the stored chat files.',
            500,
            {},
            { cause: error },
          )
        }
      }
    }

    // The primary record is now gone. Every remaining step is metadata cleanup:
    // report any failure as a warning so the caller knows deletion itself succeeded.
    const warnings = []
    const warn = (kind, error) => {
      if (!warnings.includes(kind)) warnings.push(kind)
      this.logger.warn?.(`delete-chats: ${kind} cleanup warning for a deleted chat: ${String(error)}`)
    }

    let persistedAfter = snapshot
    try {
      persistedAfter = await persistence.stat(id)
    } catch (error) {
      warn('storage-verification', error)
    }
    if (persistedAfter !== undefined) {
      warn('storage-verification', 'chat artifact was still visible after removal')
    }

    await this.cleanupWorkspace(id, warn)
    await this.cleanupProjectionCache(id, warn)
    await this.cleanupSearchIndex(warn)

    try {
      if (typeof this.ctx.emit !== 'function') throw new Error('context cannot emit removal notice')
      this.ctx.emit('api-session/removed', id)
    } catch (error) {
      warn('ui-notice', error)
    }

    return {
      ok: true,
      sessionId: id,
      closedLiveAgent,
      removedSessionDirectory: removedDirectory,
      warnings,
    }
  }

  async assertLiveAgentIdle(id, agent) {
    if (agent.status !== 'idle') {
      throw new DeletionError(
        'SESSION_RUNNING',
        'This chat is still working. Stop it and wait for it to finish before deleting it.',
        409,
      )
    }
    if ((agent.inbox?.nextTurn?.length ?? 0) > 0 || (agent.inbox?.nextStep?.length ?? 0) > 0) {
      throw new DeletionError(
        'SESSION_HAS_PENDING_INPUT',
        'This chat has queued messages that have not run yet. Remove them before deleting it.',
        409,
      )
    }
    const quiescent = await waitForQuiescence(agent, this.idleTimeoutMs)
    if (!quiescent || agentsAfterWait(service(this.ctx, 'agents'), id)?.status === 'running') {
      throw new DeletionError(
        'SESSION_BUSY',
        'This chat is finishing internal work. Wait a moment and try again.',
        409,
      )
    }
    if (agentsAfterWait(service(this.ctx, 'agents'), id) !== agent) {
      throw new DeletionError('SESSION_CHANGED', 'This chat changed while it was being checked. Try again.', 409)
    }
  }

  async assertNoBackgroundActivity(id) {
    if (typeof this.ctx.waterfall !== 'function') {
      throw new DeletionError('SERVICE_UNAVAILABLE', 'Background-work checks are not available.', 503)
    }
    let activity
    try {
      activity = await this.ctx.waterfall(
        'workspace/session-activity',
        { sessionId: id },
        () => Promise.resolve([]),
      )
    } catch (error) {
      throw new DeletionError(
        'ACTIVITY_CHECK_FAILED',
        'DeepSeek Harness could not check for running work. Nothing was deleted.',
        503,
        {},
        { cause: error },
      )
    }
    const kinds = activityKinds(activity)
    if (kinds.length > 0) {
      throw new DeletionError(
        'SESSION_ACTIVE',
        'This chat still has active work or scheduled tasks. Finish or remove them before deleting it.',
        409,
        { activityKinds: kinds },
      )
    }
  }

  async cleanupWorkspace(id, warn) {
    const registry = service(this.ctx, 'workspaceRegistry')
    if (registry === undefined) {
      warn('workspace-registry', 'workspace registry is unavailable')
      return
    }
    try {
      await registry.unpinSession(id)
    } catch (error) {
      warn('workspace-pin', error)
    }
    try {
      await registry.unarchiveSession(id)
    } catch (error) {
      warn('workspace-archive', error)
    }
    for (const workspace of registry.list?.() ?? []) {
      if (!workspace.sessionIds?.includes(id)) continue
      try {
        await workspace.detachSession(id)
      } catch (error) {
        warn('workspace-membership', error)
      }
    }
  }

  async cleanupProjectionCache(id, warn) {
    try {
      const facility = service(this.ctx, 'storageDomain')
      const domain = facility?.get?.('session_projcache')
      if (domain === undefined) return
      const table = domain.table('sessions')
      await table.delete(id)
      // A disposal checkpoint may still be landing on the domain's write chain.
      // The second delete is queued after any such write and is a no-op otherwise.
      await this.delay(this.cacheSettleMs)
      await table.delete(id)
    } catch (error) {
      warn('projection-cache', error)
    }
  }

  async cleanupSearchIndex(warn) {
    try {
      const query = service(this.ctx, 'sessionQuery')
      if (query === undefined || typeof query.searchSessions !== 'function') return
      await query.searchSessions({ query: '__dsh_chat_deletion_reconcile__', limit: 1 })
    } catch (error) {
      if (error?.code === 'SESSION_QUERY_SEARCH_DISABLED') return
      warn('search-index', error)
    }
  }
}

function agentsAfterWait(agents, id) {
  return agents?.get?.(id)
}

/** Read and validate a JSON request body with a hard size bound. */
export async function readJsonRequest(request) {
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/json') {
    throw new DeletionError('UNSUPPORTED_MEDIA_TYPE', 'Send a JSON request body.', 415)
  }
  let text
  try {
    text = await request.text()
  } catch (error) {
    throw new DeletionError('INVALID_REQUEST', 'The request body could not be read.', 400, {}, { cause: error })
  }
  if (text.length > MAX_REQUEST_BYTES) {
    throw new DeletionError('REQUEST_TOO_LARGE', 'The request body is too large.', 413)
  }
  let body
  try {
    body = JSON.parse(text)
  } catch (error) {
    throw new DeletionError('INVALID_REQUEST', 'The request body is not valid JSON.', 400, {}, { cause: error })
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new DeletionError('INVALID_REQUEST', 'The request body must be a JSON object.', 400)
  }
  return body
}

/** JSON response helper: API data is private and never cached. */
export function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

/** Map a service failure to a private, non-leaking HTTP response. */
export function errorResponse(error, logger = console) {
  if (error instanceof DeletionError) {
    return jsonResponse(error.status, {
      ok: false,
      error: { code: error.code, message: error.message, details: error.details },
    })
  }
  logger.error?.(`delete-chats: internal error: ${String(error?.message ?? error)}`)
  return jsonResponse(500, {
    ok: false,
    error: { code: 'INTERNAL_ERROR', message: 'The chat could not be deleted because of an internal error.' },
  })
}

/** Create the authenticated HTTP handler mounted at one exact API path. */
export function createRouteHandler(deleter, operation, logger = console) {
  return async (request) => {
    try {
      const body = await readJsonRequest(request)
      const sessionId = normalizeSessionId(body.sessionId)
      const result = operation === 'preflight'
        ? await deleter.preflight(sessionId)
        : await deleter.delete(sessionId)
      return jsonResponse(200, result)
    } catch (error) {
      return errorResponse(error, logger)
    }
  }
}
