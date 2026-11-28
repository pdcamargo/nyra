/**
 * The side panel.
 *
 * Routing, and nothing else: which tab is on screen decides what the body is,
 * and each kind of tab owns its own surface. The one piece of judgement here is
 * the boot gate — a chat with only file tabs must never start a Chromium, which
 * is what mounting this used to mean.
 */
import React from 'react'
import PanelTabStrip from './PanelTabStrip'
import PanelTabsEmpty from './PanelTabsEmpty'
import Empty from './Empty'
import type { NewTabKind } from './tabs'
import BrowserSurface, { BrowserPhaseState, browserPending } from '../browser/BrowserSurface'
import { useBrowserSession, startBrowserTab } from '../browser/useBrowserSession'
import FileTab from '../files/FileTab'
import ChangesTab from '../changes/ChangesTab'
import DesignTab from '../design/DesignTab'
import QuestionnaireTab from '../questionnaire/QuestionnaireTab'
import ChatRequestTab from '../ChatRequestTab'
import PermissionTab from '../PermissionTab'
import PlanTab from '../plan/PlanTab'
import SubagentsTab from '../subagents/SubagentsTab'
import FlowRunTab from '../flowRuns/FlowRunTab'
import { useBrowserStore } from '../../store/browser'
import type { BrowserTab } from '../../lib/api-types'
import { useSessionsStore } from '../../store/sessions'
import { useUiStore } from '../../store/ui'
import { activeTab, tabKey, usePanelTabsStore, wantsBrowser, panelTabsFor } from '../../store/panelTabs'

/** Hoisted: a fresh `[]` from the selector is a new identity every call, which
 *  zustand reads as a change and re-renders into forever. */
const NO_BROWSER_TABS: BrowserTab[] = []

export default function PanelTabs(): React.JSX.Element {
  const sessionId = useSessionsStore((s) => s.activeSessionId)
  const ws = usePanelTabsStore((s) => panelTabsFor(s, sessionId))
  const browserTabs = useBrowserStore(
    (s) => (sessionId ? s.bySession[sessionId] : null)?.tabs ?? NO_BROWSER_TABS
  )
  const phase = useBrowserStore((s) => (sessionId ? s.bySession[sessionId] : null)?.phase ?? 'off')

  // The gate. Null means "this chat does not want a browser", and the hook does
  // nothing at all — no status probe, no openChat, no heartbeat.
  useBrowserSession(wantsBrowser(ws) && sessionId ? sessionId : null)

  if (!sessionId) return <Empty>Open a chat to give it a side panel.</Empty>

  const newTab = (kind: NewTabKind): void => {
    if (kind === 'browser') void startBrowserTab(sessionId)
    else usePanelTabsStore.getState().openFileTab(sessionId)
  }

  const active = activeTab(ws)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelTabStrip
        tabs={ws.tabs}
        activeKey={ws.activeKey}
        browserTabs={browserTabs}
        browserPhase={phase}
        onSelect={(key) => usePanelTabsStore.getState().selectTab(sessionId, key)}
        onClose={(key) => {
          const tab = ws.tabs.find((t) => tabKey(t) === key)
          if (!tab) return
          // Read before the removal, and before the round trip a browser tab
          // needs: whether this was the last tab is not in doubt, and the
          // sidecar will not say so for another frame or two.
          const wasLast = ws.tabs.length === 1

          // A browser tab's removal is the sidecar's to report. Splicing it out
          // here would let the broadcast already in flight put it back, at the
          // far end of the strip rather than where it was.
          if (tab.kind === 'browser' && tab.provisional !== true) {
            void window.api.browser.tabClose(sessionId, tab.tabId)
          } else {
            // A provisional row is ours, so there is nothing to ask about; and
            // closing it is how a browser still waking up gets cancelled.
            usePanelTabsStore.getState().closeTab(sessionId, key)
          }

          // Closing the last tab is a way of putting the panel away. Tied to the
          // click rather than to the strip emptying, so an eviction or a browser
          // that went down does not close the panel out from under you.
          if (wasLast) useUiStore.getState().setRightPanelOpen(false)
        }}
        onReorder={(fromKey, beforeKey) =>
          usePanelTabsStore.getState().moveTab(sessionId, fromKey, beforeKey)
        }
        onPin={(key) => {
          const tab = ws.tabs.find((t) => tabKey(t) === key)
          if (tab?.kind === 'file') usePanelTabsStore.getState().pinFileTab(sessionId, tab.id)
        }}
        onNew={newTab}
      />

      <div className="min-h-0 flex-1">
        {active?.kind === 'browser' ? (
          <BrowserSurface
            sessionId={sessionId}
            tab={browserTabs.find((t) => t.tabId === active.tabId) ?? null}
          />
        ) : active?.kind === 'file' ? (
          <FileTab sessionId={sessionId} tab={active} />
        ) : active?.kind === 'changes' ? (
          <ChangesTab sessionId={sessionId} />
        ) : active?.kind === 'plan' ? (
          <PlanTab sessionId={sessionId} tab={active} />
        ) : active?.kind === 'subagents' ? (
          <SubagentsTab sessionId={sessionId} tab={active} />
        ) : active?.kind === 'design' ? (
          <DesignTab sessionId={sessionId} tab={active} />
        ) : active?.kind === 'questionnaire' ? (
          <QuestionnaireTab tab={active} />
        ) : active?.kind === 'flowRun' ? (
          <FlowRunTab tab={active} />
        ) : active?.kind === 'chatRequest' ? (
          <ChatRequestTab sessionId={sessionId} tab={active} />
        ) : active?.kind === 'permission' ? (
          <PermissionTab tab={active} />
        ) : browserPending(phase) ? (
          // No tab, but somebody asked for a browser and it has not produced one
          // — the download prompt lives here rather than taking the whole panel.
          <BrowserPhaseState sessionId={sessionId} />
        ) : (
          <PanelTabsEmpty onPick={newTab} />
        )}
      </div>
    </div>
  )
}
