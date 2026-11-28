import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PermissionDock from '@renderer/components/PermissionDock'
import { useSessionsStore } from '@renderer/store/sessions'
import type { PermissionRequest } from '@renderer/store/pendingPermissions'

const edit: PermissionRequest = {
  tool_id: 't1',
  tool_name: 'Edit',
  input: { file_path: '/repo/scripts/audit.py', old_string: 'return items\n', new_string: 'return dedupe(items)\n' },
  nyraSessionId: 'chat-1'
}

function dock(props: Partial<React.ComponentProps<typeof PermissionDock>> = {}) {
  const handlers = {
    onAllow: vi.fn(),
    onDeny: vi.fn(),
    onDenyWithNote: vi.fn(),
    onAllowAll: vi.fn(),
    onAlwaysAllow: vi.fn()
  }
  render(<PermissionDock sessionId="chat-1" permission={edit} count={1} text="" {...handlers} {...props} />)
  return handlers
}

describe('the permission dock', () => {
  beforeEach(() => {
    useSessionsStore.setState({ sessions: [], activeSessionId: 'chat-1' })
  })

  it('shows the file, what changed, and the head of the diff', () => {
    dock()
    expect(screen.getByText('Allow this edit?')).toBeTruthy()
    expect(screen.getByText('audit.py')).toBeTruthy()
    expect(screen.getByText('+1')).toBeTruthy()
    expect(screen.getByText('return dedupe(items)')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Always allow Edit' })).toBeTruthy()
  })

  it('allows on Enter from outside a field', () => {
    const h = dock()
    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(h.onAllow).toHaveBeenCalledTimes(1)
  })

  it('denies on Escape', () => {
    const h = dock()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(h.onDeny).toHaveBeenCalledTimes(1)
  })

  it('turns into deny-with-note once something is typed, and leaves Enter to the composer', () => {
    const h = dock({ text: 'use the SDK' })
    expect(screen.getByText('Your note goes back to Claude as the reason.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deny with note' }))
    expect(h.onDenyWithNote).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(h.onAllow).not.toHaveBeenCalled()
  })

  it('takes no note for a delegated agent, whose denial is its own', () => {
    dock({ permission: { ...edit, respondTo: 'child', delegate: 'Codex' }, text: 'nope' })
    expect(screen.queryByRole('button', { name: 'Deny with note' })).toBeNull()
    expect(screen.getByText('from Codex')).toBeTruthy()
  })

  it('offers allow-all with more than one waiting', () => {
    const h = dock({ count: 3 })
    expect(screen.getByText('1 of 3')).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 'Enter', metaKey: true })
    expect(h.onAllowAll).toHaveBeenCalledTimes(1)
  })

  it('leaves the keys to a dialog open on top', () => {
    const h = dock()
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('data-state', 'open')
    document.body.appendChild(dialog)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    dialog.remove()
    expect(h.onDeny).not.toHaveBeenCalled()
  })

  it('folds to one line and opens again', () => {
    dock()
    fireEvent.click(screen.getByRole('button', { name: 'Fold' }))
    expect(screen.queryByText('return dedupe(items)')).toBeNull()
    fireEvent.click(screen.getByText('Review'))
    expect(screen.getByText('return dedupe(items)')).toBeTruthy()
  })
})
