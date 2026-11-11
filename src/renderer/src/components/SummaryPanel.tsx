import React, { useCallback, useEffect, useState } from 'react'
import { AppWindow, Eye, FileDiff, Frame, GitBranch, Laptop, MemoryStick, MousePointerClick, RotateCw, Square, SwatchBook, TerminalSquare } from 'lucide-react'
import { useSessionsStore, findProject, type Agent, type Message, type TextMessage } from '../store/sessions'
import {
  DESIGN_TOOL,
  designTarget,
  designsFor,
  isLive as isDesignLive,
  pathInResult,
  useDesignActivityStore
} from '../store/designActivity'
import { useRunningStore } from '../store/running'
import { useDesignEntries } from '../hooks/useDesignWatch'
import { updatedAgo } from './design/DesignPip'
import { designNameFromPath, openDesignInPanel, openSystemInPanel } from '../lib/openFile'
import { useProjectSystems } from './design/DesignTab'
import type { DesignEntry } from '../lib/api-types'
import { hostDesignPath, sameDesign } from '../lib/designPaths'
import { useUiStore } from '../store/ui'
import { useSettingsStore } from '../store/settings'
import { EMPTY_BROWSER, useBrowserStore } from '../store/browser'
import { useDesktopStore } from '../store/desktop'
import { IconButton } from './ui/icon-button'
import { browserKey, usePanelTabsStore } from '../store/panelTabs'
import { collectAttachments, formatSize } from '../lib/summary'
import { formatMemory, readChatMemory, type ChatMemory } from '../lib/chatMemory'
import { openChangesInPanel, openFlowRunInPanel, openSubagentsInPanel } from '../lib/openFile'
import { useChatRuns } from './flowRuns/hooks'
import { RunMark } from './flowRuns/FlowRunCard'
import { runHeadline } from '../lib/flowRuns'
import type { FlowRun } from '../store/flowRuns'
import { catOf } from '../lib/agentCats'
import CatIcon from './CatIcon'
import { useChordLabel } from './ui/kbd'
import { useProcessesStore, type BgProcess } from '../store/processes'
import { formatElapsed } from './ActivityStrip'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import { PrRows } from './PullRequestChips'
import { sortPrs, spansRepos, type PullRequest } from '../lib/pullRequests'
import { chatArtifacts, type ChatArtifact } from '../lib/artifacts'
import { PortBadges, isLive } from './PortChips'
import { isMonitor, monitorLabel } from './MonitorChips'
import { useEnvironmentInfo } from '../hooks/useEnvironmentInfo'
import { tildeInEnv } from '../lib/environment'

type Stat = { filesChanged: number; insertions: number; deletions: number }

/** Stable empty array — a fresh one per call re-renders forever. */
const EMPTY_PROCESSES: BgProcess[] = []

/** Ticks once a second while `active`, so elapsed times stay honest. */
function useClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

function Section({
  label,
  action,
  children
}: {
  label: string
  action?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    // `group` on the section rather than the header row: hovering a row is how
    // you find out the section has an action at all, and the rows are the part
    // you were reaching for.
    <section className="group px-3 py-2.5 border-b border-border/55 last:border-b-0">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-medium text-foreground/80">{label}</span>
        {action}
      </div>
      {children}
    </section>
  )
}

function StatusDot({ className }: { className: string }): React.JSX.Element {
  return (
    <span className="mt-px flex size-3.5 shrink-0 items-center justify-center">
      <span className={`size-1.5 rounded-full ${className}`} />
    </span>
  )
}

function Row({
  icon,
  label,
  trailing
}: {
  icon: React.ReactNode
  label: string
  trailing?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 py-1 min-w-0">
      <span className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <span className="text-[11px] text-foreground/80 truncate flex-1">{label}</span>
      {trailing}
    </div>
  )
}

/**
 * The summary's order: the newest agent first.
 *
 * `session.agents` is in launch order, and listed that way a long session put
 * the agents still running under every one that had finished, so "Show more"
 * opened onto the oldest. Reversed rather than sorted by `startedAt`: launch
 * order is the array's order already, and a restored agent can lack a time.
 */
