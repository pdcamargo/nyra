import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Check, ChevronDown, Copy, CornerDownRight, FileText, GitFork, GitMerge, Info, LoaderCircle, SquarePen, Timer, Trash2 } from 'lucide-react'
import { useSessionsStore, providerSessionId, activeCwd, cwdForSession, configDirForSession, createSiblingSession, openFolderAsProject, workspaceIdForSession, type Message, type TextMessage, type ToolCallMessage, type ImageAttachment, type FileAttachment, type TaskStatus, type Task, type ForkMode, type Agent, type AgentStatus, type QueuedMessage, type MessageContext, type Anchor, newMessageId, versionKeys } from '../store/sessions'
import { noteDesignCall, noteDesignResult } from '../store/designActivity'
import { useSettingsStore } from '../store/settings'
import { wslShare } from '../lib/environment'
import { useEnvironmentInfo } from '../hooks/useEnvironmentInfo'
import { spawnSettingsForSession } from '../lib/spawnSettings'
import { materializeWorktree, nameWorktreeAfterTitle, restoreWorktree } from '../lib/worktrees'
import { useScriptsStore, runWorktreeSetup, cancelSetup } from '../store/scripts'
import SetupCard from './SetupCard'
import { forkChat, forkMarks, type ForkMarkSpec, type ForkPoint } from '../lib/fork'
import { ForkMark, ForkMenu } from './ForkMenu'
import { RegenerateButton, VersionSwitch, DiskNote, RestoreNote, shownPath } from './MessageVersions'
import { turnRegens, versionViews, type TurnRegen, type VersionView } from '../lib/versions'
import { copyFiles, filesBeforeRun, recordTurnFiles, restoreVersion } from '../lib/fileRestore'
import { useRestoresStore, isRestoring } from '../store/restores'
import MarkdownRenderer from './MarkdownRenderer'
import ToolCallCard from './ToolCallCard'
import AskUserQuestionCard from './AskUserQuestionCard'
import DeferredQuestionMarker from './DeferredQuestionMarker'
import FlowRunCard from './flowRuns/FlowRunCard'
import FlowNoticeLine, { isFlowNotice } from './flowRuns/FlowNoticeLine'
import { FLOW_RUN_TOOL } from '../lib/flowRunBridge'
import { useFlowRunsStore } from '../store/flowRuns'
import PlanCard, { splitPlan, type PlanAnswer } from './PlanCard'
import { usePlanApprovalStore } from '../store/planApprovals'
import { useBackgroundAgentsStore } from '../store/backgroundAgents'
import { EMPTY_PROCESSES, useProcessesStore } from '../store/processes'
import { minutes, useWakeAt, waitingLabel, waitingOn, type WaitingTask } from '../lib/backgroundWait'
import {
  useSubagentTranscriptsStore,
  type SubagentWireEntry
} from '../store/subagentTranscripts'
import { outputFileFromReceipt } from '../lib/agentReport'
import { withAttachments } from '../lib/promptAttachments'
import { pendingContext, receiveSendToChat, takePendingContext, withContext } from '../lib/messageContext'
import { isQuestionnaireAsk } from './questionnaire/QuestionnaireChip'
import { SECRET_TOOL } from '../lib/secretRequest'
import { CHAT_TOOL } from '../lib/chatControl'
import MessageContextLines, { QuestionnaireRecord } from './MessageContextLines'
import { contextFill } from '../lib/contextFill'
import type { CompactionInput } from './CompactionDivider'
import { historyText } from '../lib/historyText'
import { planHandoff, resolveHandoff } from '../lib/handoff'
import { PROVIDER_LABEL, anchorFor, capabilitiesOf } from '../lib/providers'
import type { Provider } from '@shared/types'
import { extractAskBlocks, deferredAnswerPrompt, questionsOf, type AskQuestion } from '../lib/askBlocks'
import { extractTaskBlocks } from '../lib/taskBlocks'
import { foldChecklistIntoTranscript, foldTasksAtTurnEnd } from '../lib/taskFold'
import { extractChangeBlocks } from '../lib/changeBlocks'
import { findCreatedPr, isPrCreatingCall } from '../lib/pullRequests'
import { backfillPrs, syncPrState, syncStalePrs } from '../lib/prSync'
import ChangesCard from './ChangesCard'
import { isMemoryPeek, memoryWritesFrom, type MemoryWrite } from '../lib/memoryWrites'
import MemoryChip from './MemoryChip'
import { formatMessageTime } from '../lib/messageTime'
import { extractPlan } from '../utils/permission'
import { TODO_TOOLS } from '../utils/toolSummary'
import ToolCallGroup from './ToolCallGroup'
import WorkedFor, { WorkedForEnd } from './WorkedFor'
import { turnFolds, type TurnFold } from '../lib/turnFolds'
import SubagentChip from './SubagentChip'
import BackgroundChip from './BackgroundChip'
import { isBackgroundCall } from '../lib/backgroundCalls'
import { usePendingPermissionsStore, type PermissionRequest } from '../store/pendingPermissions'
import ChatInput, { type PermissionAnswers } from './ChatInput'
import EditMessageBox from './EditMessageBox'
import TaskStrip from './TaskStrip'
import ZoomableImage from './ZoomableImage'
import ActivityStrip from './ActivityStrip'
import SessionRecap from './SessionRecap'
import { useChordLabel } from './ui/kbd'
import { COLUMN_CENTER, COLUMN_OFFSET, OUTSIDE_SCROLLER, SUMMARY_OFFSET, SUMMARY_WIDTH, columnVars } from '../lib/chatColumn'
import StatsModal from './StatsModal'
import CopyBlocksModal from './CopyBlocksModal'
import ReleaseNotesModal from './ReleaseNotesModal'
import InSessionSearchBar from './InSessionSearchBar'
import SummaryPanel from './SummaryPanel'
import Miniature, { useMiniature } from './Miniature'
import { findMatches } from '../utils/inSessionSearch'
import { useHighlightMatches } from '../hooks/useHighlightMatches'
import { useWorkingWord } from '../hooks/useWorkingWord'
import { parseMcpFromInit } from '../utils/mcpParsing'
import { useRateLimitStore } from '../store/rateLimit'
import { openLogin } from '../lib/workspaces'
import { useRunningStore, isSessionRunning } from '../store/running'
import { useStreamingDraftStore, appendDraft, clearDraft } from '../store/streamingDraft'
import { useUiStore } from '../store/ui'
import { useLoopsStore } from '../store/loops'
import { noteCommandDetails, noteSlashCommands, type CommandDetail } from '../lib/slashCommands'
import { noteModelId, noteModelVersion, noteOfferedModels } from '../store/modelVersions'
import type { OfferedModel } from '../lib/models'
import { closeAnsweredPermissionTabs, openFileInPanel } from '../lib/openFile'
import { denialPreamble } from '../lib/permissionPreview'
import SelectionAnnotator from './annotations/SelectionAnnotator'
import PromptTimeline from './PromptTimeline'
import SideQuestionSheet from './SideQuestionSheet'
import { buildTimeline, editedPaths } from '../lib/promptTimeline'
import AnnotationLayer from './annotations/AnnotationLayer'
import AnnotationReceipt from './annotations/AnnotationReceipt'
import { useAnnotationsStore } from '../store/annotations'
import { ANNOTATABLE, rangeAt } from '../lib/chatAnnotations'
import { flashRange } from '../lib/annotationHighlights'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import ChatBackdrop, { useChatBackdrop } from './ChatBackdrop'

const EMPTY_MESSAGES: Message[] = []
type ClaudeEventBase = { nyraSessionId?: string }

type ClaudeEvent = ClaudeEventBase & (
  | { type: 'tool_start'; tool_id: string; tool_name: string }
  | { type: 'tool_input'; tool_id: string; tool_name?: string; input: Record<string, unknown>; originalContent?: string | null }
  | { type: 'tool_result'; tool_id: string; content: string; is_error?: boolean }
  | { type: 'tool_denied'; tool_id: string; tool_name: string; input: Record<string, unknown>; originalContent?: string | null }
  | { type: 'usage'; input_tokens: number; output_tokens: number; cache_creation_input_tokens: number; cache_read_input_tokens: number; context_tokens?: number }
  | { type: 'context_window'; tokens: number }
  | { type: 'anchor'; uuid: string; session_id: string; provider?: Provider }
  /** `continues`: a steer was still unread, so the CLI is opening a turn of its
   *  own to deliver it and this result does not end the run. */
  | { type: 'result'; result: string; session_id: string; is_error: boolean; continues?: boolean }
  | { type: 'steer_delivered'; steer_id: number }
  | { type: 'error'; result: string }
  | { type: 'thinking'; thinking: string }
  | { type: 'stream_end' }
  | { type: 'system'; subtype: string; mcp_servers?: { name: string; status: string }[]; tools?: string[]; slash_commands?: string[]; model?: string; session_id?: string }
  | {
      type: 'rate_limit'
      status: string
      resetsAt: number
      rateLimitType: string
      windows?: Record<string, { resetsAt: number; utilization: number }> | null
    }
  | { type: 'assistant_text'; text: string }
  | { type: 'assistant_delta'; text: string; reset?: boolean }
  | { type: 'compact_boundary'; trigger?: string | null; pre_tokens?: number | null }
  | { type: 'goal_set'; condition: string }
  | { type: 'background_tasks'; tasks: { task_id: string; description: string; task_type?: string }[] }
  | { type: 'background_task_progress'; task_id: string; tool_use_id: string; activity: string; last_tool_name: string; subagent_type: string; duration_ms: number }
  | { type: 'subagent_stream'; tool_id: string; at: number; entries: SubagentWireEntry[] }
  | { type: 'subagent_model'; tool_id: string; model: string }
  | { type: 'subagent_reset'; tool_id: string }
  | { type: 'delegate_progress'; agent_id: string; entries: SubagentWireEntry[] }
  | { type: 'delegate_done'; agent_id: string; status: 'completed' | 'failed' | 'cancelled'; duration_ms: number; total_tokens: number; result?: string }
  | { type: 'delegate_model'; agent_id: string; provider: Provider; model: string; effort: string }
  | { type: 'plan_ready'; tool_id: string; path: string; plan: string }
  | { type: 'session_reset'; reason: string }
  | { type: 'ai_title'; title: string; fresh?: boolean }
  | { type: 'models'; models: OfferedModel[] }
  | { type: 'commands'; commands: CommandDetail[] }
  | { type: 'auth_required'; message: string }
)

/**
 * A subagent's end, as its own line where it happened.
 *
 * The spawn line used to change its verb to "finished" in place — up where the
 * agent was launched, which after a few minutes of other work is off screen,
 * so the moment it came back went unannounced. Codex writes the end as a new
 * line at the bottom, and this does the same. A synthetic tool call, like
 * GoalSet, so it sits in the transcript's order and persists with it.
 *
 * Deduplicated on agent and outcome: the background roster can report the same
 * agent gone more than once.
 */
function announceAgentEnd(sid: string, agent: Agent, status: 'done' | 'failed'): void {
  const store = useSessionsStore.getState()
  const session = store.sessions.find((s) => s.id === sid)
  const already = session?.messages.some(
    (m) =>
      m.role === 'tool_call' &&
      m.tool_name === 'SubagentEnded' &&
      m.input.agentToolId === agent.toolId &&
      m.input.status === status
  )
  if (already) return
  store.addMessage(sid, {
    id: newMessageId(),
    role: 'tool_call',
    tool_id: `ended-${agent.toolId}`,
    tool_name: 'SubagentEnded',
    input: { agentToolId: agent.toolId, name: agent.name, status },
    result: ''
  })
}

/**
 * The divider of a compaction in flight, per session. Outside the component: a
 * compaction outlives `Chat` being unmounted for the workflow canvas.
 */
const compacting = new Map<string, string>()
/** Nyra's own tool for handing work to another CLI, as either CLI names it. */
const DELEGATE_TOOL = 'mcp__nyra-app__nyra_agent'
/** A delegated agent's row: its CLI and effort under the name, the model on the
 *  badge. `default` is Nyra's word for "not known yet", which is left off. */
function delegateRow(provider: Provider, model: unknown, effort: unknown): { subagentType: string; model?: string } {
  const known = (v: unknown): v is string => typeof v === 'string' && v !== '' && v !== 'default'
  return {
    subagentType: [PROVIDER_LABEL[provider], known(effort) ? `${effort} effort` : null].filter(Boolean).join(' · '),
    ...(known(model) ? { model } : {})
  }
}
/** Which CLI is running each chat's turn. The chat can be moved to another
 *  before the turn's end arrives, and what that turn wrote is the first one's. */
const turnProvider = new Map<string, Provider>()

/**
 * Answers to open questions steered into a running turn and not yet read, by
 * steer id. Outside the component for the same reason as `compacting`.
 */
const deferredSteers = new Map<
  number,
  { sid: string; toolId: string; answer: string; answers: string; context?: MessageContext[] }
>()

/** One message per question Claude carried on past, so each is answered or kept
 *  on its own rather than as a set. */
function addDeferredQuestions(sid: string, deferred: AskQuestion[]): void {
  const at = Date.now()
  deferred.forEach((question, i) => {
    useSessionsStore.getState().addMessage(sid, {
      id: `${at}-later-${i}`,
      role: 'tool_call',
      tool_id: `ask-later-${at}-${i}`,
      tool_name: 'AskUserQuestion',
      input: { questions: [question] },
      deferred: 'open'
    })
  })
}

/**
 * The turn is over and these answers never reached Claude — stopped, or the CLI
 * went quiet. Open again rather than shown as sent, so they can be answered anew.
 */
function reopenUndelivered(sid: string): void {
  for (const [id, steer] of deferredSteers) {
    if (steer.sid !== sid) continue
    deferredSteers.delete(id)
    useSessionsStore.getState().setDeferredState(sid, steer.toolId, 'open', null)
  }
}

/** A compaction's divider, as a synthetic tool call — see `CompactionDivider`. */
function compactionMessage(input: CompactionInput): ToolCallMessage {
  const id = `compact-${Date.now()}`
  return { id, role: 'tool_call', tool_id: id, tool_name: 'Compaction', input, result: '' }
}

/** Close a compaction's divider: done with what the CLI reported, or failed. */
function finishCompaction(sid: string, toolId: string, status: 'done' | 'failed', tokens?: number): void {
  const store = useSessionsStore.getState()
  const message = store.sessions
    .find((s) => s.id === sid)
    ?.messages.find((m) => m.role === 'tool_call' && (m as ToolCallMessage).tool_id === toolId) as
    | ToolCallMessage
    | undefined
  compacting.delete(sid)
  if (!message) return
  const input = message.input as unknown as CompactionInput
  if (input.status !== 'running') return
  store.updateToolInput(sid, toolId, {
    ...input,
    status,
    durationMs: Date.now() - input.startedAt,
    ...(tokens !== undefined ? { tokens } : {})
  })
}

/** Tool calls that are a card to answer, not a line in a trace. */
const STANDALONE_TOOLS = new Set(['AskUserQuestion', 'ExitPlanMode', 'TaskChecklist', 'GoalSet', 'Skill', 'Compaction', FLOW_RUN_TOOL, SECRET_TOOL, CHAT_TOOL])
/** Also standalone: Claude asking questions, which is its own one-line chip. */
const standsAlone = (m: ToolCallMessage): boolean => STANDALONE_TOOLS.has(m.tool_name) || isQuestionnaireAsk(m)
/** What a finished turn keeps in view when its working folds away: what you
 *  were asked or answered, and what the turn ran into, rather than what it did. */
const IN_VIEW_TOOLS = new Set(['AskUserQuestion', 'ExitPlanMode', 'GoalSet', 'Compaction', FLOW_RUN_TOOL, SECRET_TOOL, CHAT_TOOL])
const staysInView = (m: Message): boolean =>
  m.role === 'error' ||
  (m.role === 'tool_call' && (IN_VIEW_TOOLS.has(m.tool_name) || isQuestionnaireAsk(m)))



// Panel state comes from the ui store rather than props: the title bar owns the
// toggles now, so threading them back down through App would be a detour.
/** How long after the last wheel event a swipe counts as over. */
const GESTURE_SETTLE_MS = 200

/**
 * Where a virtualised row sits. `top`, not the `translateY` TanStack's examples
 * use: WebKit — the window Nyra runs in — offsets a `position: sticky`
 * descendant by any transform between it and the scroller, so a code block's
 * header in a row translated 3000px down was pushed 3000px past where it should
 * stick, which is always the bottom of its block.
 */
function rowStyle(start: number, railed = false): React.CSSProperties {
  if (!railed) return { position: 'absolute', top: start, left: 0, width: '100%' }
  // Inside an opened turn: one segment of the rail that says what the turn
  // folds. Rows sit flush, so the segments meet into one line; it is centred on
  // the chevrons above and below it.
  return {
    position: 'absolute',
    top: start,
    left: 5,
    width: 'calc(100% - 5px)',
    borderLeft: '2px solid var(--border)',
    paddingLeft: 16
  }
}

