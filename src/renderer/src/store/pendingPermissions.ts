import { create } from 'zustand'

export type PermissionRequest = {
  tool_id: string
  tool_name: string
  input: Record<string, unknown>
  originalContent?: string | null
  /** An agent this chat handed work to is asking: its CLI and model. */
  delegate?: string
  /** The chat the answer goes to, when that is not the one showing it. */
  respondTo?: string
  /** The chat showing it. */
  nyraSessionId?: string
}

/**
 * Which chats have a permission prompt open, and for which tool.
 *
 * The queue itself stays in `Chat`, which owns answering it. This is the part
 * the rest of the app reads: the sidebar, because a chat stopped on "Allow
 * Bash?" looks idle from the rail otherwise, and the side panel's permission
 * tab, which shows the whole diff of the prompt the composer is asking about.
 * Not persisted, for the reason `running` is not: a prompt does not survive a
 * reload.
 */
interface PendingPermissionsState {
  /** Session id → the tool of the first prompt queued for it. */
  bySession: Record<string, string>
  /** Every prompt, in the order they arrived. */
  queue: readonly PermissionRequest[]
  publish: (queue: readonly PermissionRequest[]) => void
}

export const usePendingPermissionsStore = create<PendingPermissionsState>((set) => ({
  bySession: {},
  queue: [],
  publish: (queue) => {
    const bySession: Record<string, string> = {}
    for (const p of queue) {
      if (p.nyraSessionId && !bySession[p.nyraSessionId]) bySession[p.nyraSessionId] = p.tool_name
    }
    set({ bySession, queue })
  }
}))