export function newestFirst(agents: readonly Agent[]): Agent[] {
  return [...agents].reverse()
}

/** How many rows a list in the summary shows before it starts folding them away. */
export const AGENTS_INLINE_LIMIT = 5

/**
 * Which rows of a list the summary shows without being asked.
 *
 * Up to the limit nothing changes. Past it only the live ones stay — they are
 * what you glance at the card to find out about — and the rest are one "Show
 * more" away.
 */
export function inlineRows<T>(
  rows: readonly T[],
  isLive: (row: T) => boolean,
  limit = AGENTS_INLINE_LIMIT
): { shown: T[]; hidden: number } {
  if (rows.length <= limit) return { shown: [...rows], hidden: 0 }
  const shown = rows.filter(isLive).slice(0, limit)
  return { shown, hidden: rows.length - shown.length }
}

/**
 * Which subagents the summary shows without being asked.
 *
 * A long session can run dozens, and the card listed every one of them, most
 * long finished. Past the limit only the running ones stay. The Subagents tab
 * still has every one.
 */
export function inlineAgents(
  agents: readonly Agent[],
  limit = AGENTS_INLINE_LIMIT
): { shown: Agent[]; hidden: number } {
  return inlineRows(agents, (a) => a.status === 'running', limit)
}

/**
 * Which PRs the summary shows without being asked: past the limit, the ones
 * still open or in draft. A merged PR is done news; an open one is something
 * you may still have to act on. Unknown state counts as open — `gh` not having
 * answered yet is no reason to hide a PR.
 */
export function inlinePrs(
  prs: readonly PullRequest[],
  limit = AGENTS_INLINE_LIMIT
): { shown: PullRequest[]; hidden: number } {
  return inlineRows(prs, (pr) => pr.state !== 'merged' && pr.state !== 'closed', limit)
}

/** Artifacts have no "live" to keep, so past the limit the newest few stay. */
export function inlineArtifacts(
  artifacts: readonly ChatArtifact[],
  limit = AGENTS_INLINE_LIMIT
): { shown: ChatArtifact[]; hidden: number } {
  if (artifacts.length <= limit) return { shown: [...artifacts], hidden: 0 }
  return { shown: artifacts.slice(0, limit - 1), hidden: artifacts.length - (limit - 1) }
}

/**
 * The foot of a folded list: "Show N more", or "Show N finished" when nothing
 * was live enough to stay, and "Show less" once open.
 */
function ShowMore({
  hidden,
  shownCount,
  expanded,
  finished = 'more',
  onToggle
}: {
  hidden: number
  shownCount: number
  expanded: boolean
  /** What the folded rows are when none stayed: "finished", "merged or closed". */
  finished?: string
  onToggle: () => void
}): React.JSX.Element | null {
  if (hidden === 0) return null
  return (
    <button
      type="button"
      onClick={onToggle}
      className="mt-0.5 rounded-md px-1 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-foreground"
    >
      {expanded ? 'Show less' : shownCount === 0 ? `Show ${hidden} ${finished}` : `Show ${hidden} more`}
    </button>
  )
}

function ArtifactRow({ artifact }: { artifact: ChatArtifact }): React.JSX.Element {
  return (
    <button
      type="button"
      title={artifact.url}
      onClick={() => void window.api.system.openExternal(artifact.url)}
      className="-mx-1 flex w-[calc(100%+0.5rem)] items-start gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
    >
      <span className="mt-px flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
        <AppWindow className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] text-foreground/80">{artifact.title}</span>
        {artifact.description && (
          <span className="block truncate text-[10px] text-muted-foreground">{artifact.description}</span>
        )}
      </span>
    </button>
  )
}

/** Runs listed before the rest fold into a count. */
const FLOW_ROWS = 3

function FlowRow({ run }: { run: FlowRun }): React.JSX.Element {
  const live = run.status === 'running' || run.status === 'paused'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => openFlowRunInPanel(run.executionId)}
          className="-mx-1 flex w-[calc(100%+0.5rem)] items-start gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
        >
          <span className="flex size-3.5 shrink-0 items-center justify-center pt-px">
            <RunMark run={run} className="size-3" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] text-foreground/80">{run.workflowName}</span>
            <span className={`block truncate text-[10px] ${run.status === 'paused' ? 'text-info' : run.status === 'failed' ? 'text-danger' : 'text-muted-foreground'} ${live && run.status === 'running' ? 'italic' : ''}`}>
              {runHeadline(run)}
            </span>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>Show this run</TooltipContent>
    </Tooltip>
  )
}

