/**
 * Client half of Delete chats.
 *
 * This file is a lazy browser-module factory; it uses only the React runtime
 * supplied by DSH and plain browser APIs. It never imports Harness Client
 * packages. The menu contribution uses the public legacy Session-row slot and
 * the dialog uses the frame-level overlay slot with DSH theme tokens.
 */
window.__ModuleLoader__.load({
  id: 'dsh-delete-chats',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } = React
    const NS = 'chatDeletion'

    const en = {
      'menu.delete': 'Delete chat…',
      'dialog.title': 'Permanently delete this chat?',
      'dialog.description': '“{title}” will be permanently removed from DeepSeek Harness. This cannot be undone.',
      'dialog.scopeNote': 'Only this chat is deleted. Forks and other chats are separate copies and will remain.',
      'dialog.storageNote': 'Only app-managed chat data is erased. Workspace files, exported logs, and app attachment copies are not removed.',
      'dialog.checking': 'Checking whether this chat can be deleted…',
      'dialog.deleting': 'Deleting chat…',
      'dialog.close': 'Close',
      'dialog.cancel': 'Cancel',
      'dialog.delete': 'Delete permanently',
      'dialog.deletingAction': 'Deleting…',
      'dialog.retry': 'Try again',
      'dialog.closeAndCheck': 'Close and check chat list',
      'dialog.dismissNotice': 'Dismiss notification',
      'dialog.archivedNotDeleted': 'The chat was archived but not deleted. You can restore it from the archived list.',
      'failure.sessionRunning': 'This chat is still working. Stop it and wait until it finishes, then try again.',
      'failure.pendingInput': 'This chat has queued messages that have not run yet. Clear them before deleting it.',
      'failure.busy': 'This chat is finishing internal work. Wait a moment and try again.',
      'failure.changed': 'This chat changed while it was being checked. Try again.',
      'failure.sessionActive': 'This chat still has active work or scheduled tasks. Finish or remove them before deleting it.',
      'failure.sessionActiveKinds': 'This chat still has active work or scheduled tasks ({kinds}). Finish or remove them before deleting it.',
      'failure.closeUnavailable': 'The installed version of Delete chats cannot safely close this open chat. Nothing was deleted.',
      'failure.unsupportedStorage': 'This chat uses a storage backend that Delete chats does not support. Nothing was deleted.',
      'failure.unsafeStorage': 'This chat uses a storage layout that Delete chats cannot safely remove. Nothing was deleted.',
      'failure.notFound': 'This chat no longer exists.',
      'failure.notAChat': 'Subagent sessions cannot be deleted from the chat list.',
      'failure.service': 'A required DeepSeek Harness service is unavailable. Nothing was deleted.',
      'failure.closeFailed': 'DeepSeek Harness could not close the open chat. Nothing was deleted.',
      'failure.storageDelete': 'DeepSeek Harness could not remove the stored chat files.',
      'failure.internal': 'The chat could not be deleted because of an internal error.',
      'failure.network': 'Could not reach DeepSeek Harness. The chat may have been deleted; check the chat list before retrying.',
      'failure.http': 'DeepSeek Harness did not return a usable response. The chat may have been deleted; check the chat list before retrying.',
      'failure.generic': 'The chat could not be deleted. Try again.',
      'failure.archiveActive': 'This chat is still working. Stop it and wait until it finishes, then try again.',
      'failure.archiveFailed': 'DeepSeek Harness could not prepare this chat for deletion. Nothing was deleted.',
      'notice.deleted': '“{title}” was permanently deleted.',
      'notice.deletedWarnings': '“{title}” was deleted. Some app metadata could not be refreshed and may clear after a restart.',
      'notice.untitled': 'This chat',
      'kind.turn': 'a running turn',
      'kind.subagent': 'subagents',
      'kind.job': 'background jobs',
      'kind.schedule': 'scheduled tasks',
    }

    const zh = {
      'menu.delete': '删除聊天…',
      'dialog.title': '永久删除此聊天？',
      'dialog.description': '“{title}”将从 DeepSeek Harness 中永久移除。此操作无法撤销。',
      'dialog.scopeNote': '仅删除此聊天。分叉和其他聊天是独立副本，不会被删除。',
      'dialog.storageNote': '只清除由应用管理的聊天数据。工作区文件、导出的日志和应用附件副本不会被删除。',
      'dialog.checking': '正在检查此聊天是否可以删除…',
      'dialog.deleting': '正在删除聊天…',
      'dialog.close': '关闭',
      'dialog.cancel': '取消',
      'dialog.delete': '永久删除',
      'dialog.deletingAction': '正在删除…',
      'dialog.retry': '重试',
      'dialog.closeAndCheck': '关闭并检查聊天列表',
      'dialog.dismissNotice': '关闭通知',
      'dialog.archivedNotDeleted': '该聊天已归档但未删除。你可以从已归档列表恢复它。',
      'failure.sessionRunning': '此聊天仍在工作。请停止并等待其完成后再试。',
      'failure.pendingInput': '此聊天还有尚未运行的排队消息。请先清除它们再删除。',
      'failure.busy': '此聊天正在完成内部工作。请稍候再试。',
      'failure.changed': '检查期间此聊天发生了变化。请重试。',
      'failure.sessionActive': '此聊天仍有活动中的工作或定时任务。请先完成或移除它们再删除。',
      'failure.sessionActiveKinds': '此聊天仍有活动中的工作或定时任务（{kinds}）。请先完成或移除它们再删除。',
      'failure.closeUnavailable': '已安装的“删除聊天”无法安全关闭此打开的聊天。未删除任何内容。',
      'failure.unsupportedStorage': '此聊天使用的存储后端不受“删除聊天”支持。未删除任何内容。',
      'failure.unsafeStorage': '此聊天使用的存储布局无法由“删除聊天”安全移除。未删除任何内容。',
      'failure.notFound': '此聊天已不存在。',
      'failure.notAChat': '无法从聊天列表中删除子智能体会话。',
      'failure.service': '所需的 DeepSeek Harness 服务不可用。未删除任何内容。',
      'failure.closeFailed': 'DeepSeek Harness 无法关闭此打开的聊天。未删除任何内容。',
      'failure.storageDelete': 'DeepSeek Harness 无法移除已存储的聊天文件。',
      'failure.internal': '由于内部错误，无法删除此聊天。',
      'failure.network': '无法连接到 DeepSeek Harness。该聊天可能已被删除；重试前请检查聊天列表。',
      'failure.http': 'DeepSeek Harness 未返回可用的响应。该聊天可能已被删除；重试前请检查聊天列表。',
      'failure.generic': '无法删除此聊天。请重试。',
      'failure.archiveActive': '此聊天仍在工作。请停止并等待其完成后再试。',
      'failure.archiveFailed': 'DeepSeek Harness 无法准备删除此聊天。未删除任何内容。',
      'notice.deleted': '“{title}”已永久删除。',
      'notice.deletedWarnings': '“{title}”已删除。部分应用元数据未能刷新，重启后可能会清除。',
      'notice.untitled': '此聊天',
      'kind.turn': '进行中的回合',
      'kind.subagent': '子智能体',
      'kind.job': '后台任务',
      'kind.schedule': '定时任务',
    }

    const FAILURE_KEYS = {
      SESSION_RUNNING: 'failure.sessionRunning',
      SESSION_HAS_PENDING_INPUT: 'failure.pendingInput',
      SESSION_BUSY: 'failure.busy',
      SESSION_CHANGED: 'failure.changed',
      SESSION_ACTIVE: 'failure.sessionActive',
      LIVE_AGENT_CLOSE_UNAVAILABLE: 'failure.closeUnavailable',
      UNSUPPORTED_STORAGE: 'failure.unsupportedStorage',
      UNSAFE_STORAGE_PATH: 'failure.unsafeStorage',
      SESSION_NOT_FOUND: 'failure.notFound',
      NOT_A_CHAT: 'failure.notAChat',
      SERVICE_UNAVAILABLE: 'failure.service',
      ACTIVITY_CHECK_FAILED: 'failure.service',
      AGENT_CLOSE_FAILED: 'failure.closeFailed',
      STORAGE_DELETE_FAILED: 'failure.storageDelete',
      INTERNAL_ERROR: 'failure.internal',
      NETWORK_ERROR: 'failure.network',
      HTTP_ERROR: 'failure.http',
    }

    const KNOWN_KINDS = new Set(['turn', 'subagent', 'job', 'schedule'])
    // Only conditions the user can resolve and then re-check. Permanent refusals
    // close with Cancel rather than inviting a pointless retry loop.
    const RECOVERABLE_CODES = new Set([
      'SESSION_RUNNING', 'SESSION_HAS_PENDING_INPUT', 'SESSION_BUSY', 'SESSION_CHANGED',
      'SESSION_ACTIVE', 'SERVICE_UNAVAILABLE', 'ACTIVITY_CHECK_FAILED', 'ARCHIVE_ACTIVE',
    ])
    const CSS = `
.dsh-chat-delete-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: var(--dsh-menu-row-height, 34px);
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-state-error-primary);
  text-align: left;
}
.dsh-chat-delete-item-icon {
  display: inline-flex;
  flex: none;
  width: 14px;
  height: 14px;
  align-items: center;
  justify-content: center;
}
.dsh-chat-delete-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (hover: hover) {
  .dsh-chat-delete-item:hover {
    background: var(--dsw-alias-interactive-bg-hover-danger);
  }
}
.dsh-chat-delete-item:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
  background: var(--dsw-alias-interactive-bg-hover-danger);
}
.dsh-chat-delete-root {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px;
  box-sizing: border-box;
  font-family: inherit;
}
.dsh-chat-delete-mask {
  position: absolute;
  inset: var(--dsh-frame-chrome-top, 0px) 0 0;
  backdrop-filter: var(--dsw-mask-blur);
}
.dsh-chat-delete-mask::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--dsw-alias-bg-mask-1);
}
.dsh-chat-delete-dialog {
  box-sizing: border-box;
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(420px, 100%);
  max-height: 100%;
  padding: 0 0 24px;
  overflow: auto;
  border: 0;
  border-radius: var(--dsw-radius-panel);
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-prominent);
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-delete-dialog:focus { outline: none; }
.dsh-chat-delete-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 22px 24px 12px;
}
.dsh-chat-delete-title {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-delete-warning-icon {
  flex: none;
  margin-top: 3px;
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-chat-delete-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  cursor: pointer;
  color: var(--dsw-alias-label-secondary);
}
@media (hover: hover) {
  .dsh-chat-delete-close:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-chat-delete-description {
  margin: 0;
  padding: 0 24px;
  font-size: 14px;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-delete-note {
  margin: 10px 0 0;
  padding: 0 24px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-chat-delete-status {
  margin: 14px 24px 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-chat-delete-error {
  margin: 14px 24px 0;
  padding: 9px 11px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-interactive-bg-hover);
  font-size: 13px;
  line-height: 19px;
  color: var(--dsw-alias-state-error-primary);
}
.dsh-chat-delete-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 22px;
  padding: 0 24px;
}
.dsh-chat-delete-button {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 36px;
  padding: 0 14px;
  border: 0.5px solid transparent;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsh-button-outline-color, var(--dsw-alias-border-l3));
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
@media (hover: hover) {
  .dsh-chat-delete-button:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-chat-delete-button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.dsh-chat-delete-button:focus-visible,
.dsh-chat-delete-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-chat-delete-button-danger:not(:disabled) {
  color: var(--dsw-alias-state-error-primary);
}
@media (hover: hover) {
  .dsh-chat-delete-button-danger:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover-danger);
  }
}
.dsh-chat-delete-toast {
  pointer-events: auto;
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 1300;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(520px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 10px 10px 10px 14px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-prominent);
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-delete-toast-status {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.dsh-chat-delete-toast-icon {
  display: inline-flex;
  flex: none;
  color: var(--dsw-alias-state-success-primary);
}
.dsh-chat-delete-toast-icon .dsh-chat-delete-warning-icon {
  margin-top: 0;
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-chat-delete-toast-warning .dsh-chat-delete-toast-icon {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-chat-delete-toast-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  cursor: pointer;
  color: var(--dsw-alias-label-secondary);
}
@media (hover: hover) {
  .dsh-chat-delete-toast-close:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-chat-delete-toast-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
@media (prefers-reduced-motion: reduce) {
  .dsh-chat-delete-root * { animation: none !important; transition: none !important; }
}
`

    // One dialog/notice at a time. The snapshot reference is stable between publishes.
    let snapshot = { request: null, notice: null }
    let noticeSequence = 0
    const listeners = new Set()
    const subscribe = (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }
    const getSnapshot = () => snapshot
    const publish = (next) => {
      snapshot = next
      for (const listener of [...listeners]) listener()
    }
    const openRequest = (request) => {
      publish({ request, notice: snapshot.notice })
    }
    const closeRequest = (request) => {
      if (snapshot.request !== request) return
      publish({ request: null, notice: snapshot.notice })
    }
    const showNotice = (message, tone = 'success') => {
      publish({ request: null, notice: { id: ++noticeSequence, message, tone } })
    }
    const dismissNotice = (id) => {
      if (snapshot.notice?.id !== id) return
      publish({ request: snapshot.request, notice: null })
    }

    /** Remember the sidebar control that opened the shared menu, before it unmounts. */
    function captureMenuTrigger() {
      const active = document.activeElement
      if (active instanceof HTMLElement
        && active.matches('[aria-haspopup="menu"], [aria-haspopup="dialog"]')
        && !active.closest('.dsh-chat-delete-root')) return active
      const expanded = [...document.querySelectorAll('[aria-haspopup="menu"][aria-expanded="true"], [aria-haspopup="dialog"][aria-expanded="true"]')]
        .filter(element => !element.closest('.dsh-chat-delete-root'))
      return expanded.length === 1 ? expanded[0] : null
    }

    /** A stable, visible sidebar control that survives removal of one chat row. */
    function sidebarFocusTarget() {
      for (const region of document.querySelectorAll('aside, nav, [role="navigation"]')) {
        if (region.closest('.dsh-chat-delete-root')) continue
        for (const control of region.querySelectorAll('button:not(:disabled), [role="menuitem"]:not([aria-disabled="true"])')) {
          if (control.closest('.dsh-chat-delete-root') || control.getClientRects().length === 0) continue
          return control
        }
      }
      return null
    }

    const DangerIcon = ({ size = 14 }) => h('svg', {
      width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
    },
      h('path', { d: 'M2.75 4.5h10.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
      h('path', { d: 'M6 4.5V3.4c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v1.1', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
      h('path', { d: 'M4.1 4.5l.55 7.35c.05.7.63 1.25 1.33 1.25h4.04c.7 0 1.28-.55 1.33-1.25L11.9 4.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' }),
      h('path', { d: 'M6.6 7v3.6M9.4 7v3.6', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
    )

    const WarningIcon = () => h('svg', {
      width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true, className: 'dsh-chat-delete-warning-icon',
    },
      h('path', { d: 'M9 2.4 16.2 14.8c.35.6-.08 1.35-.78 1.35H2.58c-.7 0-1.13-.75-.78-1.35L9 2.4Z', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' }),
      h('path', { d: 'M9 6.6v3.9', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      h('circle', { cx: 9, cy: 12.9, r: 0.85, fill: 'currentColor' }),
    )

    const CloseIcon = () => h('svg', {
      width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true,
    },
      h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
    )

    const CheckIcon = () => h('svg', {
      width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
    },
      h('path', { d: 'M2.8 8.3 6.2 11.6 13 4.6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
    )

    async function apiRequest(operation, sessionId) {
      let response
      try {
        response = await fetch(`/api/chat-deletion${operation === 'preflight' ? '/preflight' : ''}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
          credentials: 'same-origin',
          cache: 'no-store',
        })
      } catch {
        return { ok: false, error: { code: 'NETWORK_ERROR', message: 'Could not reach DeepSeek Harness.' } }
      }
      let body
      try {
        body = await response.json()
      } catch {
        body = undefined
      }
      if (body !== null && typeof body === 'object' && typeof body.ok === 'boolean') return body
      return {
        ok: false,
        error: { code: 'HTTP_ERROR', message: `The request failed (HTTP ${response.status}).` },
      }
    }

    function failureText(error, t) {
      const code = error?.code
      if (code === 'SESSION_ACTIVE' && Array.isArray(error.details?.activityKinds) && error.details.activityKinds.length > 0) {
        const activityKinds = error.details.activityKinds
        // Unknown plugin activity families get the localized generic sentence.
        if (activityKinds.every(kind => KNOWN_KINDS.has(kind))) {
          const kinds = [...new Set(activityKinds)].map(kind => t(`kind.${kind}`)).join(', ')
          return t('failure.sessionActiveKinds', { kinds })
        }
        return t('failure.sessionActive')
      }
      const key = FAILURE_KEYS[code]
      if (key !== undefined) return t(key)
      return t('failure.generic')
    }

    function archiveFailureText(reason, t) {
      if (reason?.name === 'WorkspaceArchiveError') return t('failure.archiveActive')
      return t('failure.archiveFailed')
    }

    function DeleteChatMenuItem({ sessionId, displayTitle, useMenuOpenState, t }) {
      const [, setMenuOpen] = useMenuOpenState()
      return h('button', {
        type: 'button',
        role: 'menuitem',
        className: 'dsh-chat-delete-item',
        title: t('menu.delete'),
        onClick: (event) => {
          const returnFocus = captureMenuTrigger()
          setMenuOpen(false)
          openRequest({ sessionId, displayTitle, returnFocus })
        },
      },
        h('span', { className: 'dsh-chat-delete-item-icon', 'aria-hidden': true }, h(DangerIcon)),
        h('span', { className: 'dsh-chat-delete-item-label' }, t('menu.delete')),
      )
    }

    function DeleteChatDialog({ request, t, getUiWorkspace }) {
      const [phase, setPhase] = useState('checking')
      const [error, setError] = useState(null)
      const [errorCode, setErrorCode] = useState(null)
      const [attempt, setAttempt] = useState(0)
      const dialogRef = useRef(null)
      const cancelRef = useRef(null)
      const busyRef = useRef(false)
      const closeRef = useRef(() => {})
      const id = useId()
      const titleId = `${id}-title`
      const descriptionId = `${id}-description`
      const scopeId = `${id}-scope`
      const storageId = `${id}-storage`
      const errorId = `${id}-error`
      const busy = phase === 'deleting'
      busyRef.current = busy

      const close = useCallback(() => {
        if (busyRef.current) return
        closeRequest(request)
      }, [request])
      closeRef.current = close

      useEffect(() => {
        let cancelled = false
        setPhase('checking')
        setError(null)
        setErrorCode(null)
        apiRequest('preflight', request.sessionId).then(result => {
          if (cancelled) return
          if (result.ok) {
            setPhase('ready')
          } else {
            setPhase('blocked')
            setErrorCode(result.error?.code ?? 'UNKNOWN')
            setError(failureText(result.error, t))
          }
        })
        return () => { cancelled = true }
      }, [request.sessionId, attempt, t])

      // Modal keyboard layer: initial focus on the safe action, Escape closes
      // while idle, and Tab stays inside.
      useEffect(() => {
        const dialog = dialogRef.current
        if (dialog === null) return undefined
        const previous = document.activeElement
        const origin = request.returnFocus
        const cancel = cancelRef.current
        if (cancel !== null && !dialog.contains(document.activeElement)) cancel.focus()
        const onKeyDown = (event) => {
          if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
          if (event.key === 'Escape') {
            event.preventDefault()
            if (!busyRef.current) closeRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const focusable = [...dialog.querySelectorAll('button:not(:disabled)')]
          if (focusable.length === 0) {
            event.preventDefault()
            dialog.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          if (document.activeElement === dialog || !dialog.contains(document.activeElement)) {
            event.preventDefault()
            ;(event.shiftKey ? last : first).focus()
          } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('keydown', onKeyDown)
          // The shared menu has already unmounted its item. Wait for the same
          // commit to remove/retain the sidebar row, then return focus to the
          // menu trigger when it still exists, otherwise to a stable sidebar
          // control, and finally to the deletion notice's dismiss button.
          window.setTimeout(() => {
            for (const target of [origin, previous]) {
              if (!(target instanceof HTMLElement) || !target.isConnected
                || target === document.body || target.getClientRects().length === 0) continue
              target.focus({ preventScroll: true })
              if (document.activeElement === target) return
            }
            const fallback = sidebarFocusTarget()
              ?? document.querySelector('.dsh-chat-delete-toast-close')
            if (fallback instanceof HTMLElement && fallback.isConnected) fallback.focus({ preventScroll: true })
          }, 0)
        }
      }, [])

      // Async transitions can remove the control that held focus. Put it back
      // on the safe action whenever a check, refusal, or failure is shown.
      useEffect(() => {
        if (!['checking', 'blocked', 'failed', 'uncertain'].includes(phase)) return
        const cancel = cancelRef.current
        if (cancel !== null && cancel.isConnected && !cancel.disabled) cancel.focus({ preventScroll: true })
      }, [phase])

      const confirm = useCallback(async () => {
        if (busyRef.current || phase !== 'ready') return
        busyRef.current = true
        setPhase('deleting')
        setError(null)
        setErrorCode(null)
        try {
          // Archive first: it cancels no work and clears the main view if this is
          // the open chat. The Host removal below deletes the durable archive entry too.
          const uiWorkspace = getUiWorkspace()
          if (uiWorkspace === undefined) throw new Error('Workspace navigation is unavailable. Nothing was deleted.')
          await uiWorkspace.archiveSession(request.sessionId)
        } catch (reason) {
          busyRef.current = false
          setPhase('failed')
          setErrorCode(reason?.name === 'WorkspaceArchiveError' ? 'ARCHIVE_ACTIVE' : 'ARCHIVE_FAILED')
          setError(archiveFailureText(reason, t))
          return
        }
        const result = await apiRequest('delete', request.sessionId)
        busyRef.current = false
        if (result.ok) {
          const warning = Array.isArray(result.warnings) && result.warnings.length > 0
          const title = request.displayTitle || t('notice.untitled')
          showNotice(t(warning ? 'notice.deletedWarnings' : 'notice.deleted', { title }), warning ? 'warning' : 'success')
          return
        }
        const code = result.error?.code ?? 'UNKNOWN'
        const base = failureText(result.error, t)
        setErrorCode(code)
        if (code === 'NETWORK_ERROR' || code === 'HTTP_ERROR') {
          // The request may have completed on the Host after the response was
          // lost. Do not arm a destructive retry until the user checks the list.
          setPhase('uncertain')
          setError(base)
        } else {
          setPhase('failed')
          setError(`${base} ${t('dialog.archivedNotDeleted')}`)
        }
      }, [phase, request, t, getUiWorkspace])

      let statusLine = null
      if (phase === 'checking') statusLine = h('div', { className: 'dsh-chat-delete-status', role: 'status' }, t('dialog.checking'))
      if (phase === 'deleting') statusLine = h('div', { className: 'dsh-chat-delete-status', role: 'status' }, t('dialog.deleting'))

      return h('div', { className: 'dsh-chat-delete-root', role: 'presentation' },
        h('div', { className: 'dsh-chat-delete-mask', 'aria-hidden': true, onClick: close }),
        h('div', {
          ref: dialogRef,
          className: 'dsh-chat-delete-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
          'aria-describedby': `${descriptionId} ${scopeId} ${storageId}${error !== null ? ` ${errorId}` : ''}`,
          'aria-busy': busy,
          tabIndex: -1,
        },
          h('div', { className: 'dsh-chat-delete-header' },
            h('h2', { id: titleId, className: 'dsh-chat-delete-title' }, h(WarningIcon), t('dialog.title')),
            h('button', {
              type: 'button', className: 'dsh-chat-delete-close', 'aria-label': t('dialog.close'), disabled: busy, onClick: close,
            }, h(CloseIcon)),
          ),
          h('p', { id: descriptionId, className: 'dsh-chat-delete-description' }, t('dialog.description', { title: request.displayTitle })),
          h('p', { id: scopeId, className: 'dsh-chat-delete-note' }, t('dialog.scopeNote')),
          h('p', { id: storageId, className: 'dsh-chat-delete-note' }, t('dialog.storageNote')),
          statusLine,
          error !== null && h('div', { id: errorId, className: 'dsh-chat-delete-error', role: 'alert' }, error),
          h('div', { className: 'dsh-chat-delete-footer' },
            phase === 'uncertain'
              ? h('button', {
                  ref: cancelRef, type: 'button', className: 'dsh-chat-delete-button', onClick: close,
                }, t('dialog.closeAndCheck'))
              : h('button', {
                  ref: cancelRef, type: 'button', className: 'dsh-chat-delete-button', disabled: busy, onClick: close,
                }, t('dialog.cancel')),
            (phase === 'blocked' || phase === 'failed') && RECOVERABLE_CODES.has(errorCode) && h('button', {
              type: 'button', className: 'dsh-chat-delete-button', onClick: () => setAttempt(value => value + 1),
            }, t('dialog.retry')),
            phase === 'ready' && h('button', {
              type: 'button', className: 'dsh-chat-delete-button dsh-chat-delete-button-danger', onClick: confirm,
            }, t('dialog.delete')),
            phase === 'deleting' && h('button', {
              type: 'button', className: 'dsh-chat-delete-button dsh-chat-delete-button-danger', disabled: true,
            }, t('dialog.deletingAction')),
          ),
        ),
      )
    }

    function DeleteNotice({ notice, t }) {
      const persistent = notice.tone === 'warning'
      const [paused, setPaused] = useState(false)
      useEffect(() => {
        if (persistent || paused) return undefined
        // Success stays long enough to read and pauses while hovered or focused.
        // Metadata warnings stay until explicitly dismissed.
        const timer = setTimeout(() => dismissNotice(notice.id), 8000)
        return () => clearTimeout(timer)
      }, [notice.id, persistent, paused])
      const dismiss = () => {
        const fallback = sidebarFocusTarget()
        dismissNotice(notice.id)
        if (fallback !== null) {
          window.setTimeout(() => {
            if (fallback.isConnected) fallback.focus({ preventScroll: true })
          }, 0)
        }
      }
      return h('div', {
        className: `dsh-chat-delete-toast${notice.tone === 'warning' ? ' dsh-chat-delete-toast-warning' : ''}`,
        onMouseEnter: () => setPaused(true),
        onMouseLeave: () => setPaused(false),
        onFocus: () => setPaused(true),
        onBlur: (event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setPaused(false)
        },
      },
        h('div', { className: 'dsh-chat-delete-toast-status', role: 'status', 'aria-live': 'polite', 'aria-atomic': true },
          h('span', { className: 'dsh-chat-delete-toast-icon' }, notice.tone === 'warning' ? h(WarningIcon) : h(CheckIcon)),
          h('span', null, notice.message),
        ),
        h('button', {
          type: 'button',
          className: 'dsh-chat-delete-toast-close',
          'aria-label': t('dialog.dismissNotice'),
          title: t('dialog.dismissNotice'),
          onClick: dismiss,
        }, h(CloseIcon)),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        // uiWorkspace is an optional peer: look it up only when the user confirms.
        const getUiWorkspace = () => ctx.get('uiWorkspace')
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'delete-chats: locale')
        ctx.effect(() => () => {
          // Drop any transient UI state when the plugin reloads or unloads.
          publish({ request: null, notice: null })
        }, 'delete-chats: client state')

        function DeleteChatOverlay() {
          const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
          return h(React.Fragment, null,
            h('style', { 'data-dsh-plugin': NS }, CSS),
            state.request !== null && h(DeleteChatDialog, { key: state.request.sessionId, request: state.request, t, getUiWorkspace }),
            state.notice !== null && h(DeleteNotice, { key: state.notice.id, notice: state.notice, t }),
          )
        }

        const MenuItem = (props) => h(DeleteChatMenuItem, { ...props, t })
        MenuItem.displayName = 'DeleteChatMenuItem'

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'delete-chats',
          order: 550,
          label: () => t('menu.delete'),
        }, MenuItem))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'delete-chats-dialog',
          order: 550,
        }, DeleteChatOverlay))
      },
    }
  },
})