export default function Chat(): React.JSX.Element {
  const running = useRunningStore((s) => s.running)
  const summaryOpen = useUiStore((s) => s.summaryOpen)
  const pipVisible = useMiniature() !== null
  const chatWidth = useSettingsStore((s) => s.chatWidth)
  const showTasks = useSettingsStore((s) => s.showTasks)
  const columnGeometry = useMemo(
    () => columnVars(summaryOpen || pipVisible, chatWidth),
    [summaryOpen, pipVisible, chatWidth]
  )
  const thinkingSince = useRunningStore((s) => s.thinkingSince)
  const [permissionQueue, setPermissionQueue] = useState<PermissionRequest[]>([])
  // The rail says which chats are stopped on a prompt, and the side panel shows
  // a prompt's whole diff; the queue is only here. Emptied on unmount, because
  // the queue goes with this component.
  useEffect(() => {
    usePendingPermissionsStore.getState().publish(permissionQueue)
    closeAnsweredPermissionTabs(new Set(permissionQueue.map((p) => p.tool_id)))
  }, [permissionQueue])
  useEffect(() => () => usePendingPermissionsStore.getState().publish([]), [])
  const messagesRef = useRef<HTMLDivElement>(null)
  /** The virtualised list inside the scroller, whose top is offset 0 for the virtualizer. */
  const listRef = useRef<HTMLDivElement>(null)
  /**
   * How far the top of the viewport is into the list.
   *
   * Read from layout rather than `scrollTop`: the scroller is bottom-anchored
   * (see the scroller's own comment), where `scrollTop` counts up from the
   * bottom and goes negative.
   */
  const listOffset = useCallback((): number => {
    const el = messagesRef.current
    const list = listRef.current
    if (!el || !list) return 0
    return Math.max(0, el.getBoundingClientRect().top - list.getBoundingClientRect().top)
  }, [])
  /** Height changes owed back to the scroll once the list has re-rendered. */
  const pendingShiftRef = useRef(0)
  /** Tells the virtualizer where the viewport is, outside a scroll event. */
  const reportOffsetRef = useRef<(() => void) | null>(null)
  const [showJumpBottom, setShowJumpBottom] = useState(false)
  const cleanupRef = useRef<(() => void) | null>(null)
  const permCleanupRef = useRef<(() => void) | null>(null)
  // Tracks tool_start before tool_input arrives (contains name before input is parsed)
  /** Sessions whose prose has already been streamed this turn, so the final
   *  `result` does not repeat the last paragraph. */
  const streamedTextRef = useRef<Set<string>>(new Set())
  const pendingToolsRef = useRef<Map<string, string>>(new Map())
  /** Tool calls that are opening a PR, waiting on the result that names it.
   *  The call says "open a PR" and only the result says which one, so the
   *  two halves have to be tied together across events. */
  const prCallsRef = useRef<Set<string>>(new Set())
  /** Sessions whose turn ended with a `result`, waiting on the `stream_end`
   *  behind it — the one way to tell a finished turn from an aborted one. */
  const turnResultRef = useRef<Set<string>>(new Set())
  /** Sessions Nyra is about to compact by itself, with how full they were. */
  const autoCompactRef = useRef<Map<string, number>>(new Map())
  const [isDragging, setIsDragging] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [copyBlocksOpen, setCopyBlocksOpen] = useState(false)
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeMatchIndex, setActiveMatchIndex] = useState(0)
  const dragCounterRef = useRef(0)
  const sendMessageRef = useRef<((text: string, images?: ImageAttachment[], files?: FileAttachment[], targetSessionId?: string, context?: MessageContext[], shown?: { text: string; answers: string }) => Promise<void>) | null>(null)
  // After 401, holds the prompt to re-send once /login succeeds, keyed by session id
  const pendingAuthRetryRef = useRef<Map<string, { text: string; images?: ImageAttachment[]; files?: FileAttachment[] }>>(new Map())
  // Extended thinking state: tracks when Claude is actively reasoning

  const skipPermissions = useSettingsStore((s) => s.skipPermissions)
  const planMode = useSettingsStore((s) => s.planMode)
  const updateSettings = useSettingsStore((s) => s.updateSettings)
  const [homedir, setHomedir] = useState('')

  useEffect(() => {
    window.api.system.homedir().then(setHomedir)
  }, [])

  useEffect(() => {
    const handler = (): void => setStatsOpen(true)
    window.addEventListener('nyra:open-stats', handler)
    return () => window.removeEventListener('nyra:open-stats', handler)
  }, [])

  useEffect(() => {
    const handler = (): void => setCopyBlocksOpen(true)
    window.addEventListener('nyra:open-copy', handler)
    return () => window.removeEventListener('nyra:open-copy', handler)
  }, [])

  useEffect(() => {
    const handler = (): void => setReleaseNotesOpen(true)
    window.addEventListener('nyra:open-release-notes', handler)
    return () => window.removeEventListener('nyra:open-release-notes', handler)
  }, [])

  // A message from outside the composer — the questionnaire's Send, a comment
  // on a design. Sent now if the chat is idle, queued behind the turn if not,
  // exactly as if it had been typed.
  useEffect(
    () =>
      receiveSendToChat(({ sessionId, text, context }) => {
        // A chat deleted since the message was meant for it has nobody to tell.
        if (!useSessionsStore.getState().sessions.some((s) => s.id === sessionId)) return
        if (isSessionRunning(sessionId)) {
          useSessionsStore.getState().enqueueMessage(sessionId, { text, context })
          return
        }
        void sendMessageRef.current?.(text, undefined, undefined, sessionId, context)
      }),
    []
  )

  useEffect(() => {
    const handler = (): void => {
      // After /login completes, re-send any prompts stashed by the auth_required handler
      const pending = pendingAuthRetryRef.current
      pendingAuthRetryRef.current = new Map()
      for (const [, payload] of pending) {
        sendMessageRef.current?.(payload.text, payload.images, payload.files)
      }
    }
    window.addEventListener('nyra:login-success', handler)
    return () => window.removeEventListener('nyra:login-success', handler)
  }, [])

  useEffect(() => {
    const handleStart = (e: Event): void => {
      const { prompt, intervalMs } = (e as CustomEvent).detail
      const sid = useSessionsStore.getState().activeSessionId
      if (!sid) return

      // Stop existing loop for this session
      useLoopsStore.getState().removeLoop(sid)

      // Info message
      const fmt = intervalMs < 60_000 ? `${intervalMs / 1000}s` : intervalMs < 3_600_000 ? `${intervalMs / 60_000}m` : `${intervalMs / 3_600_000}h`
      useSessionsStore.getState().addMessage(sid, {
        id: newMessageId(), role: 'assistant',
        text: `Loop started: **"${prompt}"** every ${fmt}. Type \`/loop stop\` to cancel.`
      })

      // Fire first iteration immediately
      sendMessageRef.current?.(prompt)

      const intervalId = setInterval(() => {
        if (isSessionRunning(sid)) {
          useLoopsStore.getState().skipLoop(sid)
          return
        }
        useLoopsStore.getState().tickLoop(sid)
        sendMessageRef.current?.(prompt)
      }, intervalMs)

      useLoopsStore.getState().addLoop({
        sessionId: sid, prompt, intervalMs, intervalId,
        runCount: 1, skippedCount: 0, startedAt: Date.now()
      })
    }

    const handleStop = (): void => {
      const sid = useSessionsStore.getState().activeSessionId
      if (!sid) return
      const loops = useLoopsStore.getState()
      if (loops.loops.has(sid)) {
        loops.removeLoop(sid)
        useSessionsStore.getState().addMessage(sid, {
          id: newMessageId(), role: 'assistant', text: 'Loop stopped.'
        })
      }
    }

    window.addEventListener('nyra:start-loop', handleStart)
    window.addEventListener('nyra:stop-loop', handleStop)
    return () => {
      window.removeEventListener('nyra:start-loop', handleStart)
      window.removeEventListener('nyra:stop-loop', handleStop)
    }
  }, [])

  // Clean up loops when sessions are deleted
  useEffect(() => {
    return useSessionsStore.subscribe((state, prev) => {
      const removed = prev.sessions.filter((s) => !state.sessions.find((ns) => ns.id === s.id))
      for (const s of removed) {
        useLoopsStore.getState().removeLoop(s.id)
      }
    })
  }, [])

  const activeSessionId = useSessionsStore((state) => state.activeSessionId)
  const activeSession = useSessionsStore((state) =>
    state.sessions.find((s) => s.id === state.activeSessionId) ?? null
  )
  const messages = activeSession?.messages ?? EMPTY_MESSAGES
  const cwd = useSessionsStore(activeCwd) || homedir
  const usage = activeSession?.usage ?? null

  const isLoading = activeSessionId ? running[activeSessionId] === true : false
  // A new or restored worktree's Setup takes the indicator's place until it is done.
  const settingUp = useScriptsStore((s) => (activeSessionId ? !!s.setups[activeSessionId] : false))
  // A file restore holds the chat still the way a turn does: the versions it is
  // moving between must not move under it.
  const restoring = useRestoresStore((s) => (activeSessionId ? s.busy[activeSessionId] : undefined))
  const frozen = isLoading || restoring !== undefined
  const caps = capabilitiesOf(activeSession)

  // Between turns, what Claude will come back from. Without it a chat waiting
  // on a test run or a monitor looked exactly like one that was done.
  const roster = useBackgroundAgentsStore((s) =>
    activeSessionId ? s.bySession[activeSessionId] : undefined
  )
  const sessionProcesses = useProcessesStore((s) =>
    activeSessionId ? (s.bySession[activeSessionId] ?? EMPTY_PROCESSES) : EMPTY_PROCESSES
  )
  // A flow this chat started is the same kind of thing: work Claude will hear
  // back from. A paused one is waiting on you instead, and says so in the composer.
  const flowRuns = useFlowRunsStore((s) => s.runs)
  const waiting = useMemo(() => {
    const background = roster ? waitingOn(roster, sessionProcesses) : []
    const flows: WaitingTask[] = Object.values(flowRuns)
      .filter((r) => r.chatId === activeSessionId && r.status === 'running')
      .map((r) => ({ taskId: r.executionId, description: r.workflowName, kind: 'flow' }))
    return flows.length > 0 ? [...background, ...flows] : background
  }, [roster, sessionProcesses, flowRuns, activeSessionId])
  // A self-paced /loop between rounds: the turn ended on a ScheduleWakeup, and
  // the CLI starts the next round by itself.
  const wakeAt = useWakeAt(activeSession)

  // Build virtual items: interleave date separators with messages, plus loading indicator
  type VirtualItem =
    | { kind: 'separator'; label: string; before: string }
    | { kind: 'message'; msg: Message; idx: number }
    | { kind: 'tool_group'; messages: ToolCallMessage[]; firstId: string }
    | { kind: 'memory'; writes: MemoryWrite[]; calls: ToolCallMessage[]; firstId: string }
    | { kind: 'agents'; messages: ToolCallMessage[]; ended: boolean; firstId: string }
    | { kind: 'background'; message: ToolCallMessage }
    | { kind: 'worked'; fold: TurnFold; open: boolean }
    | { kind: 'worked_end'; fold: TurnFold }
    | { kind: 'loading' }
    | { kind: 'waiting'; tasks: WaitingTask[]; wakeAt: number | null }

  // A finished turn's tool calls and narration, behind one "Worked for" row.
  // Calls the checklist setting leaves out are not folded: they are not there.
  const folds = useMemo(
    () =>
      turnFolds(
        messages,
        isLoading,
        (m) =>
          staysInView(m) ||
          (!showTasks && m.role === 'tool_call' && (m.tool_name === 'TaskChecklist' || TODO_TOOLS.includes(m.tool_name)))
      ),
    [messages, isLoading, showTasks]
  )
  // Kept here rather than in the row: an open turn is more rows, not a taller one.
  const [openTurns, setOpenTurns] = useState<ReadonlySet<string>>(() => new Set())
  const openTurn = useCallback((id: string, open: boolean) => {
    setOpenTurns((prev) => {
      if (prev.has(id) === open) return prev
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const virtualItems = useMemo((): VirtualItem[] => {
    const items: VirtualItem[] = []
    // An opened turn whose last folded message was the one before: it closes
    // here, after whatever that message joined or started.
    let closing: TurnFold | null = null
    for (let idx = 0; idx < messages.length; idx++) {
      const msg = messages[idx]
      if (closing) {
        items.push({ kind: 'worked_end', fold: closing })
        closing = null
      }
      if (msg.timestamp) {
        const msgDate = new Date(msg.timestamp)
        const prevMsg = idx > 0 ? messages[idx - 1] : null
        const prevDate = prevMsg?.timestamp ? new Date(prevMsg.timestamp) : null
        if (!prevDate || msgDate.toDateString() !== prevDate.toDateString()) {
          const today = new Date()
          const yesterday = new Date(today)
          yesterday.setDate(yesterday.getDate() - 1)
          let label: string
          if (msgDate.toDateString() === today.toDateString()) label = 'Today'
          else if (msgDate.toDateString() === yesterday.toDateString()) label = 'Yesterday'
          else label = msgDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
          items.push({ kind: 'separator', label, before: msg.id })
        }
      }

      const fold = folds.get(msg.id)
      if (fold) {
        const open = openTurns.has(fold.id)
        if (fold.first === msg.id) items.push({ kind: 'worked', fold, open })
        if (!open) continue
        if (fold.last === msg.id) closing = fold
      }

      // Group consecutive tool_call messages
      if (msg.role === 'tool_call') {
        const tc = msg as ToolCallMessage
        // With the checklist turned off, none of it is in the transcript: not
        // the finished list, and not the trace lines of the CLI's own to-do
        // tools either. Left out here rather than drawn as nothing, so no
        // empty row keeps its padding and a strip never says "updated todo
        // list" about calls it no longer shows.
        if (!showTasks && (tc.tool_name === 'TaskChecklist' || TODO_TOOLS.includes(tc.tool_name))) continue
        // Writing a memory is one event even though it is two writes — the
        // memory, then its pointer line in MEMORY.md — so consecutive ones
        // collect into a single card rather than announcing the bookkeeping.
        const memory = memoryWritesFrom(tc)
        if (memory.length > 0) {
          const last = items[items.length - 1]
          if (last?.kind === 'memory') {
            last.writes.push(...memory)
            last.calls.push(tc)
            continue
          }
          // Looks at memory just before the write belong to it, not to the run
          // of tool calls they happened to land in.
          const peeked: ToolCallMessage[] = []
          if (last?.kind === 'tool_group') {
            while (last.messages.length > 0 && isMemoryPeek(last.messages[last.messages.length - 1])) {
              peeked.unshift(last.messages.pop()!)
            }
            if (last.messages.length === 0) items.pop()
          }
          const calls = [...peeked, tc]
          items.push({ kind: 'memory', writes: memory, calls, firstId: calls[0].id })
          continue
        }
        // ...and so do the ones after it, like reading MEMORY.md back.
        if (isMemoryPeek(tc)) {
          const last = items[items.length - 1]
          if (last?.kind === 'memory') {
            last.calls.push(tc)
            continue
          }
        }
        // A spawned subagent is news in its own right, not "1 other tool".
        // Parallel spawns arrive back to back and share one line.
        if (tc.tool_name === 'Agent' || tc.tool_name === 'Task' || tc.tool_name === 'SubagentEnded') {
          const ended = tc.tool_name === 'SubagentEnded'
          const last = items[items.length - 1]
          // Ends share a line only when they ended the same way.
          if (
            last?.kind === 'agents' &&
            last.ended === ended &&
            (!ended || last.messages[0].input.status === tc.input.status)
          ) {
            last.messages.push(tc)
          } else {
            items.push({ kind: 'agents', messages: [tc], ended, firstId: tc.id })
          }
          continue
        }
        // Same for a shell or monitor left running: its call returns at once,
        // so inside a tool strip it read as done while it was still going.
        if (tc.tool_name === 'BackgroundEnded' || isBackgroundCall(tc)) {
          items.push({ kind: 'background', message: tc })
          continue
        }
        // Anything the user has to read or answer stands alone. Folded into a
        // run of tool calls it becomes "1 other tool" inside a collapsed strip,
        // which is exactly where the plan card went missing.
        if (tc.denied || standsAlone(tc)) {
          items.push({ kind: 'tool_group', messages: [tc], firstId: tc.id })
        } else {
          const last = items[items.length - 1]
          if (
            last?.kind === 'tool_group' &&
            !last.messages.some((m) => m.denied || standsAlone(m))
          ) {
            last.messages.push(tc)
          } else {
            items.push({ kind: 'tool_group', messages: [tc], firstId: tc.id })
          }
        }
      } else {
        items.push({ kind: 'message', msg, idx })
      }
    }
    if (closing) items.push({ kind: 'worked_end', fold: closing })
    // A compaction's divider is its own progress; a thinking indicator under it
    // would say the same thing twice.
    const last = messages[messages.length - 1] as ToolCallMessage | undefined
    const compactingNow = last?.role === 'tool_call' && last.tool_name === 'Compaction' && last.input.status === 'running'
    if ((isLoading || settingUp) && !compactingNow) items.push({ kind: 'loading' })
    else if (waiting.length > 0 || wakeAt !== null) items.push({ kind: 'waiting', tasks: waiting, wakeAt })
    return items
  }, [messages, isLoading, settingUp, waiting, wakeAt, showTasks, folds, openTurns])

  // The rows an opened turn puts back, between its "Worked for" row and its end.
  const railed = useMemo(() => {
    let inside = false
    return virtualItems.map((item) => {
      if (item.kind === 'worked') {
        inside = item.open
        return false
      }
      if (item.kind === 'worked_end') inside = false
      return inside
    })
  }, [virtualItems])

  /**
   * The assistant message that closes each turn — the last one before the next
   * user message. Only it carries Copy and the timestamp. Every narration line
   * mid-turn used to reserve that row too, invisible until hovered, and it was
   * most of the gap under "I will load the skill" before the chip it announced.
   * The turn still running has no end yet.
   */
  const turnEnds = useMemo(() => {
    const ends = new Set<string>()
    let found = isLoading
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.role === 'user') found = false
      else if (m.role === 'assistant' && !found) {
        ends.add(m.id)
        found = true
      }
    }
    return ends
  }, [messages, isLoading])

  // Edited and regenerated messages: their switchers, and where Regenerate goes.
  const versionSets = activeSession?.versions
  const versionViewsById = useMemo(() => versionViews(messages, versionSets, turnEnds), [messages, versionSets, turnEnds])
  const regensById = useMemo(() => turnRegens(messages, turnEnds), [messages, turnEnds])
  // What an edit could put back: the files edited from that message on, when
  // it has a checkpoint to rewind to and a conversation to do it in.
  const diskSession = activeSession?.diskSession
  const editRestoreCount = useMemo(() => {
    const at = editingMessageId ? messages.findIndex((m) => m.id === editingMessageId) : -1
    if (at < 0 || !diskSession || !caps.fileRestore || !(messages[at] as TextMessage).checkpoint) return 0
    return editedPaths(messages.slice(at)).length
  }, [editingMessageId, messages, diskSession, caps.fileRestore])

  // The fork lines, keyed by the message each goes under. Selected as a string
  // so a store change that moves no line re-renders nothing.
  const forkMarksKey = useSessionsStore((state) => JSON.stringify(forkMarks(state.sessions, state.activeSessionId)))
  const marksAfter = useMemo(() => {
    const byMessage = new Map<string, ForkMarkSpec[]>()
    for (const mark of JSON.parse(forkMarksKey) as ForkMarkSpec[]) {
      byMessage.set(mark.after, [...(byMessage.get(mark.after) ?? []), mark])
    }
    return byMessage
  }, [forkMarksKey])

  // Virtualizer setup
  const virtualizer = useVirtualizer({
    count: virtualItems.length,
    getScrollElement: () => messagesRef.current,
    // Close to what each kind of row really measures. Every row starts at its
    // estimate and corrects to its real height once it renders, and a row above
    // the viewport that corrects mid-swipe moves what you are reading by the
    // difference — so the nearer the guess, the smaller that move.
    estimateSize: (index) => {
      const item = virtualItems[index]
      if (!item) return 80
      if (item.kind === 'message') {
        const length = 'text' in item.msg && typeof item.msg.text === 'string' ? item.msg.text.length : 0
        return item.msg.role === 'user' ? Math.max(80, 60 + length * 0.3) : Math.max(40, length * 0.42)
      }
      if (item.kind === 'loading' || item.kind === 'waiting') return 60
      return 34
    },
    overscan: 5,
    observeElementOffset: (instance, cb) => {
      const el = instance.scrollElement
      if (!el) return
      let idle = 0
      const onScroll = (): void => {
        cb(listOffset(), true)
        window.clearTimeout(idle)
        idle = window.setTimeout(() => cb(listOffset(), false), 150)
      }
      el.addEventListener('scroll', onScroll, { passive: true })
      // A bottom-anchored list opens at the bottom without scrolling, and grows
      // above the viewport without scrolling either, so no event reports either.
      reportOffsetRef.current = () => cb(listOffset(), false)
      reportOffsetRef.current()
      return () => {
        el.removeEventListener('scroll', onScroll)
        window.clearTimeout(idle)
        reportOffsetRef.current = null
      }
    },
    // Relative to where the viewport is now, so it holds whichever way the
    // scroller counts.
    scrollToFn: (offset, { adjustments = 0, behavior }) => {
      const el = messagesRef.current
      if (!el) return
      el.scrollTo?.({ top: el.scrollTop + offset + adjustments - listOffset(), behavior })
    },
    getItemKey: (index) => {
      const item = virtualItems[index]
      // The virtualizer can ask about an index that no longer exists — during a
      // session switch it still holds the previous conversation's count for a
      // render. Reading `.kind` off nothing throws and takes the chat with it.
      if (!item) return `gone-${index}`
      // Keyed by the message it precedes, not its position, so its measured
      // height can be kept for the chat across a switch away and back.
      if (item.kind === 'separator') return `sep-${item.before}`
      if (item.kind === 'loading') return 'loading'
      if (item.kind === 'waiting') return 'waiting'
      if (item.kind === 'tool_group') return `tg-${item.firstId}`
      if (item.kind === 'memory') return `mem-${item.firstId}`
      if (item.kind === 'agents') return `ag-${item.firstId}`
      if (item.kind === 'background') return `bg-${item.message.id}`
      if (item.kind === 'worked') return `wk-${item.fold.id}`
      if (item.kind === 'worked_end') return `wke-${item.fold.id}`
      return item.msg.id
    },
  })

  /**
   * What a row changing height does to the view.
   *
   * The scroller is bottom-anchored, so a row above the viewport that grows
   * extends the page upward and nothing you are looking at moves: no scroll is
   * written. That is the case that used to jump, constantly, on the way up —
   * every row arrives at an estimate and corrects to its real height just above
   * the fold, and the old top-anchored list could only hide that by writing
   * `scrollTop` mid-swipe. WebKit mishandles that write while a trackpad's
   * momentum is running; it was caught sending the view to the top of the
   * conversation.
   *
   * The opposite case now needs the help: a row in or below the viewport that
   * grows would push what is above it up. That is owed back to the scroll once
   * the list has re-rendered at its new height (the layout effect below), unless
   * you are following the bottom, where pushing up is the point, or mid-swipe.
   */
  /** When the wheel or a touch last moved the transcript. Momentum keeps firing wheel events. */
  const lastGestureAtRef = useRef(0)
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, delta, instance) => {
    const top = listOffset()
    const following = stuckToBottomRef.current
    const swiping = performance.now() - lastGestureAtRef.current < GESTURE_SETTLE_MS
    if (item.start >= top && !following && !swiping) {
      pendingShiftRef.current += delta
    } else if (instance.scrollOffset !== null) {
      // No scroll event will report it, so keep the virtualizer's idea of
      // where the viewport is in step with the list growing above it.
      instance.scrollOffset += delta
    }
    return false
  }
  useLayoutEffect(() => {
    const shift = pendingShiftRef.current
    pendingShiftRef.current = 0
    const el = messagesRef.current
    if (el && shift !== 0) el.scrollTop -= shift
    // Re-sync when the viewport moved through the list without a scroll event:
    // opening a chat, switching to one, rows growing above. Converges, because
    // it only reports when the two disagree.
    if (Math.abs((virtualizer.scrollOffset ?? 0) - listOffset()) > 1) reportOffsetRef.current?.()
  })

  /**
   * The plan waiting on an answer, if any.
   *
   * Pinned above the composer rather than left in the transcript: the card is
   * raised when the plan file is written, which is mid-turn, so anything Claude
   * says afterwards pushes it out of view — and the transcript now follows to the
   * bottom, so it scrolls straight past the one thing that wants you.
   */
  const pendingPlans = usePlanApprovalStore((s) => s.pending)
  const pendingPlan = useMemo(() => {
    if (!activeSessionId) return null
    const owed = Object.keys(pendingPlans).filter((id) => pendingPlans[id] === activeSessionId)
    if (owed.length === 0) return null
    // Newest wins: a revised plan supersedes the draft it replaced.
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.role === 'tool_call' && owed.includes((m as ToolCallMessage).tool_id)) {
        return m as ToolCallMessage
      }
    }
    return null
  }, [pendingPlans, activeSessionId, messages])

  /**
   * The question waiting on an answer, if any.
   *
   * Fused into the composer rather than left in the transcript: you answer a
   * question by typing, and the box you type into is down there. Only the newest
   * one counts — an older question the turn moved past is a record, not a prompt.
   */
  const pendingQuestion = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.role !== 'tool_call') continue
      const tc = m as ToolCallMessage
      // One Claude carried on past is the tray's, and never stops anything.
      if (tc.tool_name !== 'AskUserQuestion' || tc.deferred) continue
      return tc.result === undefined && tc.denied !== true && !tc.ignored ? tc : null
    }
    return null
  }, [messages])

  /** Questions Claude carried on past and the user has not settled, oldest first. */
  const openDeferred = useMemo(
    () =>
      messages.filter(
        (m): m is ToolCallMessage =>
          m.role === 'tool_call' && (m as ToolCallMessage).deferred === 'open'
      ),
    [messages]
  )

  /**
   * Re-read the branch this chat is on.
   *
   * It used to be written once, when a worktree was created, and never again —
   * so a plain chat never had one at all, and a `git checkout` the agent ran was
   * invisible everywhere in the UI. Cheap enough to ask after every turn, which
   * catches a checkout however it happened: the agent, a terminal, a script.
   */
  const refreshBranch = useCallback((sid: string): void => {
    const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)
    if (!session?.cwd) return
    void window.api.git
      .branch(session.cwd)
      .then((branch) => {
        const store = useSessionsStore.getState()
        const current = store.sessions.find((s) => s.id === sid)
        if (!current || current.branch === branch) return
        store.setGitInfo(sid, { isGitRepo: !!branch, branch })
      })
      .catch(() => {
        /* not a repo, or git is unavailable — leave what we had */
      })
  }, [])

  /** False once the user scrolls up — their position is theirs until they come back. */
  const stuckToBottomRef = useRef(true)
  /** Measured row heights per chat, kept across a switch away and back. */
  const rowSizesRef = useRef(new Map<string, Map<string | number | bigint, number>>())
  const rowSizesOwnerRef = useRef<string | null>(null)
  /**
   * The user asked to go up, by wheel, touch or key, and has not come back to
   * the very bottom since.
   *
   * Distance alone cannot say that. The first 200px of a scroll up still read as
   * "at the bottom", and in that window every row that scrolls into view is
   * measured against its 80px estimate, the total height moves, and following
   * pulled the view back down — the nudge the wrong way. Intent is known the
   * moment the wheel turns, so it is taken from there.
   */
  const heldAwayRef = useRef(false)

  /** Follow to the bottom, once. A plain write rather than `scrollToIndex`: the
   *  library's version keeps re-asserting its target every frame for up to five
   *  seconds, and nothing cancels that when the user starts scrolling. Callers
   *  re-run on every height change, so the re-assertion is not needed. */
  const pinToBottom = useCallback((): void => {
    const el = messagesRef.current
    // Bottom-anchored: the bottom is zero.
    if (el && el.scrollTop !== 0) el.scrollTop = 0
  }, [])

  /**
   * Start the list from nothing when the conversation changes.
   *
   * Measured heights are cached per item, and that cache outlived the session it
   * was measured in: switching chats left the scrollbar sized for the previous
   * transcript, items positioned at its offsets, and any row the virtualizer
   * still reported keeping the DOM node it had rendered there — one stray tool
   * call from a conversation you were not looking at, floating in a screen of
   * empty space. `measure()` drops the cache so the new list is measured as
   * itself.
   */
  useEffect(() => {
    if (activeSessionId) refreshBranch(activeSessionId)
  }, [activeSessionId, refreshBranch])

  useEffect(() => {
    stuckToBottomRef.current = true
    heldAwayRef.current = false
    // Keep what was measured for the chat being left, and start this one from
    // what was measured for it last time. Without that, coming back to a chat
    // measured every row again on the way up, and each correction was another
    // chance to jump.
    const leaving = rowSizesOwnerRef.current
    if (leaving) rowSizesRef.current.set(leaving, new Map(virtualizer.itemSizeCache))
    virtualizer.measure()
    const kept = activeSessionId ? rowSizesRef.current.get(activeSessionId) : undefined
    if (kept) {
      for (const [key, size] of kept) {
        if (key !== 'loading' && key !== 'waiting') virtualizer.itemSizeCache.set(key, size)
      }
    }
    rowSizesOwnerRef.current = activeSessionId
    pinToBottom()
  }, [activeSessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Follow the conversation unless the user has scrolled away from it.
   *
   * Two things used to go wrong. It only fired when the item *count* grew, so a
   * message that got longer — or a tool group that gained a tool — scrolled
   * nothing. And the list is virtualized with an 80px estimate, so scrolling to
   * a card that turns out to be 600px tall landed near its top and stopped: a
   * question card could arrive fully off-screen and look like nothing happened.
   *
   * Keying on the measured total height fixes both. Every re-measure re-asserts
   * the bottom, so the view settles there however wrong the estimate was.
   */
  const totalSize = virtualizer.getTotalSize()
  useEffect(() => {
    if (!stuckToBottomRef.current || virtualItems.length === 0) return
    pinToBottom()
  }, [virtualItems.length, totalSize]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Stay pinned when the viewport shrinks under you.
   *
   * The strips above the composer come and go — an agent starts, a checklist
   * appears — and each one takes height from the transcript. The content has not
   * changed, so nothing above re-scrolls, and `scrollTop` stays where it was:
   * the last line you were reading slides up behind the strip that just
   * appeared. Re-assert the bottom whenever the box itself resizes.
   */
  useEffect(() => {
    const el = messagesRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (!stuckToBottomRef.current || virtualItems.length === 0) return
      pinToBottom()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [virtualItems.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Track scroll position to show/hide "jump to bottom" button
  useEffect(() => {
    const el = messagesRef.current
    if (!el) return
    const onScroll = (): void => {
      // Bottom-anchored, so the distance from the bottom is how far `scrollTop` has gone negative.
      const distanceFromBottom = Math.abs(el.scrollTop)
      setShowJumpBottom(distanceFromBottom > 300)
      // Back at the very bottom, so following is theirs to resume.
      if (heldAwayRef.current && distanceFromBottom <= 2) heldAwayRef.current = false
      // Read once here rather than at each new message: by then the scroll has
      // already been re-asserted and every position looks like the bottom.
      stuckToBottomRef.current = !heldAwayRef.current && distanceFromBottom < 200
    }
    const holdAway = (): void => {
      heldAwayRef.current = true
      stuckToBottomRef.current = false
      // A `scrollToIndex` still settling — opening the chat, the jump button —
      // would otherwise go on writing `scrollTop` under the hand for seconds.
      // Private in the types, so reached around them.
      ;(virtualizer as unknown as { scrollState: unknown }).scrollState = null
    }
    const onWheel = (event: WheelEvent): void => {
      lastGestureAtRef.current = performance.now()
      if (event.deltaY < 0) holdAway()
    }
    const onTouchMove = (): void => {
      lastGestureAtRef.current = performance.now()
      holdAway()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'PageUp' || event.key === 'Home' || event.key === 'ArrowUp') holdAway()
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    el.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('keydown', onKey)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // In-session search: toggle, close on session switch, highlight matches
  useEffect(() => {
    const toggle = (): void => setSearchOpen((o) => !o)
    window.addEventListener('nyra:toggle-insession-search', toggle)
    return () => window.removeEventListener('nyra:toggle-insession-search', toggle)
  }, [])

  useEffect(() => {
    setSearchOpen(false)
    setSearchQuery('')
    setActiveMatchIndex(0)
  }, [activeSessionId])

  // Two things happen on opening a chat. The transcript is read back for PRs the
  // live path never saw — chats that predate it, and the restart-between-call-
  // and-result case — and then whatever is on the session has its colour
  // re-asked, because a PR merges on github.com without telling us. In that
  // order: a PR recovered a moment ago should get its state in the same pass
  // rather than waiting for the next time you open the chat. Both are cheap on
  // a chat with nothing to find, which matters because switching chats is
  // something you do dozens of times an hour.
  useEffect(() => {
    if (!activeSessionId) return
    backfillPrs(activeSessionId)
    syncStalePrs(activeSessionId)
  }, [activeSessionId])

  const searchMatches = useMemo(() => searchOpen ? findMatches(messages, searchQuery) : [], [searchOpen, messages, searchQuery])
  const searchMatchCount = searchMatches.length

  useEffect(() => {
    setActiveMatchIndex(0)
  }, [searchQuery])

  const handleSearchNext = useCallback(() => {
    if (searchMatchCount === 0) return
    setActiveMatchIndex((i) => (i + 1) % searchMatchCount)
  }, [searchMatchCount])

  const handleSearchPrev = useCallback(() => {
    if (searchMatchCount === 0) return
    setActiveMatchIndex((i) => (i - 1 + searchMatchCount) % searchMatchCount)
  }, [searchMatchCount])

  const handleSearchClose = useCallback(() => {
    setSearchOpen(false)
    setSearchQuery('')
    setActiveMatchIndex(0)
  }, [])

  useHighlightMatches(messagesRef, searchOpen ? searchQuery : '', activeMatchIndex)

  // Start the chat's process while the user is still reading or typing, so the
  // first send skips the CLI's cold start. Rust does nothing for a chat that
  // already has one. Not for a worktree still to be made — the send creates it
  // and runs there — or a fork's first message, which spawns rewound. Nor for a
  // new chat the worktree default is still deciding about, which would warm a
  // process in the checkout only to replace it.
  useEffect(() => {
    if (!activeSessionId || isSessionRunning(activeSessionId)) return
    const s = useSessionsStore.getState().sessions.find((x) => x.id === activeSessionId)
    if (!s?.cwd || s.pendingWorktree || (!providerSessionId(s) && anchorFor(s, s.resumeFrom))) return
    const deciding =
      useSettingsStore.getState().worktreeByDefault &&
      !!s.projectId &&
      s.pendingWorktree === undefined &&
      !s.worktree &&
      !s.forkOf &&
      s.messages.length === 0
    if (deciding) return
    window.api.claude
      .prewarm(s.cwd, providerSessionId(s), activeSessionId, spawnSettingsForSession(activeSessionId))
      .catch(() => {})
  }, [activeSessionId])


  const subscribeToEvents = useCallback(() => {
    if (cleanupRef.current) cleanupRef.current()
    if (permCleanupRef.current) permCleanupRef.current()

    const cleanup = window.api.claude.onEvent((raw: unknown) => {
      const event = raw as ClaudeEvent
      const { addMessage, setProviderSessionId, updateToolResult, addTask, updateTask, setTasks, removeTask, setTaskId, addAgent, updateAgent, addUsage, setMcpServers } =
        useSessionsStore.getState()
      // Route events to the session identified by nyraSessionId tag
      const sid = event.nyraSessionId ?? useSessionsStore.getState().activeSessionId
      if (!sid) return

      // A turn nobody sent. When a background shell, monitor or subagent reports
      // back, the CLI starts a turn by itself — and `startRun` only ever ran on
      // send, so that turn streamed in with no indicator and an idle send
      // button. The main thread's own output is the tell: a subagent's never
      // reaches here as these types. `result` ends it like any other turn.
      if (
        (event.type === 'tool_start' ||
          event.type === 'assistant_text' ||
          event.type === 'assistant_delta' ||
          event.type === 'thinking') &&
        !useRunningStore.getState().running[sid]
      ) {
        useRunningStore.getState().startRun(sid)
      }

      // The reply as it is typed. Only a preview: the finished block arrives as
      // `assistant_text` and becomes the message, and anything that ends or
      // interrupts the block takes the draft down with it.
      if (event.type === 'assistant_delta') {
        appendDraft(sid, event.text, event.reset === true)
        return
      }
      if (DRAFT_ENDERS.has(event.type)) clearDraft(sid)

      // The account's own model list, answered once per process. Global rather
      // than per chat: it is the same account whichever chat asked.
      if (event.type === 'models') {
        noteOfferedModels(event.models)
        return
      }

      // The same answer's command list, which is the only place the CLI says
      // what each command takes. Global for the same reason.
      if (event.type === 'commands') {
        noteCommandDetails(event.commands)
        return
      }

      if (event.type === 'ai_title') {
        const before = useSessionsStore.getState().sessions.find((s) => s.id === sid)?.title
        useSessionsStore.getState().applyAiTitle(sid, event.title, event.fresh === true)
        // Only a title the chat actually took: a fork turns its source's away.
        if (useSessionsStore.getState().sessions.find((s) => s.id === sid)?.title !== before) {
          void nameWorktreeAfterTitle(sid)
        }
        return
      }

      if (event.type === 'system' && event.subtype === 'init') {
        // Recorded now rather than at `result`, so a chat whose app dies
        // mid-turn resumes its conversation instead of starting a blank one.
        if (event.session_id) setProviderSessionId(sid, event.session_id)
        if (event.mcp_servers) {
          setMcpServers(sid, parseMcpFromInit(event.mcp_servers, event.tools ?? []))
        }
        // What this CLI actually supports, rather than what we last wrote down.
        if (event.slash_commands) noteSlashCommands(event.slash_commands)
        // And what the alias we sent turned out to mean. Read back off the same
        // helper that produced the spawn, so the pair recorded is the request
        // that was actually made and the answer it actually got. Filed twice
        // over: against this chat, which is the only thing that can say what
        // the process now running is on, and against the alias, which is how
        // an unopened model gets a version number next to it in the picker.
        // Claude's ids only: Codex names its model here too, and a GPT id
        // filed against `''` would relabel Claude's Default.
        const spawned = spawnSettingsForSession(sid)
        if (event.model && spawned.provider === 'claude') {
          noteModelVersion(spawned.model, event.model)
          useSessionsStore.getState().noteResolvedModel(sid, spawned.model, event.model)
        }
        return
      }

      if (event.type === 'usage') {
        addUsage(sid, {
          inputTokens: event.input_tokens,
          outputTokens: event.output_tokens,
          cacheCreationTokens: event.cache_creation_input_tokens,
          cacheReadTokens: event.cache_read_input_tokens
        })

        // Subagent calls carry no reading: they are not this conversation's context.
        if (event.context_tokens === undefined) return
        useSessionsStore.getState().setContext(sid, { contextTokens: event.context_tokens })

        // Auto-compaction check. Only against a window the CLI has reported: a
        // guessed one either compacts a chat that had room — a full summarising
        // pass for nothing — or never fires at all.
        const { autoCompact, autoCompactThreshold } = useSettingsStore.getState()
        const sess = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        const fill = contextFill(sess)
        if (sess && fill?.measured && fill.pct < autoCompactThreshold && sess.autoCompacted) {
          // A compaction worked, or the chat was rewound: arm it again.
          useSessionsStore.getState().setAutoCompacted(sid, false)
        }
        if (autoCompact && fill?.measured) {
          if (sess && providerSessionId(sess) && !sess.autoCompacted) {
            if (fill.pct >= autoCompactThreshold) {
              const isBusy = isSessionRunning(sid)
              if (isBusy) {
                useSessionsStore.getState().setPendingAutoCompact(sid, true)
              } else {
                useSessionsStore.getState().setAutoCompacted(sid, true)
                autoCompactRef.current.set(sid, fill.pct)
                setTimeout(() => sendMessageRef.current?.('/compact', undefined, undefined, sid), 150)
              }
            }
          }
        }
        return
      }

      if (event.type === 'context_window') {
        useSessionsStore.getState().setContext(sid, { contextWindow: event.tokens })
        return
      }

      if (event.type === 'anchor') {
        useSessionsStore.getState().setAnchor(sid, { sessionId: event.session_id, uuid: event.uuid, provider: event.provider ?? 'claude' })
        return
      }

      if (event.type === 'rate_limit') {
        // This chat's account's limits: credited to its workspace, never to
        // whichever one happens to be on screen.
        const workspaceId = workspaceIdForSession(useSessionsStore.getState(), sid)
        useRateLimitStore.getState().setWindow(workspaceId, {
          status: event.status,
          resetsAt: event.resetsAt,
          rateLimitType: event.rateLimitType
        })
        // The utilisation for every window, when the CLI sends it — the
        // top-level fields above only describe the one that is limiting.
        if (event.windows) useRateLimitStore.getState().setUnified(workspaceId, event.windows)
        return
      }

      if (event.type === 'thinking') {
        if (useRunningStore.getState().thinkingSince[sid] === undefined) {
          useRunningStore.getState().startThinking(sid)
        }
      }

      // Clear thinking state when Claude starts doing something (tool use, result, etc.)
      if (event.type === 'tool_start' || event.type === 'result' || event.type === 'stream_end') {
        useRunningStore.getState().stopThinking(sid)
      }

      if (event.type === 'tool_start') {
        pendingToolsRef.current.set(event.tool_id, event.tool_name)
      }

      if (event.type === 'tool_input') {
        const tool_name = event.tool_name ?? pendingToolsRef.current.get(event.tool_id) ?? 'Unknown'
        pendingToolsRef.current.delete(event.tool_id)
        addMessage(sid, {
          id: event.tool_id,
          role: 'tool_call',
          tool_id: event.tool_id,
          tool_name,
          input: event.input,
          originalContent: event.originalContent
        })

        noteDesignCall(
          sid,
          event.tool_id,
          tool_name,
          event.input,
          cwdForSession(useSessionsStore.getState(), sid)
        )

        // A PR being opened. Noted on the way past because the result is the
        // only event that carries the number.
        if (isPrCreatingCall(tool_name, event.input)) {
          prCallsRef.current.add(event.tool_id)
        }

        // Intercept task tool events
        if (tool_name === 'TaskCreate') {
          const inp = event.input as Record<string, unknown>
          addTask(sid, {
            taskId: event.tool_id, // temporary, replaced when tool_result arrives
            subject: String(inp.subject ?? ''),
            description: String(inp.description ?? ''),
            activeForm: inp.activeForm ? String(inp.activeForm) : undefined,
            status: 'pending',
            createdByToolId: event.tool_id
          })
        }

        if (tool_name === 'TaskUpdate') {
          const inp = event.input as Record<string, unknown>
          const taskId = String(inp.taskId ?? '')
          if (inp.status === 'deleted') {
            removeTask(sid, taskId)
          } else {
            const updates: Record<string, unknown> = {}
            if (inp.status) updates.status = inp.status as TaskStatus
            if (inp.subject) updates.subject = String(inp.subject)
            if (inp.description) updates.description = String(inp.description)
            if (inp.activeForm) updates.activeForm = String(inp.activeForm)
            updateTask(sid, taskId, updates)
          }
        }

        // TodoWrite sends the entire list at once: { todos: [{ content, status, activeForm }] }
        if (tool_name === 'TodoWrite') {
          const inp = event.input as Record<string, unknown>
          const todos = inp.todos as Array<Record<string, unknown>> | undefined
          if (Array.isArray(todos)) {
            const tasks = todos.map((t, i) => ({
              taskId: `todo-${i}`,
              subject: String(t.content ?? t.subject ?? ''),
              description: '',
              activeForm: t.activeForm ? String(t.activeForm) : undefined,
              status: (t.status as TaskStatus) ?? 'pending',
              createdByToolId: event.tool_id
            }))
            setTasks(sid, tasks)
          }
        }

        // An agent handed out to another CLI through Nyra's own tool. The
        // call returns at once with its id; the row runs until Nyra reports
        // the agent done, as `delegate_done`.
        if (tool_name === DELEGATE_TOOL && (event.input as Record<string, unknown>).action === 'spawn') {
          const inp = event.input as Record<string, unknown>
          const prompt = String(inp.prompt ?? '').trim()
          addAgent(sid, {
            toolId: event.tool_id,
            name: (prompt.split('\n')[0] || 'Delegated agent').slice(0, 60),
            ...delegateRow(inp.provider === 'codex' ? 'codex' : 'claude', inp.model, inp.effort),
            status: 'running',
            startedAt: Date.now()
          })
        }

        // Sub-agent spawned via Task tool
        if (tool_name === 'Agent' || tool_name === 'Task') {
          const inp = event.input as Record<string, unknown>
          addAgent(sid, {
            toolId: event.tool_id,
            name: String(inp.description ?? 'Sub-agent'),
            subagentType: String(inp.subagent_type ?? 'general'),
            status: 'running',
            startedAt: Date.now()
          })
        }
      }

      if (event.type === 'tool_result') {
        updateToolResult(sid, event.tool_id, event.content, event.is_error)
        noteDesignResult(sid, event.tool_id, event.content, cwdForSession(useSessionsStore.getState(), sid))

        if (prCallsRef.current.delete(event.tool_id)) {
          const ref = findCreatedPr(event.content ?? '')
          if (ref) {
            useSessionsStore.getState().addPullRequest(sid, { ...ref, createdAt: Date.now() })
            // The state decides the chip's colour, and `gh` is the only thing
            // that knows it. Fire and forget: a chip with no state yet is a
            // neutral chip, not a broken one.
            void syncPrState(sid, ref.url)
          }
        }

        // Extract real task ID from result like "Task #3 created successfully"
        const taskMatch = event.content?.match(/Task #(\d+)/)
        if (taskMatch) {
          setTaskId(sid, event.tool_id, taskMatch[1])
        }

        // Update agent status on completion
        const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        const agent = session?.agents?.find((a) => a.toolId === event.tool_id)
        // A spawn's result is the agent starting, not finishing: it names the
        // id the agent's progress and end come under.
        if (agent && !agent.delegateId && session?.messages.some((m) => m.role === 'tool_call' && m.tool_id === event.tool_id && m.tool_name === DELEGATE_TOOL)) {
          try {
            const started = JSON.parse(event.content ?? '') as { agent_id?: string; model?: string; effort?: string }
            if (started.agent_id && !event.is_error) {
              // The spawn holds until the child's CLI names its model, so the
              // receipt says what it really runs on.
              const call = session.messages.find((m) => m.role === 'tool_call' && m.tool_id === event.tool_id)
              const provider = call?.role === 'tool_call' && call.input.provider === 'codex' ? 'codex' : 'claude'
              updateAgent(sid, event.tool_id, { delegateId: started.agent_id, ...delegateRow(provider, started.model, started.effort) })
              return
            }
          } catch { /* not a start: the agent never ran */ }
          updateAgent(sid, event.tool_id, { status: 'failed', durationMs: Date.now() - agent.startedAt })
          announceAgentEnd(sid, agent, 'failed')
        } else if (agent) {
          const updates: Partial<{
            status: AgentStatus
            durationMs: number
            totalTokens: number
            outputFile: string
          }> = {
            status: 'done',
            durationMs: Date.now() - agent.startedAt
          }
          try {
            const parsed = JSON.parse(event.content)
            if (typeof parsed.totalTokens === 'number') updates.totalTokens = parsed.totalTokens
            if (typeof parsed.totalDurationMs === 'number') updates.durationMs = parsed.totalDurationMs
          } catch { /* result may not be JSON */ }
          // A backgrounded agent answers with a launch receipt naming the file it
          // streams to. Kept on the agent so a tab opened three turns later can
          // still read back what it did, long after the live stream is gone.
          const outputFile = outputFileFromReceipt(event.content)
          if (outputFile) updates.outputFile = outputFile
          updateAgent(sid, event.tool_id, updates)
          // A receipt means it was only launched; the roster reports its end.
          if (!outputFile) announceAgentEnd(sid, agent, 'done')
        }
      }

      if (event.type === 'background_tasks') {
        useBackgroundAgentsStore.getState().setAgents(
          sid,
          event.tasks.map((t) => ({
            taskId: t.task_id,
            description: t.description,
            kind: t.task_type
          }))
        )
        // An agent that finishes after its turn ended is still this session's
        // work, so the Agent Tree should stop calling it done at two seconds.
        //
        // Matched on description because that is all the roster carries. Two
        // agents launched with the same description are indistinguishable here
        // and both stay running until both stop, which is the safe way round:
        // the alternative is calling a live agent dead.
        const outstanding = new Set(event.tasks.map((t) => t.description))
        const sess = useSessionsStore.getState().sessions.find((x) => x.id === sid)
        for (const agent of sess?.agents ?? []) {
          // An agent handed to another CLI is not on Claude's roster; Nyra
          // reports its end itself.
          if (agent.delegateId) continue
          const stillOut = outstanding.has(agent.name)
          if (stillOut && agent.status !== 'running') updateAgent(sid, agent.toolId, { status: 'running' })
          if (!stillOut && agent.status === 'running') {
            updateAgent(sid, agent.toolId, { status: 'done', durationMs: Date.now() - agent.startedAt })
            announceAgentEnd(sid, agent, 'done')
          }
        }
        return
      }

      // An agent this chat handed out, at work: what it says and runs, filed
      // under the row its spawn opened.
      if (event.type === 'delegate_progress' || event.type === 'delegate_done' || event.type === 'delegate_model') {
        const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        const agent = session?.agents?.find((a) => a.delegateId === event.agent_id)
        if (!agent) return
        // Its CLI named its model after the spawn had answered.
        if (event.type === 'delegate_model') {
          updateAgent(sid, agent.toolId, delegateRow(event.provider, event.model, event.effort))
          return
        }
        if (event.type === 'delegate_progress') {
          useSubagentTranscriptsStore.getState().append(sid, agent.toolId, event.entries)
          const tool = [...event.entries].reverse().find((e) => e.kind === 'tool')
          if (tool && tool.kind === 'tool') updateAgent(sid, agent.toolId, { activity: `Running ${tool.name}` })
          return
        }
        const status = event.status === 'completed' ? 'done' : 'failed'
        // The card's report is the agent's answer; the spawn only said it began.
        if (event.result) updateToolResult(sid, agent.toolId, event.result, status === 'failed')
        updateAgent(sid, agent.toolId, {
          status,
          durationMs: event.duration_ms,
          ...(event.total_tokens > 0 ? { totalTokens: event.total_tokens } : {})
        })
        announceAgentEnd(sid, agent, status)
        return
      }

      // What the agent is actually saying, as it says it. Two sources feed this
      // — a foreground subagent's own messages, and Rust tailing the transcript
      // a background one writes — and neither is distinguishable here, which is
      // the point: the panel behaves the same whichever kind you opened.
      if (event.type === 'subagent_stream') {
        useSubagentTranscriptsStore.getState().append(sid, event.tool_id, event.entries)
        return
      }

      // A tail took over from the inline stream for this agent. Whichever got in
      // first, only one of them ends up having written anything.
      if (event.type === 'subagent_reset') {
        useSubagentTranscriptsStore.getState().reset(sid, event.tool_id)
        return
      }

      if (event.type === 'subagent_model') {
        useSubagentTranscriptsStore.getState().noteModel(sid, event.tool_id, event.model)
        // Also evidence about that family: a Task that ran on Haiku is the
        // CLI naming the current Haiku, and numbers the row for everyone.
        noteModelId(event.model)
        updateAgent(sid, event.tool_id, { model: event.model })
        return
      }

      if (event.type === 'background_task_progress') {
        useBackgroundAgentsStore.getState().noteProgress(sid, {
          taskId: event.task_id,
          activity: event.activity,
          kind: event.subagent_type,
          lastTool: event.last_tool_name
        })
        // The same line, against the agent in the tree. A backgrounded Task's
        // tool_result is a handle that returns in two seconds, so this is the
        // only thing that knows it is still going, and for how long.
        if (event.tool_use_id) {
          updateAgent(sid, event.tool_use_id, {
            status: 'running',
            activity: event.activity,
            ...(event.duration_ms > 0 ? { durationMs: event.duration_ms } : {})
          })
        }
        return
      }

      // The CLI acknowledging `/goal`. Its own line in the transcript rather
      // than prose, because it is the CLI speaking, not Claude.
      if (event.type === 'goal_set') {
        addMessage(sid, {
          id: `goal-${Date.now()}`,
          role: 'tool_call',
          tool_id: `goal-${Date.now()}`,
          tool_name: 'GoalSet',
          input: { condition: event.condition },
          result: ''
        })
        return
      }

      // The CLI's only word on a compaction, sent when it is over. One Nyra
      // started has a divider waiting; the CLI's own, when the window fills
      // mid-turn, arrives unannounced and gets one now.
      if (event.type === 'compact_boundary') {
        const tokens = typeof event.pre_tokens === 'number' ? event.pre_tokens : undefined
        const toolId = compacting.get(sid)
        if (toolId) {
          finishCompaction(sid, toolId, 'done', tokens)
        } else {
          addMessage(sid, compactionMessage({ trigger: 'auto', status: 'done', startedAt: Date.now(), tokens }))
        }
        return
      }

      if (event.type === 'assistant_text') {
        // The checklist comes out first: a task block is the whole list restated,
        // so it replaces what is there rather than adding to it.
        const withoutTasks = extractTaskBlocks(event.text)
        if (withoutTasks.tasks) foldOrSetTasks(sid, withoutTasks.tasks)
        // Before the ask block, so a reply that both summarises and asks keeps
        // the summary attached to the prose rather than to the questionnaire.
        const withoutChanges = extractChangeBlocks(withoutTasks.text)
        const { text, questions, deferred } = extractAskBlocks(withoutChanges.text)
        if (text || withoutChanges.changes) {
          streamedTextRef.current.add(sid)
          addMessage(sid, {
            id: `${Date.now()}-${event.text.length}`,
            role: 'assistant',
            text,
            ...(withoutChanges.changes ? { changes: withoutChanges.changes } : {})
          })
        }
        // Right behind the prose that raised them, mid-turn: these do not stop
        // anything, so they neither raise `needsAnswer` nor take the composer.
        if (deferred.length > 0) {
          streamedTextRef.current.add(sid)
          addDeferredQuestions(sid, deferred)
        }
        if (questions.length > 0) {
          streamedTextRef.current.add(sid)
          addMessage(sid, {
            id: `${Date.now()}-ask`,
            role: 'tool_call',
            tool_id: `ask-${Date.now()}`,
            tool_name: 'AskUserQuestion',
            input: { questions }
          })
          useSessionsStore.getState().setNeedsAnswer(sid, true)
        }
        return
      }

      if (event.type === 'plan_ready') {
        // Headless Claude cannot call ExitPlanMode, so the plan arrives as a file
        // it just wrote. Shaped like the tool call it would have been, so one card
        // renders both — whichever way the plan reaches us.
        //
        // An arrival is a draft, not a request. The plan workflow builds a plan up
        // by re-editing one file, so the write that produces a plan is almost never
        // the write that finishes it; it lands in `drafting` and becomes an ask
        // only when the turn ends — see `stream_end`.
        //
        // Nothing here marks an earlier plan denied. The loop that used to do that
        // existed so two cards could not both claim to be waiting, which dedupe by
        // path now prevents — and "Kept planning" is a verdict the user gives, so
        // faking one left a column of rejections nobody ever made.
        const planStore = usePlanApprovalStore.getState()
        const sessions = useSessionsStore.getState()
        // Only a card still in play is refreshed. An answered plan at the same path
        // is a finished one, and a new plan written there deserves its own card
        // rather than quietly reopening a verdict.
        const live = (id: string): boolean =>
          planStore.drafting[id] === sid || planStore.pending[id] === sid
        const existing = (sessions.sessions.find((s) => s.id === sid)?.messages ?? []).find(
          (m): m is ToolCallMessage =>
            m.role === 'tool_call' &&
            (m as ToolCallMessage).tool_name === 'ExitPlanMode' &&
            (m as ToolCallMessage).input.path === event.path &&
            live((m as ToolCallMessage).tool_id)
        )
        if (existing) {
          sessions.updateToolInput(sid, existing.tool_id, { plan: event.plan, path: event.path })
          planStore.draft(existing.tool_id, sid)
          return
        }
        addMessage(sid, {
          id: event.tool_id,
          role: 'tool_call',
          tool_id: event.tool_id,
          tool_name: 'ExitPlanMode',
          input: { plan: event.plan, path: event.path }
        })
        planStore.draft(event.tool_id, sid)
        return
      }

      if (event.type === 'tool_denied') {
        addMessage(sid, {
          id: event.tool_id,
          role: 'tool_call',
          tool_id: event.tool_id,
          tool_name: event.tool_name,
          input: event.input,
          denied: true,
          originalContent: event.originalContent
        })
      }

      if (event.type === 'session_reset') {
        useBackgroundAgentsStore.getState().forget(sid)
        useSessionsStore.getState().setExecuting(sid, null)
        // The conversation is being restarted, so a plan waiting on an answer is
        // waiting on a session that no longer exists.
        usePlanApprovalStore.getState().clearSession(sid)
        // Main process dropped a stale --resume conversation; clear the local id so
        // the retry's fresh session_id can replace it on the upcoming 'result'.
        setProviderSessionId(sid, null)
        return
      }

      if (event.type === 'auth_required') {
        // Stash the last user message so we can re-send it after the user logs in
        const sess = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        const lastUser = sess?.messages.slice().reverse().find((m) => m.role === 'user') as TextMessage | undefined
        if (lastUser?.text) {
          pendingAuthRetryRef.current.set(sid, {
            text: lastUser.text,
            images: lastUser.images,
            files: lastUser.files
          })
        }
        // The account that expired is this chat's workspace's.
        openLogin(workspaceIdForSession(useSessionsStore.getState(), sid))
        return
      }

      if (event.type === 'steer_delivered') {
        const steer = deferredSteers.get(event.steer_id)
        if (!steer) return
        deferredSteers.delete(event.steer_id)
        useSessionsStore.getState().setDeferredState(steer.sid, steer.toolId, 'read')
        // Placed now, not when it was sent: this is the step Claude read it at,
        // and where it reads back between the tool calls around it.
        addMessage(steer.sid, {
          id: newMessageId(),
          role: 'user',
          text: steer.answer,
          answers: steer.answers,
          ...(steer.context ? { context: steer.context } : {})
        })
        return
      }

      if (event.type === 'result') {
        if (!event.continues) turnResultRef.current.add(sid)
        if (event.session_id) setProviderSessionId(sid, event.session_id)
        const role = event.is_error ? 'error' : 'assistant'
        // `result` repeats the reply Claude has already streamed, so it is only
        // worth showing when nothing was streamed — an error, or a turn whose
        // text never arrived block by block.
        const alreadySaid = streamedTextRef.current.delete(sid)
        // A compaction's turn says nothing worth reading — its divider is the
        // whole story. A failure still gets its error line.
        const compactId = compacting.get(sid)
        if (compactId) finishCompaction(sid, compactId, event.is_error ? 'failed' : 'done')
        if (event.result && (!(alreadySaid || compactId) || event.is_error)) {
          // Headless Claude has no AskUserQuestion, so a question it wants
          // answered arrives as a fenced block in the reply. Lift it out before
          // the text is shown, or the user reads the same question twice.
          const { text, questions, deferred } = extractAskBlocks(event.result)
          if (text) addMessage(sid, { id: newMessageId(), role, text })
          if (deferred.length > 0 && !event.is_error) addDeferredQuestions(sid, deferred)
          if (questions.length > 0 && !event.is_error) {
            addMessage(sid, {
              id: `${Date.now()}-ask`,
              role: 'tool_call',
              tool_id: `ask-${Date.now()}`,
              tool_name: 'AskUserQuestion',
              input: { questions }
            })
            useSessionsStore.getState().setNeedsAnswer(sid, true)
          }
        }
        // The CLI is about to open a turn of its own to deliver a steered
        // answer. The run carries on into it: no end, no queue drain, no fold.
        if (event.continues) return
        useRunningStore.getState().endRun(sid)
        // One turn, counted where the CLI actually ends one. The recap needs
        // this because the transcript cannot supply it — see `Session.turns`.
        useSessionsStore.getState().noteTurn(sid)
        // The conversation that just touched the files is the one a restore
        // has to fork, and what the turn left in them is what it compares to.
        if (event.session_id) useSessionsStore.getState().setDiskSession(sid, event.session_id)
        void recordTurnFiles(sid)
        foldTasksAtTurnEnd(sid)
        refreshBranch(sid)
        setPermissionQueue((q) => q.filter((p) => p.nyraSessionId !== sid || p.respondTo))

        // Send the next queued message, if any. One per turn, in order.
        const queued = useSessionsStore.getState().dequeueMessage(sid)
        if (queued && !event.is_error && sendMessageRef.current) {
          setTimeout(() => sendMessageRef.current?.(queued.text, queued.images, queued.files, sid, queued.context), 100)
        }

        // Deferred auto-compaction (was busy when threshold was hit)
        const resultSess = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        if (resultSess?.pendingAutoCompact && !event.is_error && sendMessageRef.current) {
          useSessionsStore.getState().setPendingAutoCompact(sid, false)
          useSessionsStore.getState().setAutoCompacted(sid, true)
          autoCompactRef.current.set(sid, contextFill(resultSess)?.pct ?? 0)
          setTimeout(() => sendMessageRef.current?.('/compact', undefined, undefined, sid), 150)
        }
      }

      if (event.type === 'error' && event.result) {
        const compactId = compacting.get(sid)
        if (compactId) finishCompaction(sid, compactId, 'failed')
        addMessage(sid, { id: newMessageId(), role: 'error', text: event.result })
        useRunningStore.getState().endRun(sid)
        foldTasksAtTurnEnd(sid)
        setPermissionQueue((q) => q.filter((p) => p.nyraSessionId !== sid || p.respondTo))
        // Mark any still-running agents as failed
        const errSession = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        errSession?.agents?.filter((a) => a.status === 'running').forEach((a) => {
          updateAgent(sid, a.toolId, { status: 'failed' })
          announceAgentEnd(sid, a, 'failed')
        })
      }

      if (event.type === 'stream_end') {
        // Whatever it wrote this turn, the CLI that ran it has seen.
        useSessionsStore.getState().markSeenThrough(sid, turnProvider.get(sid))
        turnProvider.delete(sid)
        const outstandingAtEnd =
          useBackgroundAgentsStore.getState().bySession[sid] ?? []
        const finished = turnResultRef.current.delete(sid)
        const compactId = compacting.get(sid)
        if (compactId) finishCompaction(sid, compactId, 'failed')
        // The roster is left alone. Claude ends a turn the moment it has
        // launched background agents, and the roster that names them usually
        // arrives just before this — clearing it here made the chat look done
        // while they ran. The CLI sends `[]` when they finish, and the backend
        // sends one when the process goes away.
        useSessionsStore.getState().setExecuting(sid, null)
        useRunningStore.getState().endRun(sid)
        foldTasksAtTurnEnd(sid)
        reopenUndelivered(sid)
        setPermissionQueue((q) => q.filter((p) => p.nyraSessionId !== sid || p.respondTo))
        // A plan drafted during this turn becomes an ask now the turn is over:
        // ending the turn in plan mode is what handing control back looks like.
        // Unless the turn ended by asking something — a question is its own ask,
        // and a plan raised beside it would be a second one nobody invited.
        const endSession = useSessionsStore.getState().sessions.find((s) => s.id === sid)
        if (!endSession?.needsAnswer) usePlanApprovalStore.getState().promote(sid)
        // A turn that ended with a result interrupted nothing. The process stays
        // up between turns, and a foreground agent's own result has to arrive
        // before its turn can end — so an agent still running now is a
        // background one, and the roster or its notification will settle it.
        // Matching it against the roster here used to be the only guard, and
        // a roster that lagged or named it differently marked a live agent
        // "interrupted", only for it to report "finished" minutes later.
        if (finished) return
        // Stopped, or a permission denied: what was running in the foreground
        // was cut off. A backgrounded agent outlives even that.
        const stillOut = new Set(outstandingAtEnd.map((a) => a.description))
        endSession?.agents?.filter((a) => a.status === 'running').forEach((a) => {
          if (stillOut.has(a.name)) return
          updateAgent(sid, a.toolId, { status: 'failed' })
          announceAgentEnd(sid, a, 'failed')
        })
      }
    })

    const permCleanup = window.api.claude.onPermission((raw: unknown) => {
      const perm = raw as PermissionRequest
      const settings = useSettingsStore.getState()
      // Skip-all overrides everything
      if (settings.skipPermissions) {
        window.api.claude.respondPermission(true, perm.respondTo ?? perm.nyraSessionId)
        return
      }
      // Per-tool auto-approve
      if (settings.autoApproveTools.includes(perm.tool_name)) {
        window.api.claude.respondPermission(true, perm.respondTo ?? perm.nyraSessionId)
        return
      }
      // A plan is something you read, so it goes in the transcript as a card
      // rather than behind a modal that hides the conversation and then takes
      // the plan with it when you answer.
      if (perm.tool_name === 'ExitPlanMode') {
        usePlanApprovalStore.getState().add(perm.tool_id, perm.nyraSessionId)
        return
      }
      setPermissionQueue((q) => [...q, perm])
    })

    cleanupRef.current = cleanup
    permCleanupRef.current = permCleanup
  }, [])

  useEffect(() => {
    subscribeToEvents()
    return () => {
      cleanupRef.current?.()
      permCleanupRef.current?.()
    }
  }, [subscribeToEvents])


  const processAttachedFile = useCallback((_file: File) => {
    // Drag-and-drop on the chat area dispatches a custom event for ChatInput to handle
    window.dispatchEvent(new CustomEvent('nyra:drop-file', { detail: _file }))
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current++
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true)
    }
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current--
    if (dragCounterRef.current === 0) {
      setIsDragging(false)
    }
  }, [])

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current = 0
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files)
    for (const file of files) {
      await processAttachedFile(file)
    }
  }, [processAttachedFile])

  const handlePermissionRespond = useCallback((approved: boolean): Promise<void> => {
    // No fallback to the head of the queue. The dialog only ever renders the
    // active session's prompt, so answering anything else means a keyboard
    // shortcut silently approving a tool call in a project you aren't looking at.
    const current = permissionQueue.find((p) => p.nyraSessionId === activeSessionId)
    const sid = current?.nyraSessionId
    // A delegated agent's prompt is answered to the agent, and its denial is
    // the agent's to handle: the chat showing it is not the one that stops.
    const to = current?.respondTo ?? sid
    setPermissionQueue((q) => {
      const idx = q.findIndex((p) => p.tool_id === current?.tool_id)
      if (idx < 0) return q
      return [...q.slice(0, idx), ...q.slice(idx + 1)]
    })
    // Safety net for denial: main sends stream_end which clears loading, but if
    // that event is delayed/dropped (e.g., the PTY race seen with plan-mode
    // ExitPlanMode rejection), clear loading here so the UI never gets stuck.
    if (!approved && sid && !current?.respondTo) {
      useRunningStore.getState().endRun(sid)
    }
    return window.api.claude.respondPermission(approved, to)
  }, [permissionQueue, activeSessionId])

  const handlePermissionAllowAll = useCallback((): void => {
    const sid = activeSessionId
    const toAllow = permissionQueue.filter((p) => p.nyraSessionId === sid)
    setPermissionQueue((q) => q.filter((p) => p.nyraSessionId !== sid))
    for (const perm of toAllow) {
      window.api.claude.respondPermission(true, perm.respondTo ?? perm.nyraSessionId)
    }
  }, [permissionQueue, activeSessionId])

  const handleAllow = useCallback(() => void handlePermissionRespond(true), [handlePermissionRespond])
  const handleDeny = useCallback(() => void handlePermissionRespond(false), [handlePermissionRespond])

  const handleAlwaysAllow = useCallback((): void => {
    const current = permissionQueue.find((p) => p.nyraSessionId === activeSessionId)
    if (!current) return
    const { autoApproveTools } = useSettingsStore.getState()
    if (!autoApproveTools.includes(current.tool_name)) {
      updateSettings({ autoApproveTools: [...autoApproveTools, current.tool_name] })
    }
    void handlePermissionRespond(true)
  }, [permissionQueue, activeSessionId, updateSettings, handlePermissionRespond])

  /** `shown`: what the bubble says instead of `text`, for an answer to an open
   *  question — Claude needs the whole sentence, the transcript only the answer. */
  const sendMessage = useCallback(async (text: string, images?: ImageAttachment[], files?: FileAttachment[], targetSessionId?: string, context?: MessageContext[], shown?: { text: string; answers: string }): Promise<void> => {
    // Background events (queued message after result, deferred auto-compact) pass
    // targetSessionId so they route to the session that produced the event, not
    // whichever session the user is currently viewing.
    const routedSid = targetSessionId ?? useSessionsStore.getState().activeSessionId
    const hasAttachments = (images?.length ?? 0) > 0 || (files?.length ?? 0) > 0 || (context?.length ?? 0) > 0
    if ((!text.trim() && !hasAttachments) || (routedSid && (isSessionRunning(routedSid) || isRestoring(routedSid)))) return

    // Keep slash invocations intact. The running Claude CLI decides whether a
    // command or skill exists and reports an error for one it does not know.
    let prompt = text.trim()

    pendingToolsRef.current.clear()

    let sid = routedSid
    if (!sid) {
      sid = createSiblingSession()
    }

    useRunningStore.getState().startRun(sid!)
    // Whatever was asked, saying something is an answer to it.
    useSessionsStore.getState().setNeedsAnswer(sid!, false)
    // A restore's note is about where the chat was; it has moved on.
    useRestoresStore.getState().dismiss(sid!)

    const imgs = images ?? []
    const fls = files ?? []

    // A fork whose history predates anchors has nothing to resume, so its first
    // message carries the history as text — and a chat that has moved to another
    // CLI carries what that one missed. Planned before this message is added,
    // written after: a summary is a few seconds' work, and the message should
    // be on screen while it is done.
    const before = useSessionsStore.getState().sessions.find((s) => s.id === sid)
    const handoff = before ? planHandoff(before) : ({ kind: 'none' } as const)
    const typed = prompt
    const compact = /^\/compact(\s|$)/.test(text.trim())
    // What the CLI files this turn's checkpoint under. Not for a compaction,
    // which is no turn anything could rewind to.
    const checkpoint = compact ? undefined : crypto.randomUUID()

    const userMessage: TextMessage = {
      id: newMessageId(),
      role: 'user',
      text: shown ? shown.text : text.trim(),
      ...(shown ? { answers: shown.answers } : {}),
      ...(imgs.length > 0 ? { images: imgs } : {}),
      ...(fls.length > 0 ? { files: fls } : {}),
      ...(context && context.length > 0 ? { context } : {}),
      // Taken before the turn starts, so it names the reply this message follows.
      resumeAt: useSessionsStore.getState().sessions.find((s) => s.id === sid)?.anchor ?? null,
      ...(checkpoint ? { checkpoint } : {})
    }
    // `/compact` is not something to read back as a message: it is drawn as
    // the divider it produces, running until the CLI reports the boundary.
    if (compact) {
      const fillPct = autoCompactRef.current.get(sid!)
      autoCompactRef.current.delete(sid!)
      const divider = compactionMessage({
        trigger: fillPct === undefined ? 'manual' : 'auto',
        status: 'running',
        startedAt: Date.now(),
        tokens: before?.contextTokens,
        ...(fillPct === undefined ? {} : { fillPct, afterTurn: true })
      })
      compacting.set(sid!, divider.tool_id)
      useSessionsStore.getState().addMessage(sid, divider)
    } else {
      useSessionsStore.getState().addMessage(sid, userMessage)
    }
    turnProvider.set(sid!, before?.provider ?? 'claude')
    useSessionsStore.getState().markSeenThrough(sid!, turnProvider.get(sid!))
    // Carrying on from a version makes it the one whose edits are on disk. The
    // one that was there is copied first, so it can come back.
    const here = useSessionsStore.getState().sessions.find((s) => s.id === sid)
    const leaving = versionKeys(here?.messages ?? []).some((k) => {
      const vs = here?.versions?.[k]
      return !!vs && vs.ran !== vs.current
    })
    useSessionsStore.getState().markVersionsRan(sid!, leaving ? await copyFiles(sid!) : null)

    // A Worktree choice made in the composer becomes real here, not on click, so
    // chats that were never used leave nothing on disk.
    if (useSessionsStore.getState().sessions.find((s) => s.id === sid)?.pendingWorktree) {
      const created = await materializeWorktree(sid!)
      if (!created.ok) {
        useSessionsStore.getState().addMessage(sid!, {
          id: newMessageId(),
          role: 'error',
          text: `Could not create the worktree: ${created.error}`
        })
        useRunningStore.getState().endRun(sid!)
        return
      }
      // The project's Setup — `npm install`, copying `.env` — before Claude
      // starts in a worktree that has neither.
      const branch = useSessionsStore.getState().sessions.find((s) => s.id === sid)?.worktree?.branch
      if ((await runWorktreeSetup(sid!, { blocking: true, branch })) === 'abort') {
        useRunningStore.getState().endRun(sid!)
        return
      }
    }

    const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)!

    try {
      const recap = await resolveHandoff(handoff, { sid: sid!, cwd: session.cwd, settings: spawnSettingsForSession(sid!) })
      // A Codex chat's `/name`: the skill or Claude command it names, written
      // out, since Codex has no slash commands to hand it to. The message on
      // screen stays what was typed.
      const said =
        session.provider === 'codex' && typed.trimStart().startsWith('/')
          ? await window.api.codex.expand(configDirForSession(useSessionsStore.getState(), sid), session.cwd, typed)
          : typed
      // Build the full prompt with attachment data for the CLI.
      prompt = withContext(withAttachments(recap + said, imgs, fls), context)
      // A fork's first message forks its source's conversation at the cut — on
      // a CLI that can, which is the one whose transcript the cut is in.
      const fork = providerSessionId(session) ? null : anchorFor(session, session.resumeFrom)
      await window.api.claude.query(
        prompt,
        session.cwd,
        fork?.sessionId ?? providerSessionId(session),
        sid,
        spawnSettingsForSession(sid),
        fork?.uuid,
        checkpoint
      )
    } catch (err) {
      useSessionsStore
        .getState()
        .addMessage(sid, { id: newMessageId(), role: 'error', text: String(err) })
      useRunningStore.getState().endRun(sid!)
    }
  }, [])

  sendMessageRef.current = sendMessage

  /**
   * Hand a queued message to the turn that is already running instead of waiting
   * for it to finish. The CLI reads stdin between steps, so the model picks it up
   * at its next one and changes course inside the same turn — one result, no
   * second run.
   *
   * Answers whether it landed. A turn that ended between the render and the click
   * has nothing to steer, and the caller leaves the message queued for the drain
   * rather than dropping it.
   */
  const steerMessage = useCallback(async (msg: QueuedMessage): Promise<boolean> => {
    const sid = useSessionsStore.getState().activeSessionId
    if (!sid) return false

    const text = msg.text.trim()
    const prompt = withContext(withAttachments(text, msg.images, msg.files), msg.context)
    if (!prompt) return false

    let steered: number | null = null
    try {
      steered = await window.api.claude.steer(prompt, sid)
    } catch {
      return false
    }
    if (steered === null) return false

    // Appended where it happened, between the tool calls it interrupted, because
    // that is where it will read back — the turn kept going around it.
    useSessionsStore.getState().addMessage(sid, {
      id: newMessageId(),
      role: 'user',
      text,
      ...(msg.images && msg.images.length > 0 ? { images: msg.images } : {}),
      ...(msg.files && msg.files.length > 0
        ? { files: msg.files }
        : {}),
      ...(msg.context && msg.context.length > 0 ? { context: msg.context } : {})
    })
    // Whatever was asked, saying something is an answer to it.
    useSessionsStore.getState().setNeedsAnswer(sid, false)
    return true
  }, [])

  /**
   * No, and here is why. The denial goes first and is waited on: for Claude it
   * ends the process, and the note is the message that resumes the
   * conversation. Codex carries on with the turn after a decline, so there the
   * note is steered into it, and only sent as a message if the turn has gone.
   */
  const handlePermissionDenyWithNote = useCallback(
    async (note: string, images?: ImageAttachment[], files?: FileAttachment[]): Promise<void> => {
      const current = permissionQueue.find((p) => p.nyraSessionId === activeSessionId)
      const sid = current?.nyraSessionId
      if (!current || !sid) return
      const text = `${denialPreamble(current)}\n\n${note}`
      const provider = useSessionsStore.getState().sessions.find((x) => x.id === sid)?.provider
      await handlePermissionRespond(false)
      if (provider === 'codex' && (await steerMessage({ text, images, files }))) return
      void sendMessageRef.current?.(text, images, files, sid)
    },
    [permissionQueue, activeSessionId, handlePermissionRespond, steerMessage]
  )

  /**
   * Rewind to the reply a message followed and run it from there.
   *
   * Rewind rather than recap. The live process still holds everything after
   * the message, and pasting the history on top of that sent the whole
   * conversation twice while forgetting none of what was edited away. With an
   * anchor the CLI forks at the reply the message followed. Without one — a
   * message from before anchors were recorded — a fresh process gets the
   * recap, and then it is the only copy it has.
   *
   * `branchAt` has already put the old version away; `add` is the new user
   * message an edit shows, or null for a regeneration, which keeps the one
   * already on screen. `checkpoint` is what the CLI files this run under, and
   * the message showing it already carries it.
   */
  const rewindAndRun = useCallback(async (
    sid: string,
    anchor: Anchor | null,
    recap: string,
    text: string,
    images: ImageAttachment[],
    files: FileAttachment[],
    context: MessageContext[] | undefined,
    add: TextMessage | null,
    checkpoint: string
  ): Promise<void> => {
    useSessionsStore.getState().setAnchor(sid, anchor)
    await window.api.claude.dispose(sid).catch(() => {})

    // Through the same fold `sendMessage` uses, so a resent message carries
    // its attachments and context exactly as the first one did.
    const prompt = withContext(withAttachments(recap + text, images, files), context)

    useRunningStore.getState().startRun(sid)
    pendingToolsRef.current.clear()
    if (add) useSessionsStore.getState().addMessage(sid, add)

    const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)!
    try {
      // The worktree name has to match what `sendMessage` passes, or the next
      // ordinary message after an edit respawns the child all over again.
      await window.api.claude.query(
        prompt,
        session.cwd,
        anchor?.sessionId ?? null,
        sid,
        spawnSettingsForSession(sid),
        anchor?.uuid,
        checkpoint
      )
    } catch (err) {
      useSessionsStore.getState().addMessage(sid, { id: newMessageId(), role: 'error', text: String(err) })
      useRunningStore.getState().endRun(sid)
    }
  }, [])

  const editAndResend = useCallback(async (
    messageId: string,
    newText: string,
    images: ImageAttachment[],
    files: FileAttachment[],
    restore: boolean
  ): Promise<void> => {
    const sid = useSessionsStore.getState().activeSessionId
    if (!sid || isRestoring(sid)) return

    const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)
    if (!session) return

    const msgIndex = session.messages.findIndex((m) => m.id === messageId)
    const original = session.messages[msgIndex] as TextMessage | undefined
    const anchor = anchorFor(session, original?.resumeAt)
    // What the message carried beyond its text goes again with the edit: an
    // edited comment still points at the same element.
    const context = original?.context
    const recap = anchor ? '' : historyText(session.messages.slice(0, msgIndex))

    // The files first: put back to before this message when asked, copied as
    // they are when not — for the version about to be put away either way.
    const id = newMessageId()
    const before = await filesBeforeRun(sid, messageId, 'prompt', restore, id)
    if (!before) return

    // The original and everything after it become version 1, not nothing.
    const key = useSessionsStore.getState().branchAt(sid, messageId, 'prompt', { files: before.files })
    useSessionsStore.getState().markVersionsRan(sid, before.files)

    // The edit box starts from the original's attachments and can add to them,
    // so these are the whole set.
    const checkpoint = crypto.randomUUID()
    const userMessage: TextMessage = {
      id,
      role: 'user',
      text: newText,
      ...(images.length > 0 ? { images } : {}),
      ...(files.length > 0 ? { files } : {}),
      ...(context && context.length > 0 ? { context } : {}),
      resumeAt: anchor,
      ...(key ? { promptVersions: key } : {}),
      checkpoint
    }
    await rewindAndRun(sid, anchor, recap, newText, images, files, context, userMessage, checkpoint)
  }, [rewindAndRun])

  /** Run a turn's prompt again, keeping the turn it replaces as a version, and
   *  with `restore` the files as they were before it. */
  const regenerate = useCallback(async (promptId: string, restore: boolean): Promise<void> => {
    const sid = useSessionsStore.getState().activeSessionId
    if (!sid || isRestoring(sid)) return
    const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)
    if (!session) return

    const index = session.messages.findIndex((m) => m.id === promptId)
    const prompt = session.messages[index] as TextMessage | undefined
    if (!prompt || prompt.role !== 'user') return
    const anchor = anchorFor(session, prompt.resumeAt)
    const recap = anchor ? '' : historyText(session.messages.slice(0, index))

    const before = await filesBeforeRun(sid, promptId, 'reply', restore, promptId)
    if (!before) return
    // The prompt stays on screen and goes again under a checkpoint of its own.
    const checkpoint = crypto.randomUUID()
    useSessionsStore.getState().branchAt(sid, promptId, 'reply', { files: before.files, checkpoint })
    useSessionsStore.getState().markVersionsRan(sid, before.files)
    await rewindAndRun(sid, anchor, recap, prompt.text, prompt.images ?? [], prompt.files ?? [], prompt.context, null, checkpoint)
  }, [rewindAndRun])

  /** Put another version on screen. The process holds the old one, so it goes.
   *  The files stay as they are: restoring them is its own click. */
  const handleShowVersion = useCallback((key: string, index: number) => {
    const sid = useSessionsStore.getState().activeSessionId
    if (!sid || isSessionRunning(sid) || isRestoring(sid)) return
    useSessionsStore.getState().showVersion(sid, key, index)
    void window.api.claude.dispose(sid).catch(() => {})
  }, [])

  /** Put the files of the version on screen back; `at` is where its note sits. */
  const handleRestoreVersion = useCallback((key: string, at: string) => {
    const sid = useSessionsStore.getState().activeSessionId
    if (!sid || isSessionRunning(sid) || isRestoring(sid)) return
    void restoreVersion(sid, key, at)
  }, [])

  /**
   * Keep the checklist while there is work in it, then let it go.
   *
   * Pinned above the composer it was useful; pinned there forever, ticked, it is
   * just a box you cannot close. When the last item completes it drops into the
   * transcript as a record of what was done and the strip clears.
   *
   * On the *transition* into finished, not on every finished list — Claude
   * restates the whole block on each status change, so an all-done list arrives
   * more than once and each one would leave another copy behind.
   */
  const foldOrSetTasks = useCallback((sid: string, next: Task[]): void => {
    const store = useSessionsStore.getState()
    const before = store.sessions.find((s) => s.id === sid)?.tasks ?? []
    const finished = next.length > 0 && next.every((t) => t.status === 'completed')
    const wasFinished = before.length > 0 && before.every((t) => t.status === 'completed')

    if (finished && !wasFinished) {
      foldChecklistIntoTranscript(sid, next)
      return
    }
    store.setTasks(sid, next)
  }, [])


  /** Answer a question card: record it on the message, then say it, with
   *  whatever annotations were made to go with it. */
  const handleQuestionAnswer = useCallback(
    (toolId: string, answer: string, images?: ImageAttachment[], files?: FileAttachment[]): void => {
      const sid = useSessionsStore.getState().activeSessionId
      if (!sid) return
      useSessionsStore.getState().updateToolResult(sid, toolId, answer)
      void sendMessageRef.current?.(answer, images, files, sid, takePendingContext(sid))
    },
    []
  )

  /**
   * Answer a question Claude carried on past.
   *
   * While the turn runs, the answer is steered in and the question shows as
   * sending until the CLI hands it to the model (`steer_delivered`). Once the
   * turn is over there is nothing to steer, so it goes as the next message.
   */
  const handleDeferredAnswer = useCallback(async (toolId: string, answer: string): Promise<void> => {
    const sid = useSessionsStore.getState().activeSessionId
    if (!sid) return
    const message = useSessionsStore
      .getState()
      .sessions.find((s) => s.id === sid)
      ?.messages.find((m) => m.role === 'tool_call' && (m as ToolCallMessage).tool_id === toolId) as
      | ToolCallMessage
      | undefined
    const question = message && questionsOf(message.input)[0]
    if (!question) return
    const prompt = deferredAnswerPrompt(question, answer)
    const answers = question.header ?? question.question

    if (isSessionRunning(sid)) {
      // Looked at, not taken: a steer that does not land leaves them in the tray.
      const context = pendingContext(sid)
      let steered: number | null = null
      try {
        steered = await window.api.claude.steer(withContext(prompt, context), sid)
      } catch {
        steered = null
      }
      if (steered !== null) {
        if (context) takePendingContext(sid)
        deferredSteers.set(steered, { sid, toolId, answer, answers, ...(context ? { context } : {}) })
        useSessionsStore.getState().setDeferredState(sid, toolId, 'sending', answer)
        return
      }
      // The turn ended between the click and the write: send it as a message.
      if (isSessionRunning(sid)) return
    }
    useSessionsStore.getState().setDeferredState(sid, toolId, 'read', answer)
    void sendMessageRef.current?.(prompt, undefined, undefined, sid, takePendingContext(sid), { text: answer, answers })
  }, [])

  /** Let Claude's assumption stand. Nothing is sent: it is already going with it. */
  const handleDeferredKeep = useCallback((toolId: string): void => {
    const sid = useSessionsStore.getState().activeSessionId
    if (sid) useSessionsStore.getState().setDeferredState(sid, toolId, 'kept')
  }, [])

  /**
   * Answer a plan that came in as a file.
   *
   * Approving means leaving plan mode, because plan mode is what stops Claude
   * writing — and leaving it respawns the child, which is only survivable
   * because the spawn now carries `--resume`.
   */
  const handlePlanAnswer = useCallback(
    (
      toolId: string,
      verdict: PlanAnswer,
      planPath?: string,
      note?: string,
      images?: ImageAttachment[],
      files?: FileAttachment[]
    ): void => {
      const sid = useSessionsStore.getState().activeSessionId
      usePlanApprovalStore.getState().resolve(toolId)
      if (!sid) return
      if (verdict === 'reject') {
        useSessionsStore.getState().markToolDenied(sid, toolId)
        // Plan mode stays on, so nothing respawns and Claude keeps the thread.
        if (note) void sendMessageRef.current?.(note, images, files, sid)
        return
      }
      // Leaving plan mode is what lets Claude write at all, so both yeses do it.
      // It changes the spawn fingerprint and respawns the child; `--resume`
      // is what keeps the conversation across that.
      useSessionsStore.getState().setSessionSettings(sid, { planMode: false })
      if (verdict === 'approve-auto') {
        useSessionsStore.getState().setAutoAcceptEdits(sid, true)
      }
      const store = useSessionsStore.getState()
      const planMessage = store.sessions
        .find((x) => x.id === sid)
        ?.messages.find((m) => m.role === 'tool_call' && (m as ToolCallMessage).tool_id === toolId)
      const title = planMessage
        ? splitPlan(extractPlan((planMessage as ToolCallMessage).input)).title
        : 'Carrying out the plan'
      store.setExecuting(sid, { title, startedAt: Date.now() })
      const where = planPath ? ` at ${planPath}` : ''
      void sendMessageRef.current?.(
        `Approved — implement the plan${where}.`,
        undefined,
        undefined,
        sid
      )
    },
    []
  )

  /** Abort the running turn. Also drops any permission prompts still queued for it. */
  const handleStopTurn = useCallback(() => {
    // Stopped while its worktree's Setup ran: there is no turn yet to abort.
    if (activeSessionId && cancelSetup(activeSessionId)) return
    window.api.claude.abort(activeSessionId ?? undefined)
    if (activeSessionId) {
      useBackgroundAgentsStore.getState().forget(activeSessionId)
      useSessionsStore.getState().setExecuting(activeSessionId, null)
    }
    setPermissionQueue((q) => q.filter((p) => p.nyraSessionId !== activeSessionId))
  }, [activeSessionId])

  /**
   * The recap's one paid button: the CLI's own `/recap`, which reads the
   * conversation it is already holding and writes the prose summary. Nyra does
   * not attempt its own — the transcript is right there, and a second summariser
   * would only disagree with the first.
   */
  const handleRecapSummarise = useCallback(() => {
    if (!activeSessionId) return
    useSessionsStore.getState().dismissAway(activeSessionId)
    void sendMessage('/recap', undefined, undefined, activeSessionId)
  }, [activeSessionId, sendMessage])

  /** Scroll back to the first message you missed. */
  const recapIndexOf = useCallback(
    (messageId: string) => {
      // Folded away, it is under its turn's "Worked for" row.
      const fold = folds.get(messageId)
      return virtualItems.findIndex(
        (item) =>
          (item.kind === 'message' && item.msg.id === messageId) ||
          (item.kind === 'tool_group' && item.firstId === messageId) ||
          (item.kind === 'memory' && item.firstId === messageId) ||
          (item.kind === 'agents' && item.firstId === messageId) ||
          (item.kind === 'background' && item.message.id === messageId) ||
          (item.kind === 'worked' && !item.open && item.fold === fold)
      )
    },
    [virtualItems, folds]
  )
  const handleRecapJump = useCallback(
    (messageId: string) => {
      const index = recapIndexOf(messageId)
      if (index < 0) return
      stuckToBottomRef.current = false
      virtualizer.scrollToIndex(index, { align: 'start', behavior: 'smooth' })
    },
    [recapIndexOf, virtualizer]
  )
  // A tray or receipt row asked for an annotated range: bring its message into
  // view, wait for the row to mount, then centre the range itself — a long
  // reply's top is not where the sentence is. Then light it, or reopen its
  // popover when the row asked to edit.
  const annotationJump = useAnnotationsStore((s) => s.jump)
  useEffect(() => {
    if (!annotationJump) return
    const index = recapIndexOf(annotationJump.messageId)
    if (index < 0) return
    // An annotated line in a folded turn: open the turn so there is a range to land on.
    const fold = folds.get(annotationJump.messageId)
    if (fold) openTurn(fold.id, true)
    stuckToBottomRef.current = false
    virtualizer.scrollToIndex(index, { align: 'start' })
    let frames = 0
    let raf = 0
    const land = (): void => {
      const scroller = messagesRef.current
      const root = scroller?.querySelector<HTMLElement>(`[${ANNOTATABLE}="${CSS.escape(annotationJump.messageId)}"]`)
      const range = root ? rangeAt(root, annotationJump.start, annotationJump.end) : null
      if (!scroller || !range) {
        if (++frames < 30) raf = requestAnimationFrame(land)
        return
      }
      const box = scroller.getBoundingClientRect()
      const at = range.getBoundingClientRect()
      scroller.scrollBy({ top: at.top + at.height / 2 - (box.top + box.height / 2), behavior: 'smooth' })
      if (annotationJump.editId) useAnnotationsStore.getState().edit(annotationJump.editId)
      else flashRange(range)
    }
    raf = requestAnimationFrame(land)
    return () => cancelAnimationFrame(raf)
    // Only a new request moves the view; the index lookup follows the transcript.
  }, [annotationJump])

  // Read every render rather than memoised: the visible range moves on scroll,
  // and the virtualizer re-renders this component when it does.
  const recapRange = virtualizer.range

  const timeline = useMemo(() => buildTimeline(messages), [messages])
  const promptRows = useMemo(() => {
    const rows = new Map<string, number>()
    virtualItems.forEach((item, i) => {
      if (item.kind === 'message' && item.msg.role === 'user') rows.set(item.msg.id, i)
    })
    return rows
  }, [virtualItems])
  // The last prompt at or above the top of the view: the turn you are reading.
  let currentPrompt: string | null = null
  if (recapRange) {
    for (const p of timeline) {
      const row = promptRows.get(p.id)
      if (row === undefined) continue
      if (row > recapRange.startIndex) break
      currentPrompt = p.id
    }
  }
  const recapOnScreen = (messageId: string): boolean => {
    const index = recapIndexOf(messageId)
    return (
      index >= 0 &&
      recapRange !== null &&
      index >= recapRange.startIndex &&
      index <= recapRange.endIndex
    )
  }

  /**
   * Fold the worktree's branch back into the main one.
   *
   * Passes the session's own cwd and lets the backend resolve the main working
   * tree from it — deriving that path here is what once made this merge the
   * branch into itself and report success.
   */
  const handleWorktreeMerge = useCallback(async (): Promise<void> => {
    const session = useSessionsStore.getState().sessions.find((x) => x.id === activeSessionId)
    const wt = session?.worktree
    if (!session || !wt) return
    const result = await window.api.git.worktreeMerge(session.cwd, wt.branch)
    const store = useSessionsStore.getState()
    store.addMessage(session.id, {
      id: newMessageId(),
      role: result.success ? 'assistant' : 'error',
      text: result.success
        ? `Merged **${wt.branch}** into **${result.into ?? 'the main branch'}**.`
        : `Merge failed: ${result.error}`
    })
  }, [activeSessionId])

  /** Remove the worktree and, with it, the chat that is the only handle on it. */
  const handleWorktreeRemove = useCallback(async (): Promise<void> => {
    const session = useSessionsStore.getState().sessions.find((x) => x.id === activeSessionId)
    const wt = session?.worktree
    if (!session || !wt) return
    const result = await window.api.git.worktreeRemove(session.cwd, wt.path)
    const store = useSessionsStore.getState()
    if (!result.success) {
      // Keep the session: it is the only handle left on a worktree that is
      // still on disk.
      store.addMessage(session.id, {
        id: newMessageId(),
        role: 'error',
        text: `Could not remove the worktree: ${result.error}`
      })
      return
    }
    store.deleteSession(session.id)
  }, [activeSessionId])

  const copyConversation = useCallback(() => {
    const parts: string[] = []
    for (const msg of messages) {
      if (msg.role === 'user') parts.push(`**User:** ${(msg as TextMessage).text}`)
      else if (msg.role === 'assistant') parts.push(`**Assistant:** ${(msg as TextMessage).text}`)
      else if (msg.role === 'tool_call') {
        const tc = msg as ToolCallMessage
        const inp = tc.input as Record<string, unknown>
        const summary = inp.command ?? inp.file_path ?? inp.pattern ?? ''
        parts.push(`> **Tool:** \`${tc.tool_name}\`${summary ? ` — ${summary}` : ''}`)
      }
    }
    navigator.clipboard.writeText(parts.join('\n\n'))
  }, [messages])

  // Reachable from the palette and from a binding, not only from the header
  // button, which is the point of it being a registered command.
  useEffect(() => {
    const handler = (): void => copyConversation()
    window.addEventListener('nyra:copy-conversation', handler)
    return () => window.removeEventListener('nyra:copy-conversation', handler)
  }, [copyConversation])

  const handleStartEdit = useCallback((id: string, text: string) => {
    setEditingMessageId(id)
    setEditText(text)
  }, [])

  const handleFork = useCallback((at: ForkPoint, mode: ForkMode) => {
    const sid = useSessionsStore.getState().activeSessionId
    if (sid) forkChat(sid, at, mode)
  }, [])

  // Only show permission dialogs for the currently viewed session
  const currentPermission = permissionQueue.find((p) => p.nyraSessionId === activeSessionId) ?? null
  const permissionAnswers = useMemo<PermissionAnswers>(
    () => ({
      allow: handleAllow,
      deny: handleDeny,
      denyWithNote: (note, images, files) => void handlePermissionDenyWithNote(note, images, files),
      allowAll: handlePermissionAllowAll,
      alwaysAllow: handleAlwaysAllow
    }),
    [handleAllow, handleDeny, handlePermissionDenyWithNote, handlePermissionAllowAll, handleAlwaysAllow]
  )
  const isEmptyChat = messages.length === 0 && !isLoading
  const backdrop = useChatBackdrop(isEmptyChat)

  return (
    // The side sheet takes its width from the chat rather than floating over
    // it, so the column recentres in what is left instead of hiding under it.
    <div className="flex h-full min-w-0">
    <div
      // `isolate` keeps the backdrop's negative z-index inside this column.
      className="flex h-full min-w-0 flex-1 flex-col relative isolate"
      style={
        backdrop
          ? ({ ...columnGeometry, '--composer-opacity': `${backdrop.look.composerOpacity}%` } as React.CSSProperties)
          : columnGeometry
      }
      data-backdrop={backdrop ? (backdrop.look.composerOpacity < 100 ? 'glass' : '') : undefined}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {backdrop && (
        <ChatBackdrop
          image={backdrop.image}
          effect={backdrop.effect}
          look={backdrop.look}
          focusX={backdrop.focusX}
          focusY={backdrop.focusY}
        />
      )}

      {/* Drop zone overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-info/50 bg-info/10 px-12 py-10">
            <FileText className="size-10 text-info" />
            <p className="text-sm font-medium text-info">Drop files here</p>
            <p className="text-[11px] text-info">Any file — images and documents are read here, the rest by path</p>
          </div>
        </div>
      )}

      {/* In-session search bar */}
      {searchOpen && (
        <InSessionSearchBar
          query={searchQuery}
          onQueryChange={setSearchQuery}
          matchCount={searchMatchCount}
          activeIndex={activeMatchIndex}
          onNext={handleSearchNext}
          onPrev={handleSearchPrev}
          onClose={handleSearchClose}
        />
      )}

      {/* Messages — virtualized */}
      <div className="relative flex min-h-0 flex-1 flex-col">
      {/* The summary and the browser miniature share one right-aligned column,
          so the miniature sits below the summary when it is open and takes its
          place when it is not — no offset to compute, and nothing to keep in
          sync when the summary changes height. Both float over the messages, so
          glancing at either never reflows the conversation. */}
      <div
        className="pointer-events-none absolute top-3 z-30 flex max-h-[calc(100%-40px)] flex-col gap-2"
        style={{ ...OUTSIDE_SCROLLER, left: SUMMARY_OFFSET, width: SUMMARY_WIDTH }}
      >
        <SummaryPanel />
        <Miniature />
      </div>

      <PromptTimeline prompts={timeline} currentId={currentPrompt} onJump={handleRecapJump} />

      {/* The column is centred and width-limited, and stays put when the summary
          opens — the summary floats in the gutter rather than pushing the text.
          Only the side panel changes the column's position, by narrowing the
          area it centres in. The measure is deliberately short so there is a
          gutter for the summary to float in. */}
      <div
        ref={messagesRef}
        // Bottom-anchored: `column-reverse` makes the bottom the scroll origin, so
        // content that grows above the viewport extends the page upward instead
        // of pushing what you are reading down. It needs exactly one child, and
        // `mb-auto` on it keeps a short conversation at the top.
        className="scroll-auto-hide relative flex flex-1 flex-col-reverse overflow-y-scroll"
        // The conversation's own type, set once here rather than as a class of
        // hardcoded px. The composer reads the same three variables, so the two
        // cannot drift apart.
        style={{
          fontSize: 'var(--content-font-size, 15px)',
          fontFamily: 'var(--font-content)',
          fontWeight: 'var(--content-font-weight, 400)'
        }}
      >
       {/* The column centres in this container — the room the conversation
           actually has, between whichever rails are open — and gives ground to
           the right only where the floating summary would otherwise leave the
           window. chatColumn.ts has the arithmetic and the reasoning. */}
       <div
         className="relative mb-auto shrink-0 pb-8 pt-4"
         style={{
           ...columnGeometry,
           width: 'var(--col-w)',
           marginLeft: COLUMN_OFFSET
         } as React.CSSProperties}
       >
        {activeSession?.worktreeSnapshotted && !activeSession.worktree && (
          <RestoreWorktreeBanner sessionId={activeSession.id} />
        )}

        <WslNotices cwd={cwd} />

        {/* Merge and Remove used to live in the header bar, which is gone. They
            belong here anyway: the banner is the only thing on screen that says
            this chat has a worktree, so it should also be what offers to finish
            with it. Hidden mid-turn — neither is safe while Claude is writing. */}
        {activeSession?.worktree && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-info/15 bg-info/6 px-3 py-2">
            <Info className="size-3.5 shrink-0 text-info" />
            <p className="min-w-0 flex-1 text-[11px] text-info">
              Worktree session — changes are isolated in{' '}
              <span className="font-mono font-medium">{activeSession.worktree.branch}</span>
            </p>
            {!isLoading && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleWorktreeMerge}
                      className="flex shrink-0 items-center gap-1 rounded-md border border-success/20 px-2 py-0.5 text-[11px] text-success transition-colors hover:bg-success/10"
                    >
                      <GitMerge className="size-3" />
                      Merge
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Merge worktree branch into main</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleWorktreeRemove}
                      aria-label="Remove worktree and delete session"
                      className="shrink-0 rounded-md border border-danger/20 px-1.5 py-0.5 text-danger transition-colors hover:bg-danger/10 hover:text-danger/80"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Remove worktree and delete session</TooltipContent>
                </Tooltip>
              </>
            )}
          </div>
        )}
        {isEmptyChat && (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            {/* At 7% the wordmark is a watermark on a flat page and lost on a
                photo, and the hint needs a surface of its own to stay legible. */}
            {!backdrop && <p className="text-[32px] font-semibold tracking-tight text-foreground/[0.07]">Nyra</p>}
            <p
              className={`text-xs text-muted-foreground ${
                backdrop ? 'rounded-full bg-background/75 px-3 py-1 backdrop-blur-sm' : ''
              }`}
            >
              Start typing or pick a skill from the sidebar
            </p>
          </div>
        )}

        {virtualItems.length > 0 && (
          <div ref={listRef} style={{ height: virtualizer.getTotalSize(), width: '100%', position: 'relative' }}>
            {virtualizer.getVirtualItems().map((vItem) => {
              const item = virtualItems[vItem.index]

              if (item.kind === 'separator') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <div className={`flex items-center gap-3 py-2`}>
                      <div className="flex-1 h-px bg-accent/50" />
                      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{item.label}</span>
                      <div className="flex-1 h-px bg-accent/50" />
                    </div>
                  </div>
                )
              }

              if (item.kind === 'loading') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    {/* Not the transcript's usual py-2. Top-weighted on
                        purpose: the space belongs above the indicator, between
                        what is finished and what is still going, rather than
                        under it where the composer already provides some. */}
                    {activeSessionId && <StreamingDraft sessionId={activeSessionId} />}
                    {settingUp && activeSessionId ? (
                      <div className="pt-5 pb-2">
                        <SetupCard sessionId={activeSessionId} />
                      </div>
                    ) : (
                      <div className="flex justify-start pt-5 pb-2">
                        <ThinkingIndicator
                          startTime={activeSessionId ? thinkingSince[activeSessionId] : undefined}
                        />
                      </div>
                    )}
                  </div>
                )
              }

              if (item.kind === 'waiting') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    {/* The indicator's slot and spacing: this is the same
                        question — is anything still going? — answered for the
                        time between turns. */}
                    <div className="flex justify-start pt-5 pb-2">
                      <WaitingIndicator tasks={item.tasks} wakeAt={item.wakeAt} />
                    </div>
                  </div>
                )
              }

              if (item.kind === 'memory') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <MemoryChip writes={item.writes} calls={item.calls} />
                  </div>
                )
              }

              if (item.kind === 'agents') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <SubagentChip messages={item.messages} ended={item.ended} />
                  </div>
                )
              }

              if (item.kind === 'background') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <BackgroundChip message={item.message} />
                  </div>
                )
              }

              if (item.kind === 'worked') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <WorkedFor
                      durationMs={item.fold.durationMs}
                      open={item.open}
                      onToggle={() => openTurn(item.fold.id, !item.open)}
                    />
                  </div>
                )
              }

              if (item.kind === 'worked_end') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start)}
                  >
                    <WorkedForEnd onClose={() => openTurn(item.fold.id, false)} />
                  </div>
                )
              }

              if (item.kind === 'tool_group') {
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <ToolCallGroup
                      messages={item.messages}
                      isLoading={isLoading}
                      onPlanAnswer={handlePlanAnswer}
                      onQuestionAnswer={handleQuestionAnswer}
                    />
                  </div>
                )
              }

              const msg = item.msg
              // A user message is the thing you scroll back to find, and at the
              // turn's own py-2 two of them in a row sat sixteen pixels apart in
              // a wall of assistant prose. Double the rhythm on both sides: it
              // is also what puts air under a question card, which otherwise
              // ended a hairline above the answer you gave it.
              const gap = msg.role === 'user' ? 'py-4' : 'py-2'

              if (editingMessageId === msg.id && msg.role === 'user') {
                const textMsg = msg as TextMessage
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    ref={virtualizer.measureElement}
                    style={rowStyle(vItem.start, railed[vItem.index])}
                  >
                    <div data-message-id={msg.id} className={`flex justify-end ${gap}`}>
                      <div className="max-w-[75%] w-full">
                        <EditMessageBox
                          value={editText}
                          images={textMsg.images}
                          files={textMsg.files}
                          onChange={setEditText}
                          onCancel={() => { setEditingMessageId(null); setEditText('') }}
                          restoreCount={editRestoreCount}
                          onSave={(images, files, restore) => { const mid = editingMessageId!; const text = editText; setEditingMessageId(null); setEditText(''); editAndResend(mid, text, images, files, restore) }}
                        />
                      </div>
                    </div>
                  </div>
                )
              }

              return (
                <div
                  key={vItem.key}
                  data-index={vItem.index}
                  ref={virtualizer.measureElement}
                  style={rowStyle(vItem.start, railed[vItem.index])}
                >
                  <div data-message-id={msg.id} className={gap}>
                    <MessageRow
                      message={msg}
                      sessionId={activeSessionId}
                      isLoading={isLoading}
                      showActions={turnEnds.has(msg.id)}
                      onEdit={msg.role === 'user' && !frozen && caps.rewind ? handleStartEdit : undefined}
                      // Not mid-turn: the turn has no anchor to fork from yet.
                      onFork={!frozen ? handleFork : undefined}
                      version={versionViewsById.get(msg.id)}
                      onShowVersion={caps.rewind ? handleShowVersion : undefined}
                      // Restoring forks the conversation that last touched the
                      // files; a chat with none has nothing to restore from.
                      onRestoreVersion={activeSession?.diskSession && caps.fileRestore ? handleRestoreVersion : undefined}
                      // Not mid-turn either: there is nothing to rewind to until it ends.
                      regen={!frozen && caps.rewind ? regensById.get(msg.id) : undefined}
                      canRestore={!!activeSession?.diskSession && caps.fileRestore}
                      onRegenerate={regenerate}
                      onPlanAnswer={handlePlanAnswer}
                      onQuestionAnswer={handleQuestionAnswer}
                    />
                  </div>
                  {marksAfter.get(msg.id)?.map((mark) => (
                    <ForkMark
                      key={`${mark.direction}:${mark.to ?? mark.title}`}
                      direction={mark.direction}
                      title={mark.title}
                      to={mark.to}
                      note={mark.note}
                    />
                  ))}
                </div>
              )
            })}
          </div>
        )}
       </div>
      </div>
      {/* Anchored to the message area, not the whole column, so it floats clear
          of the composer instead of on top of it — but centred on the column
          rather than on the panel. left-1/2 put it over the middle of the
          window while the composer under it was centred on the conversation,
          and a pill that does not line up with the box below it reads as a
          layout bug rather than a control. Same expression the composer uses,
          resolved against the same box. */}
      {showJumpBottom && (
        <button
          onClick={() => {
            stuckToBottomRef.current = true
            heldAwayRef.current = false
            messagesRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          style={
            {
              ...columnGeometry,
              ...OUTSIDE_SCROLLER,
              left: COLUMN_CENTER
            } as React.CSSProperties
          }
          className="absolute bottom-4 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border-strong bg-accent px-3 py-1.5 text-[11px] text-foreground/80 shadow-lg transition-all hover:bg-secondary hover:text-foreground"
        >
          <ChevronDown className="size-3" />
          Jump to bottom
        </button>
      )}
      </div>


      {/* Input */}
      {/* The composer lines up with the conversation, same geometry. */}
      <div
        style={
          {
            ...columnGeometry,
            ...OUTSIDE_SCROLLER,
            width: 'var(--col-w)',
            marginLeft: COLUMN_OFFSET
          } as React.CSSProperties
        }
      >
        <SessionRecap
          sessionId={activeSessionId}
          onSummarise={handleRecapSummarise}
          onJump={handleRecapJump}
          isOnScreen={recapOnScreen}
        />
        <ActivityStrip sessionId={activeSessionId} onStop={handleStopTurn} />
        <TaskStrip />
        {/* The plan and the question are no longer siblings of the composer —
            they live inside it, so each reads as the top half of the control you
            answer it with rather than a card stacked above one. */}
        <ChatInput
          cwd={cwd}
          isLoading={isLoading}
          sendMessage={sendMessage}
          steerMessage={steerMessage}
          onStop={handleStopTurn}
          permission={currentPermission}
          permissionCount={permissionQueue.filter((p) => p.nyraSessionId === activeSessionId).length}
          onPermission={permissionAnswers}
          pendingPlan={pendingPlan}
          onPlanAnswer={handlePlanAnswer}
          liveQuestion={pendingQuestion}
          onQuestionAnswer={handleQuestionAnswer}
          deferredQuestions={openDeferred}
          onDeferredAnswer={handleDeferredAnswer}
          onDeferredKeep={handleDeferredKeep}
        />
      </div>

      <SelectionAnnotator sessionId={activeSessionId} messages={messages} />
      {statsOpen && <StatsModal onClose={() => setStatsOpen(false)} />}
      {copyBlocksOpen && <CopyBlocksModal onClose={() => setCopyBlocksOpen(false)} />}
      {releaseNotesOpen && <ReleaseNotesModal onClose={() => setReleaseNotesOpen(false)} />}
    </div>
    <SideQuestionSheet sessionId={activeSessionId} />
    </div>
  )
}

