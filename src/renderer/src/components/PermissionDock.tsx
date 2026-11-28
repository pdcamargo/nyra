import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, PanelRightOpen, ShieldQuestion } from 'lucide-react'
import { DockButton } from './QuestionDock'
import { buildDiffFromToolInput } from '../utils/diff'
import { cwdForSession, useSessionsStore } from '../store/sessions'
import type { PermissionRequest } from '../store/pendingPermissions'
import { basename, dirname, relativeTo } from '../lib/paths'
import { formatChord, isEditableTarget } from '../lib/keys'
import { shortToolName } from '../lib/sidebarStatus'
import { openPermissionInPanel } from '../lib/openFile'
import {
  diffPreview,
  inputPreview,
  permissionHeadline,
  permissionKey,
  type PreviewLine
} from '../lib/permissionPreview'

/**
 * "Allow this edit?", as the top of the composer.
 *
 * This was a modal, and the modal was the wrong shape twice over: it covered
 * the reply that explains the change, and it sized itself to the diff, so a long
 * line pushed its buttons off the right edge. Here it sits where the plan, the
 * question and the chat request sit — the turn is held on it the same way — and
 * shows the head of the diff, with the whole of it a click away in the side
 * panel.
 *
 * The composer below is the "no, because": anything typed there goes back as
 * the reason, and the buttons change to say so. Not for a delegated agent's
 * prompt, whose denial is that agent's to handle — there is no conversation
 * here for the note to go to.
 */