function AgentRow({ agent, index }: { agent: Agent; index: number }): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => openSubagentsInPanel(agent.toolId)}
          // Pulled out by its own padding, so the cat starts where the
          // Environment icons above it do.
          className="-mx-1 flex w-[calc(100%+0.5rem)] items-start gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
        >
          {/* The same cat its transcript line shows. It breathes while the agent
              runs; a failure gets a badge, since the cat alone cannot say so. */}
          <span className="relative -my-px flex size-[17px] shrink-0">
            <CatIcon
              cat={catOf(agent, index)}
              className={`size-[17px] ${agent.status === 'running' ? 'nyra-breathe' : ''}`}
            />
            {agent.status === 'failed' && (
              <span className="absolute -bottom-px -right-px size-1.5 rounded-full bg-danger ring-1 ring-background dark:ring-card" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] text-foreground/80">{agent.name}</span>
            {agent.status === 'running' && agent.activity && (
              <span className="block truncate text-[10px] italic text-info">
                {agent.activity}
              </span>
            )}
          </span>
          {agent.durationMs != null && (
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {formatElapsed(agent.durationMs)}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent>Open this subagent</TooltipContent>
    </Tooltip>
  )
}

/**
 * The conversation's environment: where the agent is working, what it has
 * changed, what it was given.
 *
 * Floats over the message area rather than sitting beside it. It answers a
 * question you ask in passing — a docked panel would reflow the conversation
 * every time you glanced at it, and it is separate from the side panel,
 * which is about the project rather than this chat.
 */
export default function SummaryPanel(): React.JSX.Element | null {
  const open = useUiStore((s) => s.summaryOpen)
  const session = useSessionsStore((s) => s.sessions.find((x) => x.id === s.activeSessionId) ?? null)
  const project = useSessionsStore((s) => findProject(s, session?.projectId))
  const processes = useProcessesStore((s) =>
    session ? (s.bySession[session.id] ?? EMPTY_PROCESSES) : EMPTY_PROCESSES
  )
  const browser = useBrowserStore((s) => (session ? s.bySession[session.id] : null) ?? EMPTY_BROWSER)
  const dismissPip = useBrowserStore((s) => s.dismissPip)
  const controlling = useDesktopStore((s) => (session ? s.bySession[session.id]?.controlling : null) ?? null)
  const seen = useDesktopStore((s) => (session ? s.bySession[session.id]?.seen : null) ?? null)
  const setRightPanelOpen = useUiStore((s) => s.setRightPanelOpen)
  const changesKeys = useChordLabel('panel.right.changes')
  const [stat, setStat] = useState<Stat | null>(null)
  const [projectBranch, setProjectBranch] = useState('')
  const showMemory = useSettingsStore((s) => s.showChatMemory)
  const [memory, setMemory] = useState<ChatMemory | null>(null)

  const cwd = session?.cwd ?? ''
  const environment = useEnvironmentInfo(cwd)
  const projectPath = project?.path ?? ''
  const isWorktree = !!session?.worktree
  const sessionId = session?.id ?? null

  // Only while the card is on screen, and only when the preference is on. The
  // number comes off the process table, so it is a real read every few seconds —
  // there is nothing to poll for a panel nobody has open.
  useEffect(() => {
    if (!open || !showMemory || !sessionId) {
      setMemory(null)
      return
    }
    let cancelled = false
    const read = async (): Promise<void> => {
      const next = await readChatMemory(sessionId)
      if (!cancelled) setMemory(next)
    }
    void read()
    const id = setInterval(() => void read(), 4000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [open, showMemory, sessionId])

  // A worktree chat is measured against the branch it diverged from, so the
  // number covers everything the branch has done, commits included. A local chat
  // is measured against HEAD — just "what is uncommitted right now".
  useEffect(() => {
    let cancelled = false
    if (!isWorktree || !projectPath) {
      setProjectBranch('')
      return
    }
    void window.api.git.branch(projectPath).then((b) => {
      if (!cancelled) setProjectBranch(b)
    })
    return () => {
      cancelled = true
    }
  }, [isWorktree, projectPath])

  const base = isWorktree && projectBranch ? projectBranch : null

  const refresh = useCallback(async () => {
    if (!cwd) {
      setStat(null)
      return
    }
    try {
      setStat(await window.api.git.diffStat(cwd, base))
    } catch {
      setStat(null)
    }
  }, [cwd, base])

  // Spec §3: refreshed when it opens and on return to the chat, not polled in
  // the background — a git subprocess per project per tick buys nothing.
  useEffect(() => {
    if (open) void refresh()
  }, [open, refresh])

  // Above the guard: a hook that runs only while the panel is open is a hook
  // that vanishes when it closes, and React counts them.
  // Only what is still going — a finished shell belongs in the Processes tab,
  // not in a summary of what this conversation has in flight. A server still
  // listening after its shell exited is still going.
  const liveProcesses = processes.filter(isLive)
  const now = useClock(open && liveProcesses.length > 0)
  // Which chat has its full subagent list open. Keyed by session so switching
  // chats does not carry one chat's expanded list into another.
  const [agentsExpandedFor, setAgentsExpandedFor] = useState<string | null>(null)
  const [prsExpandedFor, setPrsExpandedFor] = useState<string | null>(null)
  const [artifactsExpandedFor, setArtifactsExpandedFor] = useState<string | null>(null)
  const messages = session?.messages
  const artifacts = React.useMemo(() => (messages ? chatArtifacts(messages) : []), [messages])
  const flowRuns = useChatRuns(sessionId)

  if (!open || !session) return null

  const attachments = collectAttachments(
    session.messages.filter((m): m is TextMessage => m.role === 'user' || m.role === 'assistant')
  )
  const shown = attachments.slice(0, 4)
  const agents = session.agents ?? []
  const agentsExpanded = agentsExpandedFor === session.id
  const ordered = newestFirst(agents)
  const inline = inlineAgents(ordered)
  const agentRows = agentsExpanded ? ordered : inline.shown

  const prs = sortPrs(session.pullRequests ?? [])
  const prsExpanded = prsExpandedFor === session.id
  const inlinePr = inlinePrs(prs)
  const artifactsExpanded = artifactsExpandedFor === session.id
  const inlineArtifact = inlineArtifacts(artifacts)

  // Glass: this is the one panel with real content behind it to blur. The
  // side panel is docked with nothing underneath, so the same treatment
  // there would just be an expensive opaque surface.
  //
  // `top-3` rather than the old hand-tuned `top-[92px]` — the title bar is a
  // real element now, so this is positioned against the chat column itself.
  return (
    <div className="pointer-events-auto min-h-0 shrink overflow-y-auto rounded-lg border border-border/70 bg-background/85 shadow-panel backdrop-blur-xl backdrop-saturate-150 dark:border-border dark:bg-card/85">
      <Section
        label="Environment"
        action={
          <Tooltip>
            <TooltipTrigger
              onClick={refresh}
              aria-label="Refresh"
              className="p-0.5 text-muted-foreground transition-colors hover:text-foreground/80"
            >
              <RotateCw className="size-3" />
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        }
      >
        {/* The one row here that goes somewhere. It reported a number and left
            you to find the diff yourself; now it opens it. The keycap is read
            from the registry rather than written here, so it stays right after a
            rebinding — same rule as the "+" menu. */}
        <Tooltip>
          <TooltipTrigger
            onClick={() =>
              openChangesInPanel({
                scope: base ? { kind: 'branch', base } : { kind: 'worktree' }
              })
            }
            aria-label="Open changes"
            className="-mx-1 flex w-[calc(100%+0.5rem)] items-center gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
          >
            <span className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
              <FileDiff className="size-3.5" />
            </span>
            <span className="flex-1 truncate text-[11px] text-foreground/80">Changes</span>
            {stat && (stat.insertions > 0 || stat.deletions > 0) ? (
              <span className="shrink-0 font-mono text-[11px]">
                <span className="text-success/80">+{stat.insertions.toLocaleString()}</span>{' '}
                <span className="text-danger/80">−{stat.deletions.toLocaleString()}</span>
              </span>
            ) : (
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {stat ? 'none' : '—'}
              </span>
            )}
          </TooltipTrigger>
          <TooltipContent>
            {changesKeys ? `Open changes (${changesKeys})` : 'Open changes'}
          </TooltipContent>
        </Tooltip>
        <Row
          icon={
            <Laptop className="size-3.5" />
          }
          label={isWorktree ? (session.worktree?.permanent ? 'Permanent worktree' : 'Worktree') : 'Local'}
          trailing={project && <span className="text-[10px] text-muted-foreground truncate max-w-[110px]">{project.name}</span>}
        />
        {session.branch && (
          <Row
            icon={
              <GitBranch className="size-3.5" />
            }
            label={session.branch}
          />
        )}
        {/* Another app this chat is driving right now. The same fact as the chip
            over the composer, for when the composer is not what you are
            looking at. */}
        {controlling && (
          <Row
            icon={<MousePointerClick className="size-3.5 text-info" />}
            label={`Using ${controlling}`}
            trailing={
              <IconButton
                label="Stop desktop control"
                command="desktop.stop"
                onClick={() => void window.api.desktop.stop()}
                className="shrink-0 text-muted-foreground"
              >
                <Square className="size-3" />
              </IconButton>
            }
          />
        )}
        {/* What this chat is holding: its Claude process, everything under it,
            and the shells it left running. Off the summary card for the same
            reason the cwd is — it is a fact about this conversation, not a
            panel of its own. Gated on the preference because it costs a read of
            the process table every few seconds. */}
        {showMemory && (
          <Row
            icon={<MemoryStick className="size-3.5" />}
            label="Chat RAM"
            trailing={
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                {memory && memory.processes > 0 ? formatMemory(memory.bytes) : '—'}
              </span>
            }
          />
        )}
        {/* A WSL chat's directory the way its own shell writes it — `~/dev/repo`
            rather than `\\wsl.localhost\Ubuntu\home\me\dev\repo`, which is the
            share Nyra reaches it through, not where the chat is working. */}
        <p
          className="mt-1 text-[10px] text-muted-foreground font-mono break-all"
          title={environment ? cwd : undefined}
        >
          {environment ? tildeInEnv(environment.cwdInEnv, environment.homeInEnv) : cwd || '—'}
        </p>
      </Section>

      {/* Shells and monitors Claude left running. The CLI lists these; Nyra had
          them only in a panel tab and a chip in the status line, which is not
          where you look to find out what this conversation has going on. */}
      {liveProcesses.length > 0 && (
        <Section label="Running">
          {liveProcesses.map((proc) => (
            <Row
              key={proc.shellId}
              // A watch and a shell are both "running", but only one of them is
              // going to interrupt you, so they do not get the same icon.
              icon={
                isMonitor(proc) ? (
                  <Eye className="size-3.5 text-info" />
                ) : (
                  <TerminalSquare className="size-3.5" />
                )
              }
              label={isMonitor(proc) ? monitorLabel(proc) : (proc.description ?? proc.command)}
              trailing={
                // The port rather than a second section of its own: a port
                // belongs to the shell serving it, and a Ports section would be
                // this same list again with one column changed.
                <span className="flex shrink-0 items-center gap-1.5">
                  <PortBadges sessionId={session.id} process={proc} />
                  <span className="text-[10px] text-muted-foreground">
                    {formatElapsed(now - proc.startedAt)}
                  </span>
                </span>
              }
            />
          ))}
        </Section>
      )}

      {/* What this chat shipped. Above the subagents because it is the outcome
          and they are the machinery, and persisted with the session — a chat
          reopened next week still says what it opened. */}
      {prs.length > 0 && (
        <Section label={prs.length === 1 ? 'Pull request' : 'Pull requests'}>
          {/* The repo prefix is decided over every PR, not just the rows
              showing, so expanding the list does not relabel the ones there. */}
          <PrRows prs={prsExpanded ? prs : inlinePr.shown} withRepo={spansRepos(prs)} />
          <ShowMore
            hidden={inlinePr.hidden}
            shownCount={inlinePr.shown.length}
            expanded={prsExpanded}
            finished="merged or closed"
            onToggle={() => setPrsExpandedFor(prsExpanded ? null : session.id)}
          />
        </Section>
      )}

      {/* Pages this chat published to claude.ai, newest first. Beside the PRs
          because it is the same kind of thing: what the chat put out into the
          world, and where to find it again. */}
      {artifacts.length > 0 && (
        <Section label={artifacts.length === 1 ? 'Artifact' : 'Artifacts'}>
          {(artifactsExpanded ? artifacts : inlineArtifact.shown).map((a) => (
            <ArtifactRow key={a.url} artifact={a} />
          ))}
          <ShowMore
            hidden={inlineArtifact.hidden}
            shownCount={inlineArtifact.shown.length}
            expanded={artifactsExpanded}
            onToggle={() => setArtifactsExpandedFor(artifactsExpanded ? null : session.id)}
          />
        </Section>
      )}

      {/* One line each rather than a count. A count tells you two agents exist;
          this tells you which one is still going and what it is doing, which is
          the question you actually had.

          Reading it is the panel's job; watching it work is not. Both routes go
          to the same tab — the header opens the list, a row opens that agent. */}
      {agents.length > 0 && (
        <Section
          label="Subagents"
          action={
            <Tooltip>
              <TooltipTrigger
                onClick={() => openSubagentsInPanel(null)}
                aria-label="See all subagents"
                className="rounded-at-4 text-[10px] text-muted-foreground opacity-0 transition-opacity hover:text-foreground/80 group-hover:opacity-100 focus-visible:opacity-100"
              >
                See all
              </TooltipTrigger>
              <TooltipContent>See all subagents</TooltipContent>
            </Tooltip>
          }
        >
          {agentRows.map((agent) => (
            <AgentRow key={agent.toolId} agent={agent} index={agents.indexOf(agent)} />
          ))}
          <ShowMore
            hidden={inline.hidden}
            shownCount={inline.shown.length}
            expanded={agentsExpanded}
            finished="finished"
            onToggle={() => setAgentsExpandedFor(agentsExpanded ? null : session.id)}
          />
        </Section>
      )}

      {/* What this chat set going in Flows: the run on now, and the ones before
          it. A row opens the run in the side panel. */}
      {flowRuns.length > 0 && (
        <Section label="Flows">
          {flowRuns.slice(0, FLOW_ROWS).map((run) => (
            <FlowRow key={run.executionId} run={run} />
          ))}
          {flowRuns.length > FLOW_ROWS && (
            <p className="pt-0.5 text-[10px] text-muted-foreground">{flowRuns.length - FLOW_ROWS} earlier</p>
          )}
        </Section>
      )}

      {/* The last other app this chat looked at. The miniature shows it; this is
          where a dismissed miniature comes back from, like the browser's. */}
      {seen && (
        <Section
          label="Other apps"
          action={
            browser.pipDismissed ? (
              <button
                type="button"
                onClick={() => session && dismissPip(session.id, false)}
                className="text-[10px] text-muted-foreground transition-colors hover:text-foreground"
              >
                Show preview
              </button>
            ) : undefined
          }
        >
          <Row
            icon={
              seen.icon ? (
                <img src={seen.icon} alt="" className="size-3.5 rounded-at-3" />
              ) : (
                <MousePointerClick className="size-3.5" />
              )
            }
            label={seen.title ? `${seen.app} — ${seen.title}` : seen.app}
          />
        </Section>
      )}

      {/* Every page this chat has open, whoever opened it. The browser keeps
          running with the panel closed and the miniature dismissed, so without
          this there is nowhere that says what it is doing — and nowhere to undo
          a dismissal from. */}
      {browser.tabs.length > 0 && (
        <Section
          label="Browser"
          action={
            browser.pipDismissed ? (
              <button
                type="button"
                onClick={() => session && dismissPip(session.id, false)}
                className="text-[10px] text-muted-foreground transition-colors hover:text-foreground"
              >
                Show preview
              </button>
            ) : undefined
          }
        >
          {browser.tabs.map((tab) => (
            <button
              key={tab.tabId}
              type="button"
              onClick={() => {
                if (!session) return
                // Parks if the strip has not caught up yet, so this works
                // whichever way the race goes.
                usePanelTabsStore.getState().selectTab(session.id, browserKey(tab.tabId))
                // Open, not toggle: the summary sits beside an open side panel,
                // and a toggle closed it on the click meant to show the tab.
                setRightPanelOpen(true)
              }}
              title={tab.url}
              className="flex w-full items-start gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
            >
              <StatusDot className={tab.loading ? 'bg-info nyra-breathe' : 'bg-success'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] text-foreground/80">
                  {tab.title || 'Loading…'}
                </span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {tab.url}
                </span>
              </span>
            </button>
          ))}
        </Section>
      )}

      <DesignsSection
        sessionId={session.id}
        messages={session.messages}
        cwd={cwd}
        showPreview={browser.pipDismissed ? () => dismissPip(session.id, false) : null}
      />

      <Section label="Attachments">
        {attachments.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">Nothing attached</p>
        ) : (
          <>
            {shown.map((a) => (
              <Row
                key={a.key}
                icon={
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {a.kind === 'image' ? (
                      <>
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="m21 15-5-5L5 21" />
                      </>
                    ) : (
                      <>
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </>
                    )}
                  </svg>
                }
                label={a.name}
                trailing={
                  a.kind === 'file' ? (
                    <span className="text-[10px] text-muted-foreground shrink-0">{formatSize(a.size)}</span>
                  ) : undefined
                }
              />
            ))}
            {attachments.length > shown.length && (
              <p className="pt-0.5 text-[10px] text-muted-foreground">
                {attachments.length - shown.length} more
              </p>
            )}
          </>
        )}
      </Section>
    </div>
  )
}

/**
 * Every design this chat has touched: the ones it is working on now, then the
 * ones its history names.
 *
 * History matters because the activity store only knows this run of Nyra, and
 * "which designs did we make in this chat" is a question you ask a week later.
 * A row opens the canvas, on the artboard that changed if one did.
 */
export function chatDesignPaths(messages: readonly Message[], cwd: string): string[] {
  const paths: string[] = []
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'tool_call') continue
    const target = designTarget(m.tool_name, m.input)
    const found = target?.path ?? (m.tool_name === DESIGN_TOOL ? pathInResult(m.result) : null)
    const path = found ? hostDesignPath(found, cwd) : null
    if (path && !paths.some((p) => sameDesign(p, path))) paths.push(path)
  }
  return paths
}