/**
 * Offered when a chat's managed worktree was pruned to stay under the cap.
 *
 * Codex shows the same affordance on reopening such a chat. It is the other half
 * of the snapshot: without a way back, automatic deletion is just data loss.
 */
function RestoreWorktreeBanner({ sessionId }: { sessionId: string }): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-warning/20 bg-warning/6 px-3 py-2">
      <p className="flex-1 text-[11px] text-warning">
        {error ?? 'This chat\u2019s worktree was cleaned up. Its work was saved.'}
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          const result = await restoreWorktree(sessionId)
          if (!result.ok) setError(result.error)
          else {
            const branch = useSessionsStore.getState().sessions.find((s) => s.id === sessionId)?.worktree?.branch
            void runWorktreeSetup(sessionId, { blocking: false, branch })
          }
          setBusy(false)
        }}
        className="rounded-sm border border-warning/30 px-2 py-0.5 text-[11px] font-medium text-warning/80 hover:bg-warning/10 transition-colors disabled:opacity-40"
      >
        {busy ? 'Restoring\u2026' : 'Restore worktree'}
      </button>
    </div>
  )
}


/**
 * What a chat inside WSL cannot do, said before it fails rather than after.
 *
 * Asked of Rust once per directory: whether the distro answered, whether it has
 * its own `claude`, and whether mirrored networking lets it reach the browser
 * and app tools on the host's loopback. A chat on this machine never asks.
 */
