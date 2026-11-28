import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react'
import { useSessionsStore, linkedFoldersForSession, providerSessionId, configDirForSession, workspaceIdForSession, type ImageAttachment, type FileAttachment, type TextMessage, type QueuedMessage, type MessageContext, queueOf, createSiblingSession, newMessageId } from '../store/sessions'
import { useSettingsStore } from '../store/settings'
import { useUiStore } from '../store/ui'
import { forkChat } from '../lib/fork'
import SlashAutocomplete, { useSlashItems, type AutocompleteItem } from './SlashAutocomplete'
import { openLogin } from '../lib/workspaces'
import ZoomableImage from './ZoomableImage'
import AtMentionAutocomplete, { useAtMentionItems, type MentionItem } from './AtMentionAutocomplete'
import { folderRoots } from '../lib/folderRoots'
import ComposerBar from './ComposerBar'
import NewChatEnvironment from './NewChatEnvironment'
import AttachmentStrip from './AttachmentStrip'
import AnnotationTray from './annotations/AnnotationTray'
import { useSessionAnnotations } from '../store/annotations'
import { pendingContext, takePendingContext } from '../lib/messageContext'
import { ignoreQuestions } from '../lib/ignoreQuestions'
import { flowArgs, flowQuery, parseFlowCommand } from '../lib/flowRuns'
import type { WorkflowDefinition } from '../../../shared/workflow-types'
import { btwQuestion } from '../lib/sideQuestions'
import { openSideQuestion } from '../lib/sideAsk'
import { capabilitiesOf, PROVIDER_LABEL } from '../lib/providers'
import { useKeptSideThreads } from '../store/sideQuestions'
import SideAnswerTray from './SideAnswerTray'
import MarkdownEditor, { type MarkdownEditorHandle } from './MarkdownEditor'
import { BUILT_IN_COMMANDS } from '../data/commands'
import {
  newlineInList,
  insertLink,
  toggleHeading,
  toggleInlineMarker,
  type Edit
} from '../lib/markdownEditing'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import { CornerDownLeft, Navigation, Pencil, Trash2 } from 'lucide-react'
import { useDictationStore } from '../store/dictation'
import { useLoopsStore } from '../store/loops'
import { compressImage } from '../utils/imageCompression'
import { useAttachmentStaging } from '../hooks/useAttachmentStaging'
import type { Agent, ToolCallMessage } from '../store/sessions'
import QuestionDock from './QuestionDock'
import DeferredTray from './DeferredTray'
import FlowPauseDock from './flowRuns/FlowPauseDock'
import DesktopAccessDock from './desktop/DesktopAccessDock'
import SecretDock from './SecretDock'
import PermissionDock from './PermissionDock'
import type { PermissionRequest } from '../store/pendingPermissions'
import { ChatRequestDock, StatusAccessDock } from './ChatRequestDock'
import { startRequestOf, useChatRequestsStore } from '../store/chatRequests'
import { answerChatStart } from '../lib/chatControl'
import DesktopStatus from './desktop/DesktopStatus'
import PlanCard, { type PlanAnswer } from './PlanCard'
import { useQuestionAnswerStore } from '../store/questionAnswer'
import { composerIntent } from '../lib/composerIntent'
import { previewParts, queuePreview, type QueuedImage } from '../lib/queuePreview'
import { mentionLabel } from '../lib/composerDecorations'
import { cachedImage, loadImage } from '../lib/imageCache'
import { showResource } from '../lib/resourceCommands'
import { useResourceDockStore } from '../store/resourceDock'
import { setDraft, switchDraft } from '../store/composerDrafts'
import StatusDock from './StatusDock'
import McpExplorer from './McpExplorer'
import {
  createPromptHistory,
  endPromptRecall,
  hasRoomToMove,
  recallNewer,
  recallOlder,
  syncPromptHistory,
  type PromptHistory
} from '../lib/promptHistory'
import { basename } from '../lib/paths'

const EMPTY_AGENTS: Agent[] = []
const EMPTY_QUEUE: QueuedMessage[] = []
/** Commands the composer runs itself rather than passing to Claude as text. */
const KNOWN_COMMAND_NAMES = new Set(BUILT_IN_COMMANDS.map((c) => c.name.slice(1).split(' ')[0]))


/** The answers to a permission prompt. Chat owns the queue, so it owns these. */
export type PermissionAnswers = {
  allow: () => void
  deny: () => void
  /** Deny, and send the note as the reason. */
  denyWithNote: (note: string, images?: ImageAttachment[], files?: FileAttachment[]) => void
  allowAll: () => void
  alwaysAllow: () => void
}

type ChatInputProps = {
  cwd: string
  isLoading: boolean
  /** The permission prompt this chat is stopped on, fused into the top of the composer. */
  permission?: PermissionRequest | null
  /** Prompts waiting in this chat, `permission` included. */
  permissionCount?: number
  onPermission?: PermissionAnswers
  /** The plan waiting on a verdict, fused into the top of the composer. */
  pendingPlan?: ToolCallMessage | null
  onPlanAnswer?: (
    toolId: string,
    answer: PlanAnswer,
    planPath?: string,
    note?: string,
    images?: ImageAttachment[],
    files?: FileAttachment[]
  ) => void
  /** The question waiting on an answer, fused into the top of the composer. */
  liveQuestion?: ToolCallMessage | null
  onQuestionAnswer?: (toolId: string, answer: string, images?: ImageAttachment[], files?: FileAttachment[]) => void
  /** Questions Claude carried on past, unsettled — the tray above the field. */
  deferredQuestions?: ToolCallMessage[]
  onDeferredAnswer?: (toolId: string, answer: string) => void
  onDeferredKeep?: (toolId: string) => void
  sendMessage: (
    text: string,
    images?: ImageAttachment[],
    files?: FileAttachment[],
    targetSessionId?: string,
    context?: MessageContext[]
  ) => Promise<void>
  /**
   * Send a queued message into the turn that is already running. Resolves false
   * when there was no live turn to send it into, so the row stays queued.
   */
  steerMessage?: (msg: QueuedMessage) => Promise<boolean>
  /** Abort the running turn. Owned by Chat, which also has a permission queue to clear. */
  onStop?: () => void
}

