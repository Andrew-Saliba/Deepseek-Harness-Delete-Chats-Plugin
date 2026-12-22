/** Host half: authenticated deletion API and version-pinned idle-agent closer. */

import { createAgentCloser } from './lib/agent-closer.js'
import {
  ChatDeleter,
  createRouteHandler,
  errorResponse,
} from './lib/deletion.js'

export const inject = ['connection']

/**
 * Register the plugin-owned API routes and lifecycle adapter.
 * @param {any} ctx Cordis Context from the profile loader.
 */
export function apply(ctx) {
  const closer = createAgentCloser(ctx)
  ctx.effect(() => () => closer.dispose(), 'delete-chats: AgentLoop adapter')

  const logger = ctx.logger ?? console
  const deleter = new ChatDeleter(ctx, { closer })

  const routes = [
    {
      path: '/api/chat-deletion/preflight',
      handler: createRouteHandler(deleter, 'preflight', logger),
      label: 'delete-chats: preflight route',
    },
    {
      path: '/api/chat-deletion',
      handler: createRouteHandler(deleter, 'delete', logger),
      label: 'delete-chats: delete route',
    },
  ]

  for (const { path, handler, label } of routes) {
    ctx.effect(() => ctx.connection.fetch.register({
      path,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: request => handler(request).catch(error => errorResponse(error, logger)),
    }), label)
  }
}