function WslNotices({ cwd }: { cwd: string }): React.JSX.Element | null {
  const share = wslShare(cwd)
  const browserTools = useSettingsStore((s) => s.browserTools)
  const appTools = useSettingsStore((s) => s.appTools)
  const desktopTools = useSettingsStore((s) => s.desktopTools)
  const info = useEnvironmentInfo(cwd)

  if (!share || !info || info.kind !== 'wsl') return null
  const distro = info.distro ?? share.distro

  let message: React.ReactNode = null
  if (!info.reachable) {
    message = (
      <>
        {distro} did not answer. Check that <code className="font-mono">wsl -d {distro}</code> opens a
        shell, then start a new chat.
      </>
    )
  } else if (!info.claudeFound) {
    message = `Claude Code isn’t installed in ${distro}.`
  } else if (!info.mirroredNetworking && (browserTools || appTools || desktopTools)) {
    message = (
      <>
        Browser, app and desktop tools are off in WSL chats. Add{' '}
        <code className="font-mono">networkingMode=mirrored</code> under{' '}
        <code className="font-mono">[wsl2]</code> in{' '}
        <code className="font-mono">%USERPROFILE%\.wslconfig</code>, then run{' '}
        <code className="font-mono">wsl --shutdown</code>.
      </>
    )
  }
  if (!message) return null

  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-warning/20 bg-warning/6 px-3 py-2">
      <p className="flex-1 text-[11px] text-warning">{message}</p>
    </div>
  )
}

