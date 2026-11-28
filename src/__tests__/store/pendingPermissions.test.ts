import { beforeEach, describe, expect, it } from 'vitest'
import { usePendingPermissionsStore, type PermissionRequest } from '@renderer/store/pendingPermissions'

const ask = (tool_name: string, nyraSessionId?: string): PermissionRequest => ({
  tool_id: `${tool_name}-${nyraSessionId ?? 'none'}`,
  tool_name,
  input: {},
  nyraSessionId
})

describe('pending permissions', () => {
  beforeEach(() => usePendingPermissionsStore.setState({ bySession: {}, queue: [] }))

  it('keeps the first prompt queued for each chat', () => {
    usePendingPermissionsStore.getState().publish([ask('Bash', 'a'), ask('Edit', 'a'), ask('Write', 'b')])
    expect(usePendingPermissionsStore.getState().bySession).toEqual({ a: 'Bash', b: 'Write' })
  })

  it('leaves out a prompt that belongs to no chat', () => {
    usePendingPermissionsStore.getState().publish([ask('Bash')])
    expect(usePendingPermissionsStore.getState().bySession).toEqual({})
  })

  it('clears a chat once its queue empties', () => {
    const { publish } = usePendingPermissionsStore.getState()
    publish([ask('Bash', 'a')])
    publish([])
    expect(usePendingPermissionsStore.getState().bySession).toEqual({})
    expect(usePendingPermissionsStore.getState().queue).toEqual([])
  })

  it('keeps every prompt for the side panel to find by tool id', () => {
    const queue = [ask('Bash', 'a'), ask('Edit', 'a')]
    usePendingPermissionsStore.getState().publish(queue)
    expect(usePendingPermissionsStore.getState().queue.map((p) => p.tool_id)).toEqual(['Bash-a', 'Edit-a'])
  })
})