export default function ChatInput({
  cwd,
  isLoading,
  sendMessage,
  steerMessage,
  onStop,
  permission = null,
  permissionCount = 0,
  onPermission,
  pendingPlan = null,
  onPlanAnswer,
  liveQuestion = null,
  onQuestionAnswer,
  deferredQuestions = [],
  onDeferredAnswer,
  onDeferredKeep
}: ChatInputProps): React.JSX.Element {
  const question = liveQuestion
  useEffect(() => {
    if (question) useQuestionAnswerStore.getState().open(question.tool_id)
  }, [question])
  const [input, setInput] = useState('')
  const pendingPrefill = useUiStore((s) => s.pendingInputPrefill)
  const consumePrefill = useUiStore((s) => s.consumeInputPrefill)

  // The composer holds the free text for the question on screen, so stepping
  // between questions swaps what is in it: Previous brings your own words back
  // instead of losing them, and Next arrives on an empty box.
  //
  // Guarded on the tool id as well as the page, because arriving at a *new*
  // question must not wipe something that was already typed before it appeared.
  const questionPage = useQuestionAnswerStore((s) => s.page)
  const questionToolId = useQuestionAnswerStore((s) => s.toolId)
  const lastQuestionPage = useRef<{ toolId: string | null; page: number }>({
    toolId: null,
    page: 0
  })
  useEffect(() => {
    const previous = lastQuestionPage.current
    lastQuestionPage.current = { toolId: questionToolId, page: questionPage }
    if (!questionToolId) return
    if (previous.toolId !== questionToolId || previous.page === questionPage) return
    setInput(useQuestionAnswerStore.getState().typed[questionPage] ?? '')
  }, [questionPage, questionToolId])

  useEffect(() => {
    if (!pendingPrefill) return
    setInput((prev) => {
      const sep = prev.length === 0 || prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '
      return prev + sep + pendingPrefill
    })
    consumePrefill()
    // Two frames: one for the controlled value to reach the editor, one for the
    // caret to land at the end of it.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const editor = editorRef.current
        if (!editor) return
        editor.focus()
        const end = Number.MAX_SAFE_INTEGER
        editor.setSelectionRange(end, end)
      })
    )
  }, [pendingPrefill, consumePrefill])
  /** Drop a slash command into the field rather than firing it blind — most take an argument. */
  const insertCommand = useCallback((command: string): void => {
    setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ` : '') + command + ' ')
    requestAnimationFrame(() => editorRef.current?.focus())
  }, [])

  const [acSelectedIndex, setAcSelectedIndex] = useState(0)
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState(0)
  // Named for what it is now, but shaped like a textarea on purpose — see
  // MarkdownEditorHandle. Everything below reads offsets off it as before.
  const editorRef = useRef<MarkdownEditorHandle>(null)
  const {
    stagedImages,
    setStagedImages,
    stagedFiles,
    setStagedFiles,
    fileError,
    setFileError,
    pendingAttachments,
    setPendingAttachments,
    processAttachedFile,
    handlePaste,
    removeImage,
    removeFile
  } = useAttachmentStaging(editorRef, setInput)
  /**
   * Hand over what is staged and empty the strip. An answer carries its
   * attachments like a message does; clearing only the text left them sitting
   * in the composer after the answer had already sent them.
   */
  const takeAttachments = useCallback((): { images?: ImageAttachment[]; files?: FileAttachment[] } => {
    const taken = {
      images: stagedImages.length > 0 ? stagedImages : undefined,
      files: stagedFiles.length > 0 ? stagedFiles : undefined
    }
    setStagedImages([])
    setStagedFiles([])
    return taken
  }, [stagedImages, stagedFiles])
  /** The queued row being edited, so sending it re-queues it in place. */
  const editingQueueRef = useRef<{ sid: string; index: number; length: number } | null>(null)
  const [mentionAnchorLeft, setMentionAnchorLeft] = useState(0)
  const stashRef = useRef<string>('')
  const [hasStash, setHasStash] = useState(false)

  // Up/Down through what this chat has already sent.
  //
  // The prompts themselves are read back out of the session's messages when a
  // key is pressed — see `promptHistory` — so the walk outlives a restart and
  // follows you between chats. This holds the cursor and the draft you had
  // before the walk started, and nothing else.
  const historyRef = useRef<PromptHistory>(createPromptHistory())
  // The last text a recall wrote into the box. Its echo arrives back through
  // onChange, and that must not read as you editing a recalled prompt.
  const recalledRef = useRef<string | null>(null)

  const promptEntries = useCallback((): string[] => {
    const store = useSessionsStore.getState()
    const session = store.sessions.find((s) => s.id === store.activeSessionId)
    return (session?.messages ?? [])
      .filter((m): m is TextMessage => m.role === 'user' && m.text.trim().length > 0)
      .map((m) => m.text)
  }, [])

  // Collect all past user prompts across sessions
  const sessions = useSessionsStore((s) => s.sessions)

  // Focus textarea on session switch
  const activeSessionId = useSessionsStore((s) => s.activeSessionId)
  const annotationCount = useSessionAnnotations(activeSessionId).length
  const keptSideCount = useKeptSideThreads(activeSessionId).length
  const resourceDock = useResourceDockStore((s) =>
    activeSessionId ? s.bySession[activeSessionId] : undefined
  )
  const dictationPhase = useDictationStore((s) => s.phase)
  const dictationInterim = useDictationStore((s) => s.interim)
  const dictationError = useDictationStore((s) => s.error)
  // Each chat keeps its own unsent text and attachments: see composerDrafts.
  // A layout effect, so the box never paints one chat's draft under another's
  // header. The ref carries the latest values in, since the switch is keyed on
  // the chat alone.
  const draftNow = useRef({ text: input, images: stagedImages, files: stagedFiles })
  draftNow.current = { text: input, images: stagedImages, files: stagedFiles }
  const draftSessionRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    const from = draftSessionRef.current
    draftSessionRef.current = activeSessionId
    if (from === activeSessionId) return
    if (!activeSessionId) {
      if (from) setDraft(from, draftNow.current)
      return
    }
    const { sessions } = useSessionsStore.getState()
    const isEmpty = (id: string | null): boolean => !sessions.find((s) => s.id === id)?.messages.length
    const next = switchDraft(
      { id: from, empty: isEmpty(from) },
      { id: activeSessionId, empty: isEmpty(activeSessionId) },
      draftNow.current
    )
    setInput(next.text)
    setStagedImages(next.images)
    setStagedFiles(next.files)
    stashRef.current = ''
    setHasStash(false)
  }, [activeSessionId]) // eslint-disable-line react-hooks/exhaustive-deps
  // The composer unmounts when a view replaces the chat. File the draft on the
  // way out; the switch above takes it back on the way in, as a move from no
  // chat to this one.
  useLayoutEffect(() => {
    return () => {
      const id = draftSessionRef.current
      if (id) setDraft(id, draftNow.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    editorRef.current?.focus()
    // The walk belongs to the chat you are in, so it starts over on the way in.
    historyRef.current = createPromptHistory()
    recalledRef.current = null
  }, [activeSessionId])

  // Consume pending actions from Sidebar (skills run / command insert)
  const pendingAction = useSessionsStore((state) => state.pendingAction)
  useEffect(() => {
    if (!pendingAction) return
    useSessionsStore.getState().clearPendingAction()
    if (pendingAction.type === 'send') {
      sendMessage(pendingAction.text)
    } else {
      setInput(pendingAction.text)
      editorRef.current?.focus()
    }
  }, [pendingAction, sendMessage])

  // Slash autocomplete
  const slashQuery = input.startsWith('/') && !input.includes(' ') ? input.slice(1) : null
  // This chat's account: its skills, commands and agents are that workspace's.
  const configDir = useSessionsStore((s) => configDirForSession(s, s.activeSessionId))
  const chatProvider = useSessionsStore((s) => s.sessions.find((x) => x.id === s.activeSessionId)?.provider ?? 'claude')
  const slashItems = useSlashItems(slashQuery ?? '', cwd, configDir, chatProvider)

  // `/flow <name>`: the same popup, listing flows once the command has a space
  // after it. Read when the command is typed, so a flow saved a moment ago is
  // there; the list is small and the read is local.
  const typingFlow = flowArgs(input) !== null
  const [flows, setFlows] = useState<WorkflowDefinition[] | null>(null)
  useEffect(() => {
    if (!typingFlow) return
    let gone = false
    void window.api.workflow.list().then((list) => {
      if (!gone) setFlows(list.filter((f) => !f.isTemplate))
    })
    return () => {
      gone = true
    }
  }, [typingFlow])
  const flowQ = flows ? flowQuery(input, flows) : null
  const flowItems = useMemo((): AutocompleteItem[] => {
    if (flowQ === null || !flows) return []
    const q = flowQ.toLowerCase()
    return flows
      .filter((f) => f.name.toLowerCase().includes(q))
      .slice(0, 12)
      .map((f) => ({
        name: `flow ${f.name}`,
        description: f.description ?? '',
        type: 'command' as const,
        argumentHint: (f.inputs ?? []).map((i) => `${i.key}=`).join(' ') || undefined
      }))
  }, [flowQ, flows])

  const acItems = flowQ !== null ? flowItems : slashItems
  // Each CLI's own list: a Codex chat is offered only what it can run. A flow
  // starts whether or not a turn is running, so its list shows either way.
  const autocompleteVisible =
    flowQ !== null ? flowItems.length > 0 : slashQuery !== null && !isLoading && acItems.length > 0

  useEffect(() => {
    setAcSelectedIndex(0)
  }, [slashQuery])

  // @-mention autocomplete: detect @query at cursor position
  const [mentionQuery, mentionStart] = useMemo((): [string | null, number] => {
    const textarea = editorRef.current
    if (!textarea || autocompleteVisible) return [null, -1]
    const cursor = textarea.selectionStart ?? input.length
    // Walk backward from cursor to find unescaped @
    const before = input.slice(0, cursor)
    const atIdx = before.lastIndexOf('@')
    if (atIdx < 0) return [null, -1]
    // @ must be at start or preceded by whitespace
    if (atIdx > 0 && !/\s/.test(before[atIdx - 1])) return [null, -1]
    const query = before.slice(atIdx + 1)
    // No spaces in the query (simple heuristic)
    if (/\s/.test(query)) return [null, -1]
    return [query, atIdx]
  }, [input, autocompleteVisible])

  // Ctrl+Space on a bare `@`: open the list before anything is typed. Held
  // only while the caret stays in that mention.
  const [mentionEverything, setMentionEverything] = useState(false)
  useEffect(() => {
    if (mentionQuery === null) setMentionEverything(false)
  }, [mentionQuery])
  const linkedFolders = useSessionsStore((s) => linkedFoldersForSession(s, s.activeSessionId))
  const linkedRoots = useMemo(() => folderRoots(cwd, linkedFolders).filter((r) => !r.main), [cwd, linkedFolders])
  const fsMentionItems = useAtMentionItems(mentionQuery, cwd, mentionEverything, linkedRoots)
  const sessionAgents = useSessionsStore((s) => {
    const session = s.sessions.find((sess) => sess.id === s.activeSessionId)
    return session?.agents ?? EMPTY_AGENTS
  })

  // Load agent definitions from .claude/agents/ directories
  const [agentDefs, setAgentDefs] = useState<{ name: string; description: string }[]>([])
  useEffect(() => {
    const load = (): void => {
      window.api.agents.list(cwd, configDir).then((result: { global: { name: string; description: string }[]; project: { name: string; description: string }[] }) => {
        const all = [...result.project, ...result.global]
        // Deduplicate by name (project overrides global)
        const seen = new Set<string>()
        const deduped = all.filter((a) => { if (seen.has(a.name)) return false; seen.add(a.name); return true })
        setAgentDefs(deduped)
      })
    }
    load()
    // An agent file added from outside Nyra; see lib/libraryWatch.
    window.addEventListener('nyra:agents-changed', load)
    return () => window.removeEventListener('nyra:agents-changed', load)
  }, [cwd, configDir])

  const mentionItems = useMemo((): MentionItem[] => {
    const q = mentionQuery?.toLowerCase() ?? ''

    // Running/completed agents from this session
    const liveAgentItems: MentionItem[] = sessionAgents
      .filter((a) => a.name && a.name.toLowerCase().includes(q))
      .map((a) => ({
        path: `agent:${a.name}`,
        label: a.name,
        type: 'agent' as const,
        meta: a.status
      }))

    // Agent definitions from .claude/agents/
    const liveNames = new Set(sessionAgents.map((a) => a.name))
    const defAgentItems: MentionItem[] = agentDefs
      .filter((a) => !liveNames.has(a.name) && a.name.toLowerCase().includes(q))
      .map((a) => ({
        path: `agent:${a.name}`,
        label: a.name,
        type: 'agent' as const,
        meta: 'agent'
      }))

    return [...liveAgentItems, ...defAgentItems, ...fsMentionItems]
  }, [mentionQuery, sessionAgents, agentDefs, fsMentionItems])
  const mentionVisible =
    mentionQuery !== null && (mentionQuery.length > 0 || mentionEverything) && !isLoading && mentionItems.length > 0
  // The popup used to anchor at 0 because nothing ever set this. The editor can
  // say where the caret actually is, so it now opens under the @ you typed.
  useEffect(() => {
    if (!mentionVisible) return
    setMentionAnchorLeft(editorRef.current?.caretLeft() ?? 0)
  }, [mentionVisible])

  useEffect(() => {
    setMentionSelectedIndex(0)
  }, [mentionQuery])

  const executeCommand = useCallback((name: string): void => {
    setInput('')
    const store = useSessionsStore.getState()
    let sid = store.activeSessionId
    if (!sid) {
      sid = createSiblingSession()
    }
    const session = useSessionsStore.getState().sessions.find((s) => s.id === sid)!
    const addInfo = (text: string): void => {
      useSessionsStore.getState().addMessage(sid!, {
        id: newMessageId(),
        role: 'assistant',
        text
      })
    }

    // What only Claude's CLI answers. Compaction is not among them: every CLI
    // Nyra runs has its own, which the backend calls `/compact`.
    const caps = capabilitiesOf(session)
    const cliOnly = ['context', 'login', 'logout'].includes(name)
    if (!caps.cliCommands && cliOnly) {
      addInfo(
        name === 'context'
          ? `\`/context\` is a Claude Code command; this chat runs on ${PROVIDER_LABEL[session.provider]}.`
          : `Sign in to ${PROVIDER_LABEL[session.provider]} from a terminal: \`codex login\`.`
      )
      return
    }

    switch (name) {
      case 'clear':
        useSessionsStore.getState().clearMessages(sid)
        break
      case 'restart':
        window.api.claude.abort(sid)
        useSessionsStore.getState().restartSession(sid)
        addInfo('Session restarted. MCP servers will reconnect on the next message.')
        break
      case 'help':
        addInfo(
          `**Available commands:**\n\n` +
          `| Command | Description |\n|---|---|\n` +
          `| /clear | Clear conversation history |\n` +
          `| /status | Show session status |\n` +
          `| /mcp | Explore MCP servers and tools |\n` +
          `| /marketplace | Browse Claude Code plugins |\n` +
          `| /cost | Show token usage |\n` +
          `| /help | Show this help |\n` +
          `| /compact | Compact conversation context |\n` +
          `| /restart | Restart Claude session (reconnects MCP servers) |\n` +
          `| /init | Initialize project with CLAUDE.md |\n` +
          `| /review | Review recent changes |\n` +
          `| /pr-review | Review a pull request |\n` +
          `| /doctor | Check Claude Code health |\n` +
          `| /memory | Edit CLAUDE.md memory |\n\n` +
          `Skills are also available — type \`/\` to see them.`
        )
        break
      case 'status':
        showResource(sid, 'status')
        break
      case 'mcp':
        showResource(sid, 'mcp')
        break
      case 'plugin':
      case 'marketplace':
        useUiStore.getState().setMainView('plugins')
        break
      case 'cost':
        addInfo(`**Token usage** — Cost tracking is not yet available in Nyra. Use \`/stats\` for a detailed overview.`)
        break
      case 'stats':
        window.dispatchEvent(new CustomEvent('nyra:open-stats'))
        break
      case 'compact':
        if (!providerSessionId(session)) {
          addInfo('No active session to compact. Send a message first.')
          break
        }
        // The divider it draws says so; see `CompactionDivider`.
        sendMessage('/compact')
        break
      case 'context':
        if (!providerSessionId(session)) {
          addInfo('No active session. Send a message first.')
          break
        }
        sendMessage('/context')
        break
      case 'copy':
        window.dispatchEvent(new CustomEvent('nyra:open-copy'))
        break
      case 'release-notes':
        window.dispatchEvent(new CustomEvent('nyra:open-release-notes'))
        break
      case 'permissions':
        useUiStore.getState().openSettings('permissions')
        break
      case 'loop stop':
        window.dispatchEvent(new CustomEvent('nyra:stop-loop'))
        break
      case 'tasks':
        useUiStore.getState().focusProcessesTab()
        break
      case 'login':
      case 'logout':
        // Open the in-app login flow (spawns `claude /login` in a side PTY).
        // Forwarding `/login` to Claude returns "/login isn't available in this environment".
        // This chat's account: its workspace's.
        openLogin(workspaceIdForSession(useSessionsStore.getState(), useSessionsStore.getState().activeSessionId))
        break
      case 'fork':
      case 'fork worktree': {
        const currentSid = useSessionsStore.getState().activeSessionId
        if (!currentSid || !forkChat(currentSid, { kind: 'latest' }, name === 'fork' ? 'local' : 'worktree')) {
          addInfo('Nothing to fork yet.')
        }
        break
      }
      default:
        if (!caps.cliCommands) {
          addInfo(`\`/${name}\` is a Claude Code command; this chat runs on ${PROVIDER_LABEL[session.provider]}.`)
          break
        }
        // Built-in commands without a Nyra-native handler are forwarded to Claude.
        // Prepend the slash so /login, /model, /config, etc. land as real CLI commands
        // rather than being stripped by the prompt sender.
        sendMessage('/' + name)
        break
    }
  }, [sendMessage])

  const handleMentionSelect = useCallback((item: MentionItem): void => {
    if (mentionStart < 0) return
    const textarea = editorRef.current
    const cursor = textarea?.selectionStart ?? input.length
    const before = input.slice(0, mentionStart)
    const after = input.slice(cursor)
    // A file is done, so it gets its space and the mention closes. A folder
    // stays open — no space, so the caret is still inside the mention and one
    // more character keeps browsing inside it, which is the whole point of
    // drilling into `@../api.v2/`.
    const tail = item.type === 'folder' ? '' : ' '
    const newInput = `${before}@${item.path}${tail}${after}`
    setInput(newInput)
    // Place cursor after the inserted mention
    const newCursor = mentionStart + 1 + item.path.length + tail.length
    requestAnimationFrame(() => {
      textarea?.focus()
      textarea?.setSelectionRange(newCursor, newCursor)
    })
  }, [input, mentionStart])

  /**
   * Picking from the dropdown writes the command into the composer rather than
   * running it. Running on selection meant a command fired the instant you
   * arrowed onto it, with no chance to add arguments or change your mind —
   * Enter runs it, the same as any other message.
   */
  const handleAutocompleteSelect = useCallback((item: AutocompleteItem): void => {
    setInput('/' + item.name + ' ')
    requestAnimationFrame(() => {
      const editor = editorRef.current
      if (!editor) return
      editor.focus()
      const end = Number.MAX_SAFE_INTEGER
      editor.setSelectionRange(end, end)
    })
  }, [])

  // Read queued message for current session
  // Selected as raw fields and assembled here: a selector that builds the array
  // itself hands back a new reference every render and never settles.
  const queuedList = useSessionsStore(
    (s) => s.sessions.find((x) => x.id === s.activeSessionId)?.queuedMessages
  )
  const legacyQueued = useSessionsStore(
    (s) => s.sessions.find((x) => x.id === s.activeSessionId)?.queuedMessage
  )
  const queuedMessages = useMemo(
    () => queuedList ?? (legacyQueued ? [legacyQueued] : EMPTY_QUEUE),
    [queuedList, legacyQueued]
  )

  const chatRequest = useChatRequestsStore((s) => startRequestOf(s, activeSessionId))

  const activeLoop = useLoopsStore((s) => activeSessionId ? s.loops.get(activeSessionId) ?? null : null)

  // Send handler: if loading, queue the message; otherwise send immediately
  const handleSend = useCallback(async (): Promise<void> => {
    const qs = useQuestionAnswerStore.getState()
    const intent = composerIntent({
      text: input,
      question,
      plan: pendingPlan,
      picks: qs.picks,
      typed: qs.typed,
      page: qs.page,
      chatRequest: chatRequest?.requestId ?? null,
      permission: permission && !permission.respondTo ? permission.tool_id : null
    })
    if (intent.kind === 'none') return
    if (intent.kind === 'deny-permission') {
      setInput('')
      const { images, files } = takeAttachments()
      onPermission?.denyWithNote(intent.note, images, files)
      return
    }
    if (intent.kind === 'decline-chat') {
      setInput('')
      if (activeSessionId) {
        answerChatStart(activeSessionId, intent.requestId, { outcome: 'declined', message: intent.note })
      }
      return
    }
    if (intent.kind === 'next-question') {
      // The box then shows whatever the next question was last answered with,
      // which is usually nothing.
      setInput(qs.advance(intent.page, input))
      return
    }
    if (intent.kind === 'answer') {
      setInput('')
      qs.clear()
      const { images, files } = takeAttachments()
      onQuestionAnswer?.(intent.toolId, intent.answer, images, files)
      return
    }
    if (intent.kind === 'keep-planning') {
      setInput('')
      const { images, files } = takeAttachments()
      onPlanAnswer?.(intent.toolId, 'reject', intent.path, intent.note, images, files)
      return
    }
    const text = input
    const images = [...stagedImages]
    const files = [...stagedFiles]
    const annotationsSid = useSessionsStore.getState().activeSessionId
    const pending = annotationsSid ? pendingContext(annotationsSid) : undefined

    if (!text.trim() && images.length === 0 && files.length === 0 && !pending) return

    // Intercept /loop <interval> <prompt>
    const loopMatch = text.trim().match(/^\/loop\s+(\d+(?:\.\d+)?)(s|m|h)\s+(.+)$/i)
    if (loopMatch) {
      const value = parseFloat(loopMatch[1])
      const unit = loopMatch[2].toLowerCase()
      const loopPrompt = loopMatch[3].trim()
      const multiplier = unit === 's' ? 1000 : unit === 'm' ? 60_000 : 3_600_000
      const intervalMs = Math.round(value * multiplier)
      setInput('')
      window.dispatchEvent(new CustomEvent('nyra:start-loop', { detail: { prompt: loopPrompt, intervalMs } }))
      return
    }

    // Intercept /loop stop
    if (text.trim().toLowerCase() === '/loop stop') {
      setInput('')
      window.dispatchEvent(new CustomEvent('nyra:stop-loop'))
      return
    }

    // `/flow`: start a run tied to this chat. Caught before the queue — a run
    // is not a message, and it can start while a turn is going.
    if (flowArgs(text) !== null) {
      const sid = useSessionsStore.getState().activeSessionId
      if (sid) {
        setInput('')
        void startFlowFromComposer(text, sid, cwd)
      }
      return
    }

    // A side question, never the CLI's own `/btw`: headless it refuses, and
    // records the question in the chat's transcript anyway, where the next
    // turn reads it. Works mid-turn, so it is caught before the queue.
    const btw = btwQuestion(text)
    const btwSession = useSessionsStore.getState().sessions.find((s) => s.id === useSessionsStore.getState().activeSessionId)
    if (btw !== null) {
      const sid = useSessionsStore.getState().activeSessionId
      if (sid) {
        setInput('')
        if (capabilitiesOf(btwSession).sideQuestions) openSideQuestion(sid, { question: btw })
        else
          useSessionsStore.getState().addMessage(sid, {
            id: newMessageId(),
            role: 'assistant',
            text: `Side questions are not available in ${PROVIDER_LABEL[btwSession!.provider]} chats yet.`
          })
      }
      return
    }

    // Intercept /tasks — opens bottom panel and focuses Processes tab
    if (text.trim().toLowerCase() === '/tasks') {
      setInput('')
      useUiStore.getState().focusProcessesTab()
      return
    }

    // Two words, so the bare-command match below would not see it.
    if (text.trim().toLowerCase() === '/fork worktree') {
      executeCommand('fork worktree')
      return
    }

    // A bare slash command runs the command. Until now only the dropdown could
    // run one, so sending `/context` by hand just posted the literal text.
    const bareCommand = /^\/([a-z][\w-]*)$/i.exec(text.trim())
    if (bareCommand && KNOWN_COMMAND_NAMES.has(bareCommand[1].toLowerCase())) {
      executeCommand(bareCommand[1].toLowerCase())
      return
    }

    // Intercept /rename <title> before sending to CLI
    if (text.trim().startsWith('/rename ')) {
      const newTitle = text.trim().slice('/rename '.length).trim()
      if (newTitle) {
        const sid = useSessionsStore.getState().activeSessionId
        if (sid) useSessionsStore.getState().renameSession(sid, newTitle)
      }
      setInput('')
      return
    }

    setInput('')
    setStagedImages([])
    setStagedFiles([])
    // Taken only now: a command run from the box above is not the message they
    // were waiting for, so they stay in the tray through it.
    const context = annotationsSid ? takePendingContext(annotationsSid) : undefined

    if (isLoading) {
      const sid = useSessionsStore.getState().activeSessionId
      if (sid) {
        const queued: QueuedMessage = {
          text: text.trim(),
          ...(images.length > 0 ? { images } : {}),
          ...(files.length > 0 ? { files } : {}),
          ...(context ? { context } : {})
        }
        // A queued message taken back to edit goes back where it was, not to
        // the end of the line. Rows that drained meanwhile pull that slot
        // forward; the store clamps it.
        const editing = editingQueueRef.current
        editingQueueRef.current = null
        if (editing && editing.sid === sid) {
          const now = queueOf(useSessionsStore.getState().sessions.find((x) => x.id === sid) ?? {}).length
          const drained = Math.max(0, editing.length - now)
          useSessionsStore.getState().insertQueuedMessage(sid, editing.index - drained, queued)
        } else {
          useSessionsStore.getState().enqueueMessage(sid, queued)
        }
      }
      return
    }
    editingQueueRef.current = null

    await sendMessage(
      text.trim(),
      images.length > 0 ? images : undefined,
      files.length > 0 ? files : undefined,
      undefined,
      context
    )
  }, [
    input,
    stagedImages,
    stagedFiles,
    sendMessage,
    isLoading,
    executeCommand,
    question,
    pendingPlan,
    chatRequest,
    permission,
    onPermission,
    activeSessionId,
    onQuestionAnswer,
    onPlanAnswer,
    takeAttachments
  ])

  /**
   * Take a queued message back into the composer to change it.
   *
   * It leaves the queue while you edit, so the drain cannot send the half-edited
   * version from under you, and sending it again puts it back in its old slot.
   * Anything already in the composer is kept, after the queued text, rather
   * than overwritten.
   */
  const editQueued = useCallback(
    (index: number): void => {
      const store = useSessionsStore.getState()
      const sid = store.activeSessionId
      const session = sid ? store.sessions.find((x) => x.id === sid) : undefined
      if (!sid || !session) return
      const queue = queueOf(session)
      const queued = queue[index]
      if (!queued) return
      store.removeQueuedMessage(sid, index)
      editingQueueRef.current = { sid, index, length: queue.length - 1 }
      setInput((prev) => (prev.trim() ? `${queued.text}\n\n${prev}` : queued.text))
      if (queued.images?.length) setStagedImages((prev) => [...queued.images!, ...prev])
      if (queued.files?.length) setStagedFiles((prev) => [...queued.files!, ...prev])
      requestAnimationFrame(() => {
        const editor = editorRef.current
        if (!editor) return
        editor.focus()
        const end = Number.MAX_SAFE_INTEGER
        editor.setSelectionRange(end, end)
      })
    },
    []
  )


  const handleStash = useCallback((): void => {
    if (hasStash) {
      setInput(stashRef.current)
      stashRef.current = ''
      setHasStash(false)
      requestAnimationFrame(() => editorRef.current?.focus())
    } else {
      if (!input.trim()) return
      stashRef.current = input
      setHasStash(true)
      setInput('')
    }
  }, [hasStash, input])

  /** Apply a pure edit to the field and restore the caret it asked for. */
  const applyEdit = useCallback((edit: Edit): void => {
    setInput(edit.text)
    requestAnimationFrame(() => {
      const ta = editorRef.current
      if (!ta) return
      ta.focus()
      ta.setSelectionRange(edit.selectionStart, edit.selectionEnd)
    })
  }, [])

  const handleKeyDown = (e: KeyboardEvent): void => {
    const sel = (): [number, number] => [
      editorRef.current?.selectionStart ?? input.length,
      editorRef.current?.selectionEnd ?? input.length
    ]

    // Markdown shortcuts. Cmd on macOS, Ctrl elsewhere; Alt+digit for headings
    // because Cmd+digit is taken by the OS.
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      const marker =
        e.key === 'b' ? 'bold' : e.key === 'i' ? 'italic' : e.key === 'e' ? 'code' : null
      if (marker) {
        e.preventDefault()
        applyEdit(toggleInlineMarker(input, ...sel(), marker))
        return
      }
      if (e.key === 'u') {
        e.preventDefault()
        applyEdit(insertLink(input, ...sel()))
        return
      }
    }
    if (e.altKey && !e.metaKey && !e.ctrlKey && /^[1-6]$/.test(e.key)) {
      e.preventDefault()
      applyEdit(toggleHeading(input, ...sel(), Number(e.key)))
      return
    }

    // Ctrl+Space (⌘Space too, where the OS leaves it alone) with the caret in
    // an @: everything it could name, before a letter is typed.
    if (e.code === 'Space' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && mentionQuery !== null) {
      e.preventDefault()
      setMentionEverything(true)
      return
    }

    // Ctrl+S to stash/restore draft
    if (e.key === 's' && e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault()
      handleStash()
      return
    }

    if (autocompleteVisible) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setAcSelectedIndex((i) => (i + 1) % acItems.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setAcSelectedIndex((i) => (i - 1 + acItems.length) % acItems.length)
        return
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault()
        handleAutocompleteSelect(acItems[acSelectedIndex])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setInput('')
        return
      }
    }
    if (mentionVisible) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setMentionSelectedIndex((i) => (i + 1) % mentionItems.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setMentionSelectedIndex((i) => (i - 1 + mentionItems.length) % mentionItems.length)
        return
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault()
        handleMentionSelect(mentionItems[mentionSelectedIndex])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        // Remove the @ trigger to dismiss
        const before = input.slice(0, mentionStart)
        const cursor = editorRef.current?.selectionStart ?? input.length
        const after = input.slice(cursor)
        setInput(before + after)
        return
      }
    }

    // Up and Down walk back through what this chat has already sent.
    //
    // Both autocompletes have already had the arrows — they returned above —
    // and a caret that is not on the first line (Up) or the last one (Down) is
    // moving between lines, which is the editor's business. Only when the key
    // has nowhere else to go does it mean "the message before this one".
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const direction = e.key === 'ArrowUp' ? 'up' : 'down'
      const editor = editorRef.current
      const from = editor?.selectionStart ?? input.length
      const to = editor?.selectionEnd ?? from
      if (!hasRoomToMove(input, from, to, direction)) {
        const next =
          direction === 'up'
            ? recallOlder(syncPromptHistory(historyRef.current, promptEntries()), input)
            : recallNewer(historyRef.current)
        if (next) {
          e.preventDefault()
          historyRef.current = next.history
          recalledRef.current = next.text
          setInput(next.text)
          requestAnimationFrame(() => {
            const ta = editorRef.current
            if (!ta) return
            ta.focus()
            const end = Number.MAX_SAFE_INTEGER
            ta.setSelectionRange(end, end)
          })
          return
        }
      }
    }

    // Shift+Enter breaks the line, and inside a list starts the next item.
    // Pressing it on an empty item drops the marker and leaves the list.
    //
    // It has to be claimed explicitly: left alone it falls through to
    // CodeMirror's defaultKeymap, which inserts a plain newline and knows
    // nothing about the list you were in.
    if (e.key === 'Enter' && e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      applyEdit(newlineInList(input, ...sel()))
      return
    }

    // Enter always sends. An open autocomplete takes it first, above.
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }


  const pickFiles = useCallback(async () => {
    setFileError(null)
    const paths = await window.api.dialog.pickFiles()
    if (!paths) return
    const staged = paths.map((filePath) => ({
      id: `pending-${filePath}`,
      name: basename(filePath) || filePath
    }))
    setPendingAttachments((prev) => [...prev, ...staged])
    for (const filePath of paths) {
      const clearOne = (): void =>
        setPendingAttachments((prev) => prev.filter((p) => p.id !== `pending-${filePath}`))
      try {
        const result = await window.api.claude.processFile(filePath)
        if (result.error) {
          setFileError(result.error)
          setTimeout(() => setFileError(null), 5000)
          continue
        }
        if (result.category === 'image' && result.base64 && result.mediaType) {
          const compressed = await compressImage(result.base64, result.mediaType)
          const savedPath = await window.api.claude.saveImage(compressed.base64, compressed.mediaType)
          const dataUrl = `data:${compressed.mediaType};base64,${compressed.base64}`
          setStagedImages((prev) => [...prev, { path: savedPath, mediaType: compressed.mediaType, dataUrl }])
        } else {
          setStagedFiles((prev) => [
            ...prev,
            { ...(result as FileAttachment), name: basename(filePath) || filePath }
          ])
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to attach file'
        setFileError(message)
        setTimeout(() => setFileError(null), 5000)
      } finally {
        clearOne()
      }
    }
  }, [])


  // Handle files dropped on chat area (dispatched from parent)
  useEffect(() => {
    const handler = (e: Event): void => {
      const file = (e as CustomEvent).detail as File
      processAttachedFile(file)
    }
    window.addEventListener('nyra:drop-file', handler)
    return () => window.removeEventListener('nyra:drop-file', handler)
  }, [processAttachedFile])


  return (
    <div className="relative py-3">
      {autocompleteVisible && (
        <SlashAutocomplete
          items={acItems}
          selectedIndex={acSelectedIndex}
          onSelect={handleAutocompleteSelect}
          onHover={setAcSelectedIndex}
        />
      )}
      {mentionVisible && (
        <AtMentionAutocomplete
          items={mentionItems}
          selectedIndex={mentionSelectedIndex}
          onSelect={handleMentionSelect}
          onHover={setMentionSelectedIndex}
          anchorLeft={mentionAnchorLeft}
        />
      )}
      {hasStash && (
        <div className="mb-2 rounded-lg border border-info/20 bg-info/10 px-3 py-2 text-[12px] text-info/80 flex items-center justify-between">
          <span>
            <span className="font-medium">Draft stashed</span>
            <span className="text-info ml-1">— Ctrl+S to restore</span>
          </span>
          <button
            onClick={() => { stashRef.current = ''; setHasStash(false) }}
            className="text-info hover:underline ml-2 shrink-0"
          >
            ×
          </button>
        </div>
      )}
      {activeLoop && (
        <div className="mb-2 rounded-lg border border-success/20 bg-success/10 px-3 py-2 text-[12px] text-success/80 flex items-center justify-between">
          <span className="truncate">
            <span className="font-medium">Loop active:</span>{' '}
            {activeLoop.prompt.slice(0, 40)}{activeLoop.prompt.length > 40 ? '…' : ''}{' '}
            <span className="text-success">
              every {activeLoop.intervalMs < 60_000 ? `${activeLoop.intervalMs / 1000}s` : activeLoop.intervalMs < 3_600_000 ? `${activeLoop.intervalMs / 60_000}m` : `${activeLoop.intervalMs / 3_600_000}h`}
              {' '}— run #{activeLoop.runCount}
              {activeLoop.skippedCount > 0 && ` (${activeLoop.skippedCount} skipped)`}
            </span>
          </span>
          <button
            onClick={() => { if (activeSessionId) useLoopsStore.getState().removeLoop(activeSessionId) }}
            className="ml-2 shrink-0 text-[11px] font-medium text-success transition-colors hover:underline"
          >
            Stop
          </button>
        </div>
      )}
      {/* A refused microphone or a broken download has to say so. Without
          this the button simply goes back to idle and the feature looks like
          it silently did nothing. */}
      {dictationError && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          <span className="truncate">Dictation: {dictationError}</span>
          <button
            onClick={() => useDictationStore.getState().setError(null)}
            aria-label="Dismiss"
            className="ml-2 rounded-at-4 px-1 text-danger transition-colors hover:bg-danger/10"
          >
            ×
          </button>
        </div>
      )}
      {queuedMessages.length > 0 && (
        // Docked to the top of the composer rather than floating above it as a
        // warning banner: these are the next things you will send, not problems.
        <div className="-mb-2 max-h-[min(25vh,160px)] overflow-y-auto rounded-t-lg border border-b-0 border-border bg-composer pb-4 pt-1 text-xs dark:border-composer">
          {queuedMessages.map((queued, i) => (
            <div key={i} className="group/q flex items-center gap-2 px-3 py-1.5">
              <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
              <QueuedPreview queued={queued} />
              {/* Only while a turn is live: with nothing running there is nothing
                  to steer, and the queue outlives the turn when a result errors. */}
              {isLoading && steerMessage && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={async () => {
                        const sid = useSessionsStore.getState().activeSessionId
                        if (!sid) return
                        // Dropped from the queue only once it is in, so a turn
                        // that ended first leaves the message where it was.
                        if (await steerMessage(queued)) {
                          useSessionsStore.getState().removeQueuedMessage(sid, i)
                        }
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
                    >
                      <Navigation className="size-3" />
                      Steer
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Send this into the running turn</TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => editQueued(i)}
                    aria-label="Edit queued message"
                    className="shrink-0 rounded-md p-1 text-muted-foreground opacity-0 transition-colors group-hover/q:opacity-100 hover:bg-accent/50 hover:text-foreground"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Edit</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => {
                      const sid = useSessionsStore.getState().activeSessionId
                      if (sid) useSessionsStore.getState().removeQueuedMessage(sid, i)
                    }}
                    aria-label="Remove from queue"
                    className="shrink-0 rounded-md p-1 text-muted-foreground opacity-0 transition-colors group-hover/q:opacity-100 hover:bg-accent/50 hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Remove from queue</TooltipContent>
              </Tooltip>
            </div>
          ))}
        </div>
      )}
      {fileError && (
        <div className="mb-2 rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-[12px] text-danger flex items-center justify-between">
          <span>{fileError}</span>
          <button onClick={() => setFileError(null)} className="ml-2 rounded-at-4 px-1 text-danger transition-colors hover:bg-danger/10">×</button>
        </div>
      )}
      {/* Inside the composer's own padded box rather than a sibling of it, so the
          two cannot drift apart when that padding changes. */}
      {activeSessionId && <NewChatEnvironment sessionId={activeSessionId} />}
      {activeSessionId && <DesktopStatus sessionId={activeSessionId} />}

      {/* Codex-shaped: the field on its own line, then a footer carrying what you
          set per turn — approvals on the left, model and effort on the right,
          attachments and commands behind the `+`. */}
      {/* Square across the top while the queue tray is docked above it: the tray
          has no bottom border and sits in this box's first 8px, so a rounded top
          edge here would curve away from the tray's straight one and read as two
          misaligned boxes rather than one. `rounded-b-lg` rather than adding
          `rounded-t-none`, so the corners are stated once either way. */}
      <div
        className={`composer-box max-h-[calc(100dvh-64px)] overflow-y-auto ${queuedMessages.length > 0 ? 'rounded-b-lg' : 'rounded-lg'} border border-border bg-composer shadow-panel transition-colors focus-within:border-border-strong dark:border-composer`}
        data-theme-token="composer"
      >
        {/* Inside the box, not docked above it: one border, and `focus-within`
            lights the question and the field together as the single control they
            are. A question outranks a plan — the two cannot both be live, but if
            they ever were, the question is the one that stops the turn. */}
        {/* Claude is waiting on this before it touches another app, so it goes
            where its own questions go. */}
        {/* A tool call waiting on a yes: the turn is parked on it, and the field
            below is its "no, because". */}
        {activeSessionId && permission && onPermission && (
          <PermissionDock
            sessionId={activeSessionId}
            permission={permission}
            count={permissionCount}
            text={input}
            onAllow={onPermission.allow}
            onDeny={onPermission.deny}
            onDenyWithNote={() => void handleSend()}
            onAllowAll={onPermission.allowAll}
            onAlwaysAllow={onPermission.alwaysAllow}
          />
        )}
        {activeSessionId && <DesktopAccessDock sessionId={activeSessionId} />}
        {/* The same for a key Claude needs: the turn waits on it, and the field
            has to be what a paste lands in, not the composer below. */}
        {activeSessionId && <SecretDock sessionId={activeSessionId} running={!!isLoading} />}
        {/* A chat Claude wants to start, and a project it wants to look at:
            both hold the turn, and the first one takes the composer's words
            as its "no, because". */}
        {activeSessionId && (
          <ChatRequestDock
            sessionId={activeSessionId}
            text={input}
            running={!!isLoading}
            onDeclined={() => setInput('')}
          />
        )}
        {activeSessionId && <StatusAccessDock sessionId={activeSessionId} running={!!isLoading} />}
        {/* A flow waiting on this conversation. Above the questions: it is the
            reason the conversation is happening. */}
        {activeSessionId && <FlowPauseDock sessionId={activeSessionId} />}
        {onDeferredAnswer && onDeferredKeep && (
          <div className="max-h-[min(44vh,380px)] overflow-y-auto">
            <DeferredTray
              questions={deferredQuestions}
              running={!!isLoading}
              onAnswer={onDeferredAnswer}
              onKeep={onDeferredKeep}
              onIgnoreAll={() => activeSessionId && ignoreQuestions(activeSessionId)}
            />
          </div>
        )}
        {question ? (
          <div className="max-h-[min(44vh,380px)] overflow-y-auto">
            <QuestionDock
              message={question}
              text={input}
              onSubmit={(answer) => {
                setInput('')
                useQuestionAnswerStore.getState().clear()
                const { images, files } = takeAttachments()
                onQuestionAnswer?.(question.tool_id, answer, images, files)
              }}
              onIgnore={() => activeSessionId && ignoreQuestions(activeSessionId)}
            />
          </div>
        ) : (
          pendingPlan && <PlanCard message={pendingPlan} onAnswer={onPlanAnswer} pinned />
        )}
        {!question && !pendingPlan && activeSessionId && resourceDock === 'status' && (
          <StatusDock sessionId={activeSessionId} />
        )}
        {!question && !pendingPlan && activeSessionId && resourceDock === 'mcp' && (
          <div className="mb-2 max-h-[min(42vh,360px)] overflow-y-auto border-b border-border/55 pb-2">
            <McpExplorer
              variant="composer"
              cwd={cwd}
              onClose={() => useResourceDockStore.getState().close(activeSessionId)}
            />
          </div>
        )}
        <AnnotationTray sessionId={activeSessionId} />
        <SideAnswerTray sessionId={activeSessionId} />
        <div className="max-h-[min(24vh,180px)] overflow-y-auto">
          <AttachmentStrip
            images={stagedImages}
            files={stagedFiles}
            pending={pendingAttachments}
            onRemoveImage={removeImage}
            onRemoveFile={removeFile}
          />
        </div>
        <MarkdownEditor
          ref={editorRef}
          value={input}
          onChange={(v) => {
            setInput(v)
            // The echo of a recall is not an edit. Anything else is, and an
            // edited prompt ends the walk: Up goes back to what you sent last
            // rather than continuing from wherever the walk had got to.
            if (v !== recalledRef.current) {
              recalledRef.current = null
              historyRef.current = endPromptRecall(historyRef.current)
            }
            // Typing answers *this* question in your own words, so it clears
            // that question's ticks and no others. The store no-ops once there
            // is nothing to record and nothing to clear.
            const qs = useQuestionAnswerStore.getState()
            if (qs.toolId) qs.setTyped(qs.page, v)
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            chatRequest || (permission && !permission.respondTo)
              ? 'Or tell Claude why not…'
              : question
              ? 'I want something else…'
              : pendingPlan
                ? 'Keep planning — what should change?'
                : isLoading
                  ? 'Type to queue next message…'
                  : `Message ${PROVIDER_LABEL[chatProvider]}…`
          }
          // What dictation has heard so far, drawn after the caret at
          // placeholder weight. It is a decoration, not document text: it
          // cannot be edited or sent, and the finished transcript replaces it
          // through the ordinary prefill path once the model has seen the
          // whole recording.
          ghost={
            dictationPhase === 'recording' || dictationPhase === 'transcribing'
              ? dictationInterim
              : ''
          }
          ghostSettling={dictationPhase === 'transcribing'}
        />
        <ComposerBar
          isLoading={isLoading}
          canSend={!!input.trim() || stagedImages.length > 0 || stagedFiles.length > 0 || annotationCount > 0 || keptSideCount > 0}
          onPickFiles={pickFiles}
          onInsert={insertCommand}
          onSend={handleSend}
          onStop={onStop}
        />
      </div>
    </div>
  )
}

/** How many thumbnails a one-line row can carry before it stops being a row. */
const QUEUE_THUMBS = 3

/**
 * A queued message's own row: its pictures, then whatever text is left.
 *
 * See `queuePreview` for why the text alone was not enough.
 */
function QueuedPreview({ queued }: { queued: QueuedMessage }): React.JSX.Element {
  const { text, images } = useMemo(() => queuePreview(queued), [queued])
  const shown = images.slice(0, QUEUE_THUMBS)
  const rest = images.length - shown.length

  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      {shown.map((image, i) => (
        <QueuedThumb key={image.dataUrl ?? image.path ?? i} image={image} />
      ))}
      {rest > 0 && <span className="shrink-0 text-c-xs text-muted-foreground">+{rest}</span>}
      {queued.files?.map((file) => (
        <span
          key={file.id}
          title={file.path}
          className="shrink-0 rounded-sm bg-accent px-1.5 py-px text-c-xs text-muted-foreground"
        >
          {file.name}
        </span>
      ))}
      {/* Only where there is something left to say. An image on its own is a
          queued message with no text, and an empty span should not take a gap. */}
      {text && (
        <span className="min-w-0 flex-1 truncate text-foreground/80">
          {previewParts(text).map((part, i) =>
            part.kind === 'text' ? (
              <React.Fragment key={i}>{part.text}</React.Fragment>
            ) : (
              <span key={i} className="nyra-attach-chip" title={part.target}>
                <span
                  aria-hidden
                  className={`nyra-attach-chip-icon nyra-attach-chip-icon-${part.kind.toLowerCase()}`}
                />
                {mentionLabel(part.target)}
              </span>
            )
          )}
        </span>
      )}
    </span>
  )
}