/**
 * The turn is running.
 *
 * Eyes, a verb, and the clock if we know when it started. The clock is the only
 * one of the three carrying information — the other two exist because a line
 * that only ticks a number reads as a stopwatch someone left on, and Nyra has
 * nothing truer to report between tool calls than "still going".
 *
 * `startTime` is absent when the reply began before this session was being
 * watched; the indicator then drops the counter rather than inventing a zero,
 * and everything else about it is the same.
 */
/** Every event that finishes, replaces or abandons the block being streamed. */
const DRAFT_ENDERS = new Set<ClaudeEvent['type']>([
  'assistant_text',
  'tool_start',
  'tool_input',
  'tool_denied',
  'result',
  'error',
  'stream_end',
  'session_reset'
])

/**
 * Nyra's own fenced blocks become a checklist, a changes card or a questionnaire
 * once the block is finished. Shown raw while streaming they would flash up as a
 * code block and vanish, so they are left out — an unclosed one up to the end.
 */
// Anything after the name on the opening line (`nyra-ask later`), and an opening
// line still arriving, are both part of the fence.
const NYRA_FENCE = /```nyra-[^\n]*(?:\n[\s\S]*?(?:\n```|$)|$)/g

/** The text block Claude is writing right now, styled as the reply it will become. */
function StreamingDraft({ sessionId }: { sessionId: string }): React.JSX.Element | null {
  const draft = useStreamingDraftStore((s) => s.drafts[sessionId])
  const text = draft?.replace(NYRA_FENCE, '').trim()
  if (!text) return null
  return (
    <div className="py-2 text-foreground">
      <MarkdownRenderer>{text}</MarkdownRenderer>
    </div>
  )
}