function DesignsSection({
  sessionId,
  messages,
  cwd,
  showPreview
}: {
  sessionId: string
  messages: readonly Message[]
  cwd: string
  showPreview: (() => void) | null
}): React.JSX.Element | null {
  const touched = useDesignActivityStore((s) => designsFor(s, sessionId))
  const history = React.useMemo(() => chatDesignPaths(messages, cwd), [messages, cwd])
  const paths = [
    ...touched.map((d) => d.path),
    ...history.filter((p) => !touched.some((d) => sameDesign(d.path, p)))
  ]
  return (
    <>
      {/* Most chats never touch a design; they should not pay for a clock. */}
      {paths.length > 0 && <DesignRows sessionId={sessionId} paths={paths} showPreview={showPreview} />}
      <ProjectDesigns cwd={cwd} listed={paths} />
    </>
  )
}

/** How many of the project's designs show before "Show N more". */
const PROJECT_DESIGNS_SHOWN = 4

/**
 * The project's design systems and drafts — what Nyra found on launch, and
 * what earlier chats made — so going back to one is a click, not a search.
 * Those this chat already lists above are not listed twice.
 */
function ProjectDesigns({ cwd, listed }: { cwd: string; listed: string[] }): React.JSX.Element | null {
  const systems = useProjectSystems(cwd || null)
  const [drafts, setDrafts] = useState<DesignEntry[]>([])
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (!cwd) return
    let live = true
    const load = (): void =>
      void window.api.design.list(cwd).then((l) => {
        if (live) setDrafts(l)
      })
    load()
    const stop = window.api.design.onChanged(load)
    return () => {
      live = false
      stop()
    }
  }, [cwd])

  const rows: { key: string; name: string; path?: string; open: () => void }[] = [
    ...systems.map((s) => ({ key: s.id, name: s.name, open: () => void openSystemInPanel(s.id) })),
    ...drafts
      .filter((d) => !listed.some((p) => sameDesign(p, d.path)))
      .map((d) => ({ key: d.id, name: d.name, path: d.path, open: () => void openDesignInPanel(d.path) }))
  ]
  if (rows.length === 0) return null
  const shown = all ? rows : rows.slice(0, PROJECT_DESIGNS_SHOWN)

  return (
    <Section label="Designs in this project">
      {shown.map((r) => (
        <button
          key={r.key}
          type="button"
          title={r.path}
          onClick={r.open}
          className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
        >
          <span className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
            {r.path ? <Frame className="size-3" /> : <SwatchBook className="size-3" />}
          </span>
          <span className="min-w-0 flex-1 truncate text-[11px] text-foreground/80">{r.name}</span>
          {!r.path && <span className="shrink-0 text-[10px] text-muted-foreground">Design system</span>}
        </button>
      ))}
      {/* At the foot, the way Subagents does it, rather than a header link. */}
      {rows.length > PROJECT_DESIGNS_SHOWN && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-0.5 rounded-md px-1 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-foreground"
        >
          {all ? 'Show less' : `Show ${rows.length - PROJECT_DESIGNS_SHOWN} more`}
        </button>
      )}
    </Section>
  )
}