/** One thumbnail. A staged attachment is already decoded; a path written into
 *  the message has to be read, through the same cache the transcript uses. */
function QueuedThumb({ image }: { image: QueuedImage }): React.JSX.Element | null {
  const [entry, setEntry] = useState(() =>
    image.dataUrl ? { status: 'ready' as const, dataUrl: image.dataUrl } : image.path ? cachedImage(image.path) : undefined
  )

  useEffect(() => {
    if (image.dataUrl || !image.path || entry) return
    let live = true
    void loadImage(image.path).then((next) => {
      if (live) setEntry(next)
    })
    return () => {
      live = false
    }
  }, [image.dataUrl, image.path, entry])

  if (entry?.status !== 'ready') return null
  return (
    <ZoomableImage
      src={entry.dataUrl}
      title={image.path}
      className="size-5 rounded-sm object-cover ring-1 ring-border/60"
      wrapperClassName="shrink-0"
    />
  )
}

/**
 * Run `/flow …` and say what went wrong in the chat when it could not start.
 * The run itself shows up through the bridge: card, side panel, summary.
 */
async function startFlowFromComposer(text: string, sid: string, cwd: string): Promise<void> {
  const note = (body: string): void =>
    useSessionsStore.getState().addMessage(sid, { id: newMessageId(), role: 'assistant', text: body })
  const flows = (await window.api.workflow.list()).filter((f) => !f.isTemplate)
  const command = parseFlowCommand(text, flows)
  if (!command) return
  const names = flows.map((f) => f.name).join(', ')
  if (command.kind === 'empty') {
    note(flows.length ? `Name the flow to run: ${names}.` : 'There are no flows yet. Make one in the Flows view.')
    return
  }
  if (command.kind === 'unknown') {
    note(flows.length ? `No flow called "${command.name}". Your flows: ${names}.` : 'There are no flows yet.')
    return
  }
  if (command.missing.length > 0) {
    const example = command.missing.map((k) => `${k}=…`).join(' ')
    note(`${command.flow.name} needs ${command.missing.join(', ')}: \`/flow ${command.flow.name} ${example}\``)
    return
  }
  const result = await window.api.workflow.start(command.flow.id, cwd, command.inputs, sid)
  if (result.error) note(`${command.flow.name} did not start: ${result.error}`)
}