function ThinkingIndicator({ startTime }: { startTime?: number }): React.JSX.Element {
  const [elapsed, setElapsed] = useState(0)
  const word = useWorkingWord()

  useEffect(() => {
    if (startTime === undefined) return
    setElapsed(Date.now() - startTime)
    const id = setInterval(() => setElapsed(Date.now() - startTime), 100)
    return () => clearInterval(id)
  }, [startTime])

  return (
    <span className="flex items-center gap-2 text-c-md">
      <span className="nyra-eyes" aria-hidden="true">
        <span className="nyra-eye" />
        <span className="nyra-eye" />
      </span>
      <span className="nyra-shimmer font-medium">{word}…</span>
      {startTime !== undefined && (
        <span className="font-mono text-c-sm text-muted-foreground">
          {(elapsed / 1000).toFixed(1)}s
        </span>
      )}
    </span>
  )
}

/**
 * The turn is over, but Claude is not done.
 *
 * A background shell, monitor or subagent will start the next turn when it
 * reports back, and a self-paced /loop when its wake-up comes due. Quieter than the working indicator on purpose — nothing is
 * happening this second — but present, because the alternative was a finished-
 * looking chat that suddenly started talking again.
 */
function WaitingIndicator({ tasks, wakeAt }: { tasks: WaitingTask[]; wakeAt: number | null }): React.JSX.Element {
  const names = tasks.map((t) => t.description).join(' · ')
  // The countdown is in minutes, so a tick every 15s keeps it honest.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (wakeAt === null) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [wakeAt])
  const round = wakeAt !== null ? `next loop round in ${minutes(Math.max(0, wakeAt - now))}` : ''
  const label = !tasks.length
    ? round.charAt(0).toUpperCase() + round.slice(1)
    : round
      ? `${waitingLabel(tasks)} · ${round}`
      : waitingLabel(tasks)
  // With a task out as well as a wake-up, the label already says both.
  const tail = !tasks.length
    ? `· Claude continues on its own at ${new Date(wakeAt ?? now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : wakeAt === null
      ? `· Claude continues when ${tasks.length === 1 ? 'it reports' : 'they report'} back`
      : null
  return (
    <span className="flex min-w-0 max-w-full items-center gap-2 text-c-md">
      {wakeAt !== null ? (
        <Timer className="size-3.5 shrink-0 text-info" aria-hidden="true" />
      ) : (
        <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-info" aria-hidden="true" />
      )}
      <span className="min-w-0 truncate text-foreground/80" title={names || undefined}>
        {label}
      </span>
      {tail && <span className="shrink-0 text-c-sm text-muted-foreground">{tail}</span>}
    </span>
  )
}

const MessageRow = React.memo(function MessageRow({ message, sessionId, isLoading, showActions, onEdit, onFork, version, onShowVersion, onRestoreVersion, regen, canRestore, onRegenerate, onPlanAnswer, onQuestionAnswer }: { message: Message; sessionId?: string | null; isLoading?: boolean; showActions?: boolean; onEdit?: (id: string, text: string) => void; onFork?: (at: ForkPoint, mode: ForkMode) => void; version?: VersionView; onShowVersion?: (key: string, index: number) => void; onRestoreVersion?: (key: string, at: string) => void; regen?: TurnRegen; canRestore?: boolean; onRegenerate?: (promptId: string, restore: boolean) => void; onPlanAnswer?: (toolId: string, answer: PlanAnswer, planPath?: string, note?: string) => void; onQuestionAnswer?: (toolId: string, answer: string) => void }): React.JSX.Element {
  const [copied, setCopied] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const promptRef = useRef<HTMLDivElement>(null)
  // Which questionnaire record is open under the bubble, if any.
  const [record, setRecord] = useState<number | null>(null)
  // A file restore anywhere in the chat holds the switchers still; one asked
  // from here shows its progress here, and afterwards what did not come back.
  const restoreBusy = useRestoresStore((s) => (sessionId ? s.busy[sessionId] : undefined))
  const report = useRestoresStore((s) => (sessionId && s.reports[sessionId]?.at === message.id ? s.reports[sessionId] : undefined))
  const cwd = useSessionsStore((s) => cwdForSession(s, sessionId))
  const held = isLoading || restoreBusy !== undefined
  const restoreNote = report && sessionId && (
    <RestoreNote
      report={report}
      shown={(path) => shownPath(cwd, path)}
      onDismiss={() => useRestoresStore.getState().dismiss(sessionId)}
    />
  )

  if (message.role === 'tool_call') {
    const tc = message as ToolCallMessage
    if (tc.tool_name === 'AskUserQuestion') {
      if (tc.deferred) return <DeferredQuestionMarker message={tc} />
      return <AskUserQuestionCard message={tc} onAnswer={onQuestionAnswer} />
    }
    if (tc.tool_name === 'ExitPlanMode') {
      return <PlanCard message={tc} onAnswer={onPlanAnswer} />
    }
    if (tc.tool_name === FLOW_RUN_TOOL) return <FlowRunCard message={tc} />
    return <ToolCallCard message={tc} isLoading={isLoading} />
  }

  if (message.role === 'user') {
    const textMsg = message as TextMessage
    // A run reporting in is sent as a message so Claude takes a turn on it,
    // but the user did not say it.
    if (isFlowNotice(textMsg.text, textMsg.context)) return <FlowNoticeLine context={textMsg.context ?? []} />
    // Annotations ride under the bubble as a receipt, not inside it as a line.
    const annotated = textMsg.context?.find((c) => c.kind === 'chat-annotation')
    const lines = textMsg.context?.filter((c) => c.kind !== 'chat-annotation') ?? []
    // Sent with annotations alone, there is nothing for a bubble to hold.
    const hasBubble =
      textMsg.text.trim().length > 0 || !!textMsg.images?.length || !!textMsg.files?.length || lines.length > 0
    return (
      <div className="flex flex-col items-end group/msg">
        {textMsg.answers && (
          <span className="mb-1 flex items-center gap-1 text-c-xs text-muted-foreground">
            <CornerDownRight className="size-3" />
            Answer to {textMsg.answers}
          </span>
        )}
        {hasBubble && (
        <div data-theme-token="bubble" className="relative max-w-[85%] rounded-lg bg-bubble px-4 py-2.5 text-bubble-foreground">
          {onEdit && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => onEdit(textMsg.id, textMsg.text)}
                  className="absolute -left-8 top-2 rounded-md p-1 text-transparent transition-colors group-hover/msg:text-muted-foreground hover:text-foreground!"
                  aria-label="Edit message"
                >
                  <SquarePen className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Edit message</TooltipContent>
            </Tooltip>
          )}
          {onFork && sessionId && (
            <Tooltip>
              {/* Forks from just before this message and hands it back to the
                  composer — Edit, keeping the original. */}
              <ForkMenu sessionId={sessionId} align="end" onFork={(mode) => onFork({ kind: 'before', messageId: textMsg.id }, mode)}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="absolute -left-14 top-2 rounded-md p-1 text-transparent transition-colors group-hover/msg:text-muted-foreground hover:text-foreground! data-[state=open]:text-foreground"
                    aria-label="Fork from before this message"
                  >
                    <GitFork className="size-3.5" />
                  </button>
                </TooltipTrigger>
              </ForkMenu>
              <TooltipContent>Fork from before this message</TooltipContent>
            </Tooltip>
          )}
          <div className="nyra-on-bubble">
          {textMsg.images && textMsg.images.length > 0 && (
            <div className="flex gap-2 flex-wrap mb-2">
              {textMsg.images.map((img, i) => (
                <ZoomableImage
                  key={i}
                  src={img.dataUrl}
                  name={`Image ${i + 1}`}
                  className="h-20 rounded-lg object-cover max-w-[200px]"
                />
              ))}
            </div>
          )}
          {textMsg.files && textMsg.files.length > 0 && (
            <div className="flex gap-1.5 flex-wrap mb-2">
              {/* Clickable, like the @-mention chips below it: a file you
                  attached is a file you may want to look at again, and the
                  panel is where every other path in the app opens. */}
              {textMsg.files.map((file) => (
                <button
                  key={file.id}
                  onClick={() => openFileInPanel(file.path)}
                  title={file.path}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-2 py-0.5 text-c-sm transition-colors hover:bg-accent/60"
                >
                  <FileText className="size-2.5 opacity-60" />
                  {file.name}
                </button>
              ))}
            </div>
          )}
          {lines.length > 0 && <MessageContextLines context={lines} record={record} onRecord={setRecord} />}
          {/* The same markdown the composer previewed while it was being
              written, chips and all — not the raw characters. */}
          {textMsg.text.trim().length > 0 && (
            <div
              ref={promptRef}
              {...{ [ANNOTATABLE]: textMsg.id }}
              data-annotatable-source="user"
              className="wrap-break-word wrap-anywhere"
            >
              <MarkdownRenderer prompt>{textMsg.text}</MarkdownRenderer>
            </div>
          )}
          </div>
          <AnnotationLayer sessionId={sessionId} messageId={textMsg.id} rootRef={promptRef} text={textMsg.text} />
        </div>
        )}
        {record !== null && lines[record]?.kind === 'questionnaire' && <QuestionnaireRecord context={lines[record]} />}
        {annotated && <AnnotationReceipt context={annotated} />}
        {/* Outside the bubble, or the bubble reserves a line for a timestamp
            nobody is looking at and sits taller than its own text. */}
        {version && onShowVersion ? (
          // Versions stay in view; the time beside them still waits for hover.
          <>
            <div className="mt-1 flex items-center gap-1">
              <VersionSwitch view={version} disabled={held} onShow={onShowVersion} />
              {message.timestamp && (
                <span className="text-c-xs text-muted-foreground opacity-0 transition-opacity group-hover/msg:opacity-100">
                  {formatMessageTime(message.timestamp)}
                </span>
              )}
            </div>
            <DiskNote
              view={version}
              disabled={held}
              restoring={restoreBusy === message.id}
              onShow={onShowVersion}
              onRestore={onRestoreVersion && ((key) => onRestoreVersion(key, message.id))}
            />
          </>
        ) : message.timestamp && (
          <div className="mt-1 text-c-xs text-muted-foreground opacity-0 transition-opacity group-hover/msg:opacity-100">
            {formatMessageTime(message.timestamp)}
          </div>
        )}
        {/* Regenerate and Edit restore before their run, from this prompt. */}
        {restoreBusy === message.id && !version && (
          <div className="mt-1 flex items-center gap-1.5 px-1.5 text-c-xs text-muted-foreground/80">
            <LoaderCircle className="size-3 animate-spin" />
            <span>Restoring files…</span>
          </div>
        )}
        {restoreNote}
      </div>
    )
  }

  if (message.role === 'error') {
    return (
      <div className={`rounded-lg border border-danger/20 bg-danger/5 text-danger whitespace-pre-wrap px-4 py-3`}>
        {message.text}
      </div>
    )
  }

  const copyText = (): void => {
    const el = contentRef.current
    const plain = el?.innerText ?? message.text
    const html = el?.innerHTML ?? message.text
    navigator.clipboard.write([
      new ClipboardItem({
        'text/plain': new Blob([plain], { type: 'text/plain' }),
        'text/html': new Blob([html], { type: 'text/html' })
      })
    ])
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Assistant replies are the page, not a card on it: flat prose filling the
  // column, the way Codex reads. The bubble only earns its keep on the user
  // side, where it marks the turn.
  return (
    <div className="group/msg relative text-foreground">
      <div ref={contentRef} {...{ [ANNOTATABLE]: message.id }} data-annotatable-source="assistant">
        <MarkdownRenderer>{message.text}</MarkdownRenderer>
      </div>
      <AnnotationLayer sessionId={sessionId} messageId={message.id} rootRef={contentRef} text={message.text} />
      {/* Outside `contentRef` on purpose: Copy yields the reply's prose, and a
          table of line counts is not something you want in your clipboard. */}
      {message.changes && <ChangesCard block={message.changes} />}
      {/* Actions sit under the reply, not floating beside its first line — a long
          answer's controls belong where you finish reading it. */}
      {(showActions || version) && (
      <div className="mt-1 flex items-center">
      {/* The switcher stays in view; the rest of the row waits for hover. A
          turn still being written shows the switcher alone. */}
      {version && onShowVersion && (
        <>
          <VersionSwitch view={version} disabled={held} onShow={onShowVersion} />
          {showActions && <span className="mx-1 h-3.5 w-px bg-border" />}
        </>
      )}
      {showActions && (
      <div className="flex opacity-0 transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={copyText}
              className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-c-md transition-colors hover:bg-accent/50 ${
                copied ? 'text-success' : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-label="Copy response"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </TooltipTrigger>
          <TooltipContent>Copy response</TooltipContent>
        </Tooltip>
        {regen && onRegenerate && sessionId && (
          <RegenerateButton
            sessionId={sessionId}
            files={regen.files}
            commands={regen.commands}
            canRestore={!!canRestore && !!regen.checkpoint}
            onRegenerate={(restore) => onRegenerate(regen.promptId, restore)}
          />
        )}
        {onFork && sessionId && (
          <ForkMenu sessionId={sessionId} onFork={(mode) => onFork({ kind: 'reply', messageId: message.id }, mode)}>
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-c-md text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground data-[state=open]:bg-accent/50 data-[state=open]:text-foreground"
            >
              <GitFork className="size-3.5" />
              Fork
            </button>
          </ForkMenu>
        )}
        {message.timestamp && (
          <span className="flex items-center px-1.5 text-c-md text-muted-foreground">
            {formatMessageTime(message.timestamp)}
          </span>
        )}
      </div>
      )}
      </div>
      )}
      {version && onShowVersion && (
        <DiskNote
          view={version}
          disabled={held}
          restoring={restoreBusy === message.id}
          onShow={onShowVersion}
          onRestore={onRestoreVersion && ((key) => onRestoreVersion(key, message.id))}
        />
      )}
      {restoreNote}
    </div>
  )
})
