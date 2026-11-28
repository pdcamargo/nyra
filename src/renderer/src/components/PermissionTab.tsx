import React, { useMemo } from 'react'
import { CornerDownLeft } from 'lucide-react'
import DiffViewer from './LazyDiffViewer'
import { buildDiffFromToolInput } from '../utils/diff'
import { usePendingPermissionsStore } from '../store/pendingPermissions'
import type { PermissionPanelTab } from '../store/panelTabs'
import { diffPreview, inputPreview, permissionHeadline } from '../lib/permissionPreview'

/**
 * The whole of a permission prompt, with room to read it.
 *
 * The `ChatRequestTab` bargain: this is where you read, the composer is where
 * you answer, so there are no buttons here to keep in step with the dock's.
 * Unified rather than side by side: the panel is narrow, and a split diff at
 * 420px cuts every line off around column 25.
 */
export default function PermissionTab({ tab }: { tab: PermissionPanelTab }): React.JSX.Element {
  const permission = usePendingPermissionsStore((s) => s.queue.find((p) => p.tool_id === tab.toolId) ?? null)
  const diff = useMemo(
    () =>
      permission ? buildDiffFromToolInput(permission.tool_name, permission.input, permission.originalContent) : null,
    [permission]
  )
  const counts = useMemo(() => (diff ? diffPreview(diff.original, diff.modified, 0) : null), [diff])

  // Answered: the tab is closed then, so this is only seen for the moment in
  // between.
  if (!permission) {
    return (
      <div className="flex h-full items-center justify-center px-6">
        <p className="text-center text-c-sm text-muted-foreground">This request has been answered.</p>
      </div>
    )
  }

  const description =
    permission.tool_name === 'Bash' && typeof permission.input.description === 'string'
      ? permission.input.description
      : null

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
        <p className="text-c-sm text-muted-foreground">
          {permissionHeadline(permission.tool_name, diff)}
          {permission.delegate ? ` · from ${permission.delegate}` : ''}
          {counts && (
            <span className="font-mono">
              {' · '}
              <span className="text-success">+{counts.added}</span>{' '}
              <span className="text-danger">−{counts.removed}</span>
            </span>
          )}
        </p>
        {diff ? (
          <>
            <DiffViewer
              filePath={diff.filePath}
              original={diff.original}
              modified={diff.modified}
              height={null}
              renderSideBySide={false}
            />
          </>
        ) : (
          <>
            {description && <h2 className="text-c-lg font-semibold leading-snug text-foreground">{description}</h2>}
            <pre className="whitespace-pre-wrap break-all rounded-lg border border-border/55 bg-background px-3 py-2.5 font-mono text-c-sm leading-relaxed text-foreground">
              {inputPreview(permission.tool_name, permission.input)}
            </pre>
          </>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t border-border/55 px-5 py-2.5 text-c-sm text-muted-foreground">
        <CornerDownLeft className="size-3.5 shrink-0" />
        Answer in the composer: allow, deny, or type a note.
      </div>
    </div>
  )
}