function DesignRows({
  sessionId,
  paths,
  showPreview
}: {
  sessionId: string
  paths: string[]
  showPreview: (() => void) | null
}): React.JSX.Element | null {
  const touched = useDesignActivityStore((s) => designsFor(s, sessionId))
  const watches = useDesignActivityStore((s) => s.watches)
  const running = useRunningStore((s) => Boolean(s.running[sessionId]))
  const entries = useDesignEntries()
  const now = useClock(true)

  // Only designs that exist: in the index, or drawn at least once. A path the
  // chat merely mentioned is not a design, and a row that opens onto "no
  // longer there" is worse than no row.
  const known = paths.filter(
    (p) => entries.some((e) => sameDesign(e.path, p)) || Boolean(watches[p]?.doc)
  )
  if (known.length === 0) return null

  return (
    <Section
      label="Designs"
      action={
        showPreview ? (
          <button
            type="button"
            onClick={showPreview}
            className="text-[10px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Show preview
          </button>
        ) : undefined
      }
    >
      {known.map((path) => {
        const touch = touched.find((d) => sameDesign(d.path, path))
        const watch = watches[path]
        const entry = entries.find((e) => sameDesign(e.path, path))
        const live = touch ? isDesignLive(touch, running, touch === touched[0]) : false
        const changed = watch?.changed ?? []
        const focusId = changed[0]?.id ?? touch?.artboard ?? null
        const focusName = focusId ? watch?.doc?.artboards.find((a) => a.id === focusId)?.name : undefined
        const at = touch?.at ?? (entry ? Date.parse(entry.updatedAt) : NaN)
        const detail = live
          ? ['Claude is editing', focusName].filter(Boolean).join(' · ')
          : [
              watch?.doc ? `${watch.doc.artboards.length} artboards` : null,
              changed.length > 0 ? `${changed.length} changed` : null,
              Number.isFinite(at) ? updatedAgo(at, now).replace(/^Updated/, 'updated') : null
            ]
              .filter(Boolean)
              .join(' · ')
        return (
          <button
            key={path}
            type="button"
            title={path}
            onClick={() => {
              void openDesignInPanel(focusId ? `${path}#${focusId}` : path)
              useDesignActivityStore.getState().acknowledge(path)
            }}
            className="flex w-full items-start gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-accent/50"
          >
            <StatusDot className={live ? 'bg-info nyra-breathe' : 'bg-success'} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] text-foreground/80">
                {entry?.name ?? designNameFromPath(path)}
              </span>
              {detail && <span className="block truncate text-[10px] text-muted-foreground">{detail}</span>}
            </span>
          </button>
        )
      })}
    </Section>
  )
}