export default function PermissionDock({
  sessionId,
  permission,
  count,
  text,
  onAllow,
  onDeny,
  onDenyWithNote,
  onAllowAll,
  onAlwaysAllow
}: {
  sessionId: string
  permission: PermissionRequest
  /** Prompts waiting in this chat, this one included. */
  count: number
  /** What is in the composer: the note a denial carries. */
  text: string
  onAllow: () => void
  onDeny: () => void
  /** Send what is in the composer as the reason. */
  onDenyWithNote: () => void
  onAllowAll?: () => void
  onAlwaysAllow?: () => void
}): React.JSX.Element {
  const tool = permission.tool_name
  const diff = useMemo(
    () => buildDiffFromToolInput(tool, permission.input, permission.originalContent),
    [tool, permission.input, permission.originalContent]
  )
  const preview = useMemo(() => (diff ? diffPreview(diff.original, diff.modified) : null), [diff])
  const cwd = useSessionsStore((s) => cwdForSession(s, sessionId))

  // Folded down to its header so the reply above can be read in full. Open
  // again for every new prompt.
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => setCollapsed(false), [permission.tool_id])

  const takesNote = !permission.respondTo
  const note = takesNote ? text.trim() : ''
  const canAllowAll = count > 1 && !!onAllowAll

  // Enter and Escape answer from anywhere that is not typing into something
  // else. Capture phase and stopImmediatePropagation, so the global Escape
  // (stop the turn) and the composer's own Enter do not also see the key.
  const latest = useRef({ onAllow, onDeny, onAllowAll, text, canAllowAll })
  useEffect(() => {
    latest.current = { onAllow, onDeny, onAllowAll, text, canAllowAll }
  })
  const actedRef = useRef(false)
  useEffect(() => {
    actedRef.current = false
    const onKey = (e: KeyboardEvent): void => {
      if (actedRef.current || e.defaultPrevented || !answersKeys(e.target)) return
      const { text: typed, canAllowAll: all } = latest.current
      const action = permissionKey(e, { composerEmpty: !typed.trim(), canAllowAll: all })
      if (!action) return
      e.preventDefault()
      e.stopImmediatePropagation()
      actedRef.current = true
      if (action === 'allow') latest.current.onAllow()
      else if (action === 'deny') latest.current.onDeny()
      else latest.current.onAllowAll?.()
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [permission.tool_id])

  const headline = permissionHeadline(tool, diff)
  const openLabel = diff ? 'Open full diff' : 'Open in panel'
  const open = (): void => openPermissionInPanel(sessionId, permission.tool_id)
  const counts = preview && (
    <span className="shrink-0 font-mono text-c-xs">
      <span className="text-success">+{preview.added}</span>{' '}
      <span className="text-danger">−{preview.removed}</span>
    </span>
  )

  if (collapsed) {
    return (
      <div className="pb-2">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex w-full items-center gap-2 pb-2 text-start"
        >
          <ShieldQuestion className="size-3.5 shrink-0 text-warning" />
          <span className="shrink-0 text-c-sm font-medium text-foreground/80">{headline}</span>
          <span className="min-w-0 truncate font-mono text-c-xs text-muted-foreground">
            {diff ? basename(diff.filePath) : inputPreview(tool, permission.input)}
          </span>
          {counts}
          <span className="flex-1" />
          <span className="shrink-0 text-c-sm font-medium text-info">Review</span>
          <ChevronUp className="size-3.5 shrink-0 text-info" />
        </button>
        <div className="h-px bg-separator" />
      </div>
    )
  }

  const description = tool === 'Bash' && typeof permission.input.description === 'string'
    ? permission.input.description
    : null
  const folder = diff ? relativeTo(cwd, dirname(diff.filePath)) : ''
  const hidden = preview ? preview.total - preview.lines.length : 0

  return (
    <div className="@container pb-2" role="group" aria-label={headline}>
      <div className="flex items-center gap-2 pb-1.5">
        <ShieldQuestion className="size-3.5 shrink-0 text-warning" />
        <span className="shrink-0 text-c-sm font-medium text-foreground/80">{headline}</span>
        {permission.delegate && (
          <span className="min-w-0 truncate text-c-sm text-muted-foreground">from {permission.delegate}</span>
        )}
        {count > 1 && (
          <span className="shrink-0 rounded-full bg-muted px-2 text-c-xs text-muted-foreground">1 of {count}</span>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={open}
          className="flex shrink-0 items-center gap-1 rounded-md px-1 text-c-sm font-medium text-info transition-opacity hover:opacity-80"
        >
          {openLabel}
          <PanelRightOpen className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Fold"
          className="shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronDown className="size-3.5" />
        </button>
      </div>

      {diff && preview ? (
        <>
          <div className="flex min-w-0 items-baseline gap-2 pb-2">
            <span className="shrink-0 text-c-md font-medium text-foreground">{basename(diff.filePath)}</span>
            {counts}
            {diff.isNewFile && (
              <span className="shrink-0 rounded-sm bg-success/15 px-1.5 text-c-xs text-success">New file</span>
            )}
            {folder && (
              <span className="min-w-0 flex-1 truncate text-c-sm text-muted-foreground" title={diff.filePath}>
                {folder}
              </span>
            )}
          </div>
          <div className="relative max-h-56 overflow-hidden rounded-md border border-border/55 bg-background py-1.5">
            {preview.lines.map((line, i) => (
              <DiffRow key={i} line={line} />
            ))}
            {hidden > 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-background to-transparent" />
            )}
          </div>
          {hidden > 0 && (
            <p className="pt-1.5 text-c-sm text-muted-foreground">
              {hidden} more {hidden === 1 ? 'line' : 'lines'} in this change ·{' '}
              <button type="button" onClick={open} className="font-medium text-info hover:opacity-80">
                Open full diff
              </button>
            </p>
          )}
        </>
      ) : (
        <>
          {description && <p className="pb-1.5 text-c-md font-medium leading-snug text-foreground">{description}</p>}
          <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-all rounded-md border border-border/55 bg-background px-3 py-2 font-mono text-c-sm leading-relaxed text-foreground">
            {tool === 'Bash' && <span className="select-none text-muted-foreground">$ </span>}
            {inputPreview(tool, permission.input)}
          </pre>
        </>
      )}

      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2.5">
        {/* The keys are a hint, so they go first when the buttons need the room. */}
        <span
          className={`min-w-0 flex-1 items-center gap-1 truncate text-c-xs text-muted-foreground ${
            note ? 'flex' : 'hidden @xl:flex'
          }`}
        >
          {note ? (
            'Your note goes back to Claude as the reason.'
          ) : (
            <>
              <Kbd>{formatChord('enter')}</Kbd> allow · <Kbd>Esc</Kbd> deny
              {canAllowAll && (
                <>
                  {' · '}
                  <Kbd>{formatChord('mod+enter')}</Kbd> allow all
                </>
              )}
            </>
          )}
        </span>
        {note ? (
          <>
            <DockButton solid onClick={onDenyWithNote}>
              Deny with note
            </DockButton>
            <DockButton onClick={onAllow}>Allow</DockButton>
          </>
        ) : (
          <>
            <DockButton onClick={onDeny}>Deny</DockButton>
            {onAlwaysAllow && <DockButton onClick={onAlwaysAllow}>Always allow {shortToolName(tool)}</DockButton>}
            {canAllowAll && <DockButton onClick={() => onAllowAll?.()}>Allow all {count}</DockButton>}
            <DockButton solid onClick={onAllow}>
              Allow
            </DockButton>
          </>
        )}
      </div>
      <div className="mt-2 h-px bg-separator" />
    </div>
  )
}

function DiffRow({ line }: { line: PreviewLine }): React.JSX.Element {
  const tone =
    line.kind === 'add'
      ? 'bg-success/10'
      : line.kind === 'del'
        ? 'bg-danger/10'
        : ''
  return (
    <div className={`flex gap-2 pr-3 font-mono text-c-xs leading-5 ${tone}`}>
      <span className="w-9 shrink-0 select-none text-right text-muted-foreground">{line.num ?? ''}</span>
      <span
        className={`w-2 shrink-0 select-none ${
          line.kind === 'add' ? 'text-success' : line.kind === 'del' ? 'text-danger' : ''
        }`}
      >
        {line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ''}
      </span>
      <span
        className={`min-w-0 flex-1 truncate whitespace-pre ${
          line.kind === 'hunk' ? 'text-info' : line.kind === 'ctx' ? 'text-muted-foreground' : 'text-foreground'
        }`}
      >
        {line.text}
      </span>
    </div>
  )
}

function Kbd({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <kbd className="rounded-sm bg-accent/50 px-1 py-0.5 font-mono">{children}</kbd>
}

/**
 * Whether a key pressed here is the dock's to answer.
 *
 * Not while a dialog is open on top, and not from a field or a focused button
 * elsewhere — Enter on a button means that button. The composer's own field
 * counts as here: an empty composer is the usual place focus sits.
 */
function answersKeys(target: EventTarget | null): boolean {
  if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) {
    return false
  }
  if (!(target instanceof Element)) return true
  if (target.closest('button, a, select, [role="button"], [role="menuitem"], [role="option"]')) return false
  if (target.closest('.composer-box')) return true
  return !isEditableTarget(target)
}
