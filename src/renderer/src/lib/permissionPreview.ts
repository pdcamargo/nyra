import { structuredPatch } from 'diff'
import { shortToolName } from './sidebarStatus'
import { basename } from './paths'
import type { DiffData } from '../utils/diff'

/**
 * What the permission dock shows of a prompt, worked out away from the DOM.
 *
 * The dock is a glance — the head of the diff, or the command — and the side
 * panel is where the whole thing is read. These are the decisions about what
 * fits in the glance and what the keys mean, so they can be tested without
 * mounting a composer.
 */

/** Lines of diff the dock shows before it fades out and points at the panel. */
export const PREVIEW_LINES = 12

export type PreviewLine = {
  kind: 'hunk' | 'ctx' | 'add' | 'del'
  /** The line's number on the side it belongs to: old for a removal, new
   *  otherwise. Null on a hunk header. */
  num: number | null
  text: string
}

export type DiffPreview = {
  /** The first `limit` lines, hunk headers included. */
  lines: PreviewLine[]
  added: number
  removed: number
  /** How many lines the whole diff has, so the dock can say how many it left out. */
  total: number
}

export function diffPreview(original: string, modified: string, limit = PREVIEW_LINES): DiffPreview {
  const patch = structuredPatch('a', 'b', original, modified, '', '', { context: 3 })
  const all: PreviewLine[] = []
  let added = 0
  let removed = 0
  // An empty side starts at the line before it, as git writes it: `-0,0`.
  const at = (start: number, lines: number): string => `${lines === 0 ? Math.max(0, start - 1) : start},${lines}`
  for (const h of patch.hunks) {
    all.push({ kind: 'hunk', num: null, text: `@@ −${at(h.oldStart, h.oldLines)} +${at(h.newStart, h.newLines)} @@` })
    let oldLine = h.oldStart
    let newLine = h.newStart
    for (const raw of h.lines) {
      const sign = raw[0]
      const text = raw.slice(1)
      if (sign === '+') {
        all.push({ kind: 'add', num: newLine++, text })
        added++
      } else if (sign === '-') {
        all.push({ kind: 'del', num: oldLine++, text })
        removed++
      } else if (sign === ' ') {
        all.push({ kind: 'ctx', num: newLine, text })
        oldLine++
        newLine++
      }
      // `\ No newline at end of file` is about the line before it, not a line.
    }
  }
  return { lines: all.slice(0, limit), added, removed, total: all.length }
}

/** The question the dock asks, in the words of what will happen. */
export function permissionHeadline(toolName: string, diff: DiffData | null): string {
  if (toolName === 'Edit') return 'Allow this edit?'
  if (toolName === 'Write') return diff?.isNewFile ? 'Create this file?' : 'Replace this file?'
  if (toolName === 'Bash') return 'Run this command?'
  return `Allow ${shortToolName(toolName)}?`
}

/** The text a non-file prompt is about: the command, the URL, the pattern. */
export function inputPreview(name: string, input: Record<string, unknown>): string {
  if (name === 'Bash') return String(input.command ?? '')
  if (name === 'Read') return String(input.file_path ?? input.path ?? '')
  if (name === 'Glob' || name === 'Grep') return `Pattern: ${input.pattern ?? ''}`
  if (name === 'WebFetch' || name === 'WebSearch') return String(input.url ?? input.query ?? '')
  return JSON.stringify(input, null, 2)
}

/**
 * What a "deny with note" says before the note, so Claude knows what the note
 * is about. A denied edit is put back (or, for Codex, never made), and Claude's
 * own record says it went through, so that is spelled out.
 */
export function denialPreamble(p: { tool_name: string; input: Record<string, unknown> }): string {
  if (p.tool_name === 'Edit' || p.tool_name === 'Write') {
    const path = String(p.input.file_path ?? p.input.path ?? '')
    if (path) return `I said no to that change to ${basename(path)}, so the file is as it was before it.`
  }
  return `I said no to that ${shortToolName(p.tool_name)} call.`
}

export type PermissionKeyAction = 'allow' | 'deny' | 'allow-all' | null

/**
 * What a key press means while a prompt is docked.
 *
 * Only with the composer empty. Once something is typed it is a note, so Enter
 * goes to the composer, which sends it as the reason for saying no, and Escape
 * keeps doing whatever it does in a text field.
 */
export function permissionKey(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'repeat'>,
  opts: { composerEmpty: boolean; canAllowAll: boolean }
): PermissionKeyAction {
  if (e.repeat || !opts.composerEmpty || e.shiftKey || e.altKey) return null
  const mod = e.metaKey || e.ctrlKey
  if (e.key === 'Enter') return mod ? (opts.canAllowAll ? 'allow-all' : null) : 'allow'
  if (e.key === 'Escape' && !mod) return 'deny'
  return null
}
