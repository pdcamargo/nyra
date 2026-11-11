# Commands as Nyra's API

The command registry (`src/renderer/src/commands/registry.ts`) is the one way to
ask Nyra to do something. The palette, the keyboard, Settings › Shortcuts and
the agent-facing `nyra_ui` tool all read it, and a command registered at
runtime reaches every one of them. New features land as commands; extensions
will later register theirs the same way.

Both providers reach it: Codex chats get the same `nyra-app` MCP server and the
same system prompt builder as Claude chats. Nothing here may depend on Claude
Code hooks or mods.

## The contract

- **Id.** Built-ins are typed by the `CommandId` union. Anything registered at
  runtime is a plain string and must not collide; extensions use
  `ext.<name>.<action>`. A taken id is refused, never replaced.
- **Arguments.** `args: { name: { type, description, optional?, values? } }`,
  with types `string`, `number`, `boolean`. Unknown names, missing required
  ones, wrong types and values outside `values` are refused with a message
  naming the fix. Optional targets fall back to what is on screen.
- **Argument names.** A target is named by its noun and holds an id: `chat`,
  `project`, `workspace`, `subagent`, `tab`, `terminal`, `flow`, `run`.
  Values are named by what they are: `path` (absolute unless the description
  says otherwise), `url`, `line`, `text`, `name`.
- **Results.** Whatever `run` returns goes back to the caller (`result` on the
  outcome, pretty-printed in `nyra_ui`). Return ids of things created, data for
  queries; return nothing for plain UI moves.
- **Keys and palette.** A command with a required argument is reachable only
  by an agent or by code: it is left out of the palette, the binding map and
  the Shortcuts table.
- **Agents.** `agent: false` keeps a command out of an agent's reach entirely.
  `guard(ctx)` refuses one call — typically `ctx.caller === 'agent'` acting on
  `ctx.chatId`, its own chat, for anything that disposes or respawns the CLI.
  `ctx.chatId` is the calling chat, not the one on screen.
- **Toggles.** Keep `setState`/`isOn` so `on: true` can never close something.

## Prerequisites still open

1. **Chat logic lives in components.** Stop, steer, edit and resend,
   regenerate, version switching, loop start/stop and "fix this" are closures
   in `Chat.tsx` / `ChatInput.tsx` that act on the active chat. Each needs to
   move into a lib or store function that takes a chat id before it can be a
   command.
2. **Slash commands are a second registry.** `data/commands.ts` plus the
   intercept chain and `executeCommand` switch in `ChatInput.tsx`. Fold them in
   as commands with a `slash` name. Known bugs on the way: bare `/rename`
   reaches the CLI because the known-name check runs first; the `+` menu hides
   Commands on Codex though most of them work there; the loop banner's Stop
   skips the "Loop stopped." note.
3. **Side-panel tabs have no addressable id.** `nyra_ui state` lists tabs as
   `{kind, title}`; tab commands need the tab key, active and preview flags.
4. **`flow.*` commands talk to the canvas through window events.** They work,
   but the canvas should register them while mounted instead.
5. **`nyra_ui` waits 3 s for the renderer.** Fine for UI moves; a command that
   returns slow work (a run, an export) needs a longer deadline or its own op.
6. **Catalogue size.** `nyra_ui commands` will grow from ~80 to several hundred
   entries. Add a `query`/`group` filter before it does.
7. **Shortcut overrides for unregistered ids are now kept**, so a command that
   registers after hydration keeps its binding. They are inert until it exists.

## Inventory

Everything the four sweeps found that a command should do, by area. `NEW` is
something with no UI today. Agent column: blank is allowed, `no` is
`agent: false`, `guard` means allowed except on the caller's own chat or
without the user's say-so.

### Already commands, missing a target

- [x] `app.settings` — `tab`
- [x] `panel.right.browser` — `url`
- [x] `panel.right.file` — `path`
- [x] `panel.right.changes` — `path` (focus)
- [x] `panel.right.subagents` — `subagent`
- [x] `session.fork.local`, `session.fork.worktree` — `chat`; return the new chat (still `no` for agents: they switch the user's view)
- [x] `chat.side` — `question`
- [ ] `panel.right.changes` — `scope` (worktree / branch base / since sha)
- [ ] `session.fork.*` — fork point (`latest` / `reply` / `before` + message id)
- [ ] `chat.planMode` — `chat`, plus `setState`/`isOn`
- [ ] `session.abort` — `chat`; match the real Stop (`handleStopTurn`), which also cancels Setup, background agents and queued permission prompts
- [ ] `session.copy`, `session.clear` — `chat`; `session.copy` returns the text
- [ ] `session.pr.open` — `url`
- [ ] `browser.deviceMode` — `tab`, `setState`/`isOn`
- [ ] `project.moveToWorkspace` — `project`, `workspace` (headless instead of the dialog)
- [ ] `project.add` — `path` (guard: adding a folder needs the user)
- [ ] `workspace.edit`, `app.login` — `workspace`
- [ ] `view.archived` — `project`
- [ ] `search.inSession` — `query`, next / prev / close
- [ ] `chat.run` — split into `run.start` / `run.stop` / `run.restart`
- [ ] `flow.stop` — `run`, not only the canvas run

### Chats

- [ ] `session.open` — `chat` · agent: no (switches view)
- [ ] `session.rename` — `chat`, `name`
- [ ] `session.pin` — `chat`, toggle
- [ ] `session.pinned.reorder` — ordered ids
- [ ] `session.archive` — `chat` · guard (own chat; confirm a running one)
- [ ] `session.unarchive` — `chat`
- [ ] `session.delete` — `chat` · no
- [ ] `session.info` — `chat` → folder, branch, worktree, PRs, fork and spawn parents
- [ ] `session.restart` — `chat` · guard
- [ ] `session.moveToProject` — `chat`, `project` · NEW (store action has no UI)
- [ ] `session.markRead` / `session.markUnread` — `chat` · NEW
- [ ] `session.nextNeedingAttention` · NEW · no
- [ ] `session.newRecent` — new chat with no project · no
- [ ] `session.env.local` / `session.env.worktree` / `session.env.branch` — before the first message
- [ ] `session.worktree.restore`, `session.worktree.merge` (guard), `session.worktree.remove` (no), `session.worktree.reveal` (NEW)

### Turns and messages

- [ ] `chat.send` — `chat`, `text`, attachments → sent or queued · guard (never own chat) · NEW; `nyra_chat` has no send today
- [ ] `chat.queue.list` / `chat.queue.remove` / `chat.queue.steer` (guard)
- [ ] `chat.compact` — guard
- [ ] `chat.context` (Claude only), `chat.contextUsage` → tokens, window, percent
- [ ] `chat.recap.summarise` / `chat.recap.dismiss`
- [ ] `chat.scrollTo` — message id; `chat.scrollToBottom`
- [ ] `chat.retry` · NEW (error rows are inert)
- [ ] `chat.goal` — `text` (Claude only)
- [ ] `chat.setModel`, `chat.setEffort`, `chat.resetModel` — guard (respawns); a cross-provider switch must say it hands off
- [ ] `chat.listModels`, `chat.settings.get`
- [ ] `chat.copyBlocks`, `chat.mcp.show`, `chat.status.show`, `chat.help`
- [ ] `message.copy` → text
- [ ] `message.editAndResend`, `message.regenerate`, `message.version.show` — guard (dispose); `restoreFiles` Claude only
- [ ] `message.version.restoreFiles` — no
- [ ] `message.fork` — message id, `before`/`reply`, local/worktree; an `open: false` variant is agent-safe
- [ ] `message.comment`, `annotation.edit/remove/clear/jump`
- [ ] `message.ask` — side question on a selection
- [ ] `message.openAttachment`, `message.context.open`
- [ ] `tool.fixThis` / `tool.explainError` — `chat`, tool id · guard
- [ ] `loop.start` (guard) / `loop.stop` / `loop.status` — `chat`
- [ ] `side.ask` → answer, `side.keep` / `side.close`
- [ ] Never commands, answered only by the user: plan approve / keep planning, question answers, deferred answers, permission allow/deny, flow review continue, chat-request / status-access / desktop-access / secret docks

### Composer

- [ ] `composer.insert` — `chat`, `text`, append/replace · guard (append only)
- [ ] `composer.attachPath` — `chat`, paths → staged list
- [ ] `composer.mention.insert`, `composer.insertCommand`
- [ ] `composer.history.prev/next`, `composer.stash.discard` — reference-only, for conflict detection

### Projects

- [ ] `project.newChat` — `project` → chat · no
- [ ] `project.collapse`, `project.showAllChats` — toggles; `project.collapseAll` / `expandAll` · NEW
- [ ] `project.sort.set` — `project`, key, reverse; `project.sort.applyToAll`, `project.sort.reset`
- [ ] `project.settings.open`, `project.archived.open`
- [ ] `project.rename`, `project.setIcon`, `project.setColor`, `project.setWash`, `project.setRail`
- [ ] `project.setPath` — guard
- [ ] `project.worktree.new` — `project`, `branch` → chat, path · guard
- [ ] `project.remove` — no (kills terminals, no undo)
- [ ] `project.reorder` — ordered ids; `project.reorder.open`
- [ ] `project.reveal` · NEW
- [ ] `project.folder.link` / `project.folder.editNote` — no (the note is injected into every chat); `project.folder.unlink`
- [ ] `project.scripts.set` — no (shell that runs unattended)
- [ ] `project.statusAccess.revoke`

### Workspaces and accounts

- [ ] `workspace.switch` — `workspace` (by id, not slot)
- [ ] `workspace.rename`, `workspace.setImage`
- [ ] `workspace.setShareDefault` — no
- [ ] `workspace.create` (headless), `workspace.delete` — no
- [ ] `workspace.reorder`, `workspace.list` · NEW
- [ ] `login.cancel`, `codex.login`, `codex.logout` — no
- [ ] `usage.open`, `app.usage` → limits and context fill · NEW

### Side panel tabs

- [ ] `panel.tab.list` → key, kind, title, active, preview, url · NEW
- [ ] `panel.tab.select`, `panel.tab.close`, `panel.tab.move`, `panel.tab.pin` — `tab`
- [ ] `panel.tab.next` / `prev` / `closeOthers` / `closeAll` · NEW
- [ ] `panel.right.plan`, `panel.right.chatRequest`, `panel.right.flowRun`, `panel.right.design`, `panel.right.designSystem`, `panel.right.questionnaire` — with their ids
- [ ] `panel.resize` — replaces the `resize` op

### Files

- [ ] `file.open` — `path`, `pin`, `line` (replaces the `open_file` op; `line` is NEW: Monaco has no reveal today)
- [ ] `file.openChanged` — git-relative path
- [ ] `file.openWith`, `file.listEditors`, `file.reveal`
- [ ] `file.addToChat` — no (writes the user's draft)
- [ ] `file.copyRelativePath` / `file.copyAbsolutePath`
- [ ] `file.tree.toggleDir`, `expandDirs`, `revealDir`, `revealActive` (NEW), `width`, `refresh`, `collapseAll`, `toggleRoot`, `filter` — several need tree state lifted out of `FileTree`
- [ ] `file.find`, `file.goToLine`, `file.markdown.togglePreview`, `file.reload`, `file.openInDesign` · NEW
- [ ] `folder.locate`; `folder.note.edit` and `folder.unlink` — no

### Changes

- [ ] `changes.scope.set`, `changes.file.toggle`, `changes.file.focus`
- [ ] `changes.view.layout`, `changes.view.wrap`, `changes.view.ignoreWhitespace`
- [ ] `changes.list` → files with counts; `changes.file.diff` → patch · NEW
- [ ] `changes.stage` / `unstage`, `changes.discard` / `revertHunk` (no), `changes.commit`, `changes.pr.create` · NEW
- [ ] `changes.comment.add` · NEW — `PatchView` already threads line anchors (roadmap: diff line comments)

### Browser pane

Agents already drive pages through `nyra-browser`; these are for keys, the
palette and extensions.

- [ ] `browser.navigate`, `back`, `forward`, `reload`, `stop`, `hardReload` — `tab`
- [ ] `browser.device.set` / `rotate` / `size`, `browser.zoom`
- [ ] `browser.tab.select` / `close`
- [ ] `browser.preview.hide` / `show` / `expand`
- [ ] `browser.screenshot` (API exists, no UI), `browser.devtools`, `browser.focusAddressBar`, `browser.copyUrl`, `browser.openExternal`, `browser.releaseControl` · NEW
- [ ] `browser.installChromium` — no (182 MB download)

### Terminal, processes, Run

- [ ] `terminal.new` → id, `terminal.select`, `terminal.close` (no), `terminal.list` · NEW
- [ ] `terminal.rename`, `split`, `clear`, `kill`, `next`/`prev`, `reorder` · NEW
- [ ] `terminal.read` → scrollback · NEW (may hold secrets)
- [ ] `terminal.sendText` — no (shell outside the agent's permission checks)
- [ ] `terminal.showProcesses`, `process.kill` (guard), `processes.clear` (API exists, no UI)
- [ ] `run.start`, `run.stop` / `run.restart` (guard), `run.showTerminal`, `run.status` · NEW
- [ ] `run.setCommand` — no
- [ ] `setup.retry` / `dismiss` / `cancel`

### Pinned Summary

- [ ] `summary.refresh`
- [ ] `port.open` — port → browser tab
- [ ] `pr.open` — `url`; `artifact.open` — `url`
- [ ] `env.copyCwd`, `env.revealCwd`, `env.terminalHere`, `env.copyBranch`, `attachment.open` · NEW (rows are display-only)

### Subagents

- [ ] `subagents.list` · NEW
- [ ] `subagent.stop` — guard · NEW (no per-agent stop exists)

### Library views

- [ ] Skills: `skill.new`, `skill.open`, `skill.edit`, `skill.save`, `skill.import` (path), `skill.export`, `skill.delete` (no), `skill.use` (no), `skill.restoreBundled`, `skills.list`
- [ ] `skill.installFromCommand`, `plugins.installFromCommand` — no (run arbitrary commands)
- [ ] Commands: `slashCommand.open`, `openFile`, `use` (no), `delete` (no), `new` (NEW), `slashCommands.list`
- [ ] Memory: `memory.open`, `memory.openFile`, `memory.delete` (no), `memory.edit` (NEW: `memory.write` has no caller), `memory.list`
- [ ] Plugins: `view.plugins` `tab`, `plugins.search` / `sort` / `refresh`, `plugin.details`, `plugin.update`, `marketplace.update`; `plugin.install` / `enable` / `disable` / `uninstall`, `marketplace.add` / `remove` — no
- [ ] Archived: `archived.search`
- [ ] `library.selectProject`
- [ ] `stats.get` → usage and cost · NEW

### Flows

- [ ] `flow.new` (project), `flow.fromTemplate`, `flow.templates`, `flow.open` (replaces the `open_flow` op), `flow.backToList`
- [ ] `flow.save`, `flow.rename`, `flow.duplicate`, `flow.moveToProject`, `flow.delete` (guard)
- [ ] `flow.import` / `flow.export` (path), `flow.marketplace.share` (no), `flow.marketplace.list` / `install` / `openRepo`
- [ ] `flow.start` — flow, cwd, inputs (one id for the canvas run and `nyra_flow start`); `flow.runIn`, `flow.abortAll`, `flow.startInChat` (`/flow`)
- [ ] `flow.zoomIn` / `zoomOut` / `fit`, `flow.lock`, `flow.node.delete`, `flow.addNode` with a `type`, `flow.inputs.add`
- [ ] `flow.trigger.add` / `toggle` / `test` (guard), `flow.trigger.remove`, `flow.trigger.token`
- [ ] `flow.history.replay`, `flow.history.delete` (no), `flow.metrics`

### Design

- [ ] `design.new` (from `nyra_design create`), `design.open`, `design.rename`, `design.forget` (guard), `design.reload`
- [ ] `design.selectArtboard` / `clearSelection`, `design.zoomIn` / `zoomOut` / `fit`, `design.pip.hide`
- [ ] `design.copyPng`; `design.exportPdf` (with `out`, no dialog), `design.exportPng` · NEW (back with `render`), `design.exportHtml` · NEW
- [ ] `design.upgrade` (replaces the op), `design.comment.add` / `resolve` / `reopen` / `reply` / `delete` (no), `design.comments.list`
- [ ] `design.referenceInChat`, `design.feedback`, `design.moveIntoSystem` — no (write the user's message)
- [ ] `designSystem.open` / `view` / `mode` / `openFile` / `comments` / `teachClaude` / `upgrade` / `forget` / `moveIntoRepo` (guard) / `reveal`
- [ ] `questionnaire.open` (replaces the op)
- [ ] Rename `design.system.new` or `designSystem.new` so the two do not read as one

### Settings and appearance

Toggles get `setState`/`isOn`; sliders and pickers take the value.

- [ ] Safe: `notifications`, `showChatMemory`, `showTasks`, `awayRecap` (+ minutes), `browserPip`, `worktreeByDefault`, `worktreeNameFromTitle`, `worktreeLimit`, `keepAwake` (+ display, AC only), `autoUpdate`, default `model` / `effort` / `planMode`, `autoCompact` (+ threshold)
- [ ] Appearance: fonts and weights, `uiFontSize` / `contentFontSize` (+ increase/decrease), `chatWidth`, `cornerRadius`, `sidebar.style`, `needsYouTray`, `dimOtherProjects`, `dimOpacity`, background remove / scope / effect / sliders / reset / focus
- [ ] Dictation: model, language, live transcript, vocabulary, cancel download
- [ ] `worktreeAutoDelete` — guard
- [ ] Closed to agents: `skipPermissions`, per-tool auto-approve, `appTools`, `browserTools`, `desktopTools`, `systemPrompt`, `claudeBinaryPath`, `settings.resetAll`, shortcut set/reset, `dictationDevice`, MCP enable, hooks save
- [ ] `permissions.resetAll` — only removes privilege
- [ ] `desktop.forgetApp`
- [ ] MCP: `mcp.open`, `mcp.inspect` → tools, `mcp.reconnect` (guard), `mcp.add` / `mcp.remove` · NEW
- [ ] `hooks.edit` — the hooks editor is mounted but nothing opens it
- [ ] `secrets.list` / `secrets.forget` · NEW, if wanted

### Themes

- [ ] `theme.assign` (id, mode), `theme.new`, `theme.edit` (id), `theme.duplicate`, `theme.flipMode`, `theme.resetToAuto`, `theme.save`, `theme.undo`, `theme.closeEditor`, `theme.eyedropper`, `themes.list`
- [ ] `theme.import` / `theme.export` (path), `theme.revealFolder`, `theme.delete` (no)

### App and window

- [ ] `window.maximize` (toggle); `window.minimize`, `window.close` — no
- [ ] `update.check` → version, `update.download`, `update.dismiss`, `update.retry`; `update.install` — no (restarts)
- [ ] `app.releaseNotes`, `app.whatsNew`, `app.version`
- [ ] `onboarding.checkCli`, `onboarding.reopen`; `onboarding.setCliPath`, `onboarding.complete` — no
- [ ] `worktrees.prune` · NEW
- [ ] `nyra_ui state` — add the active workspace, chat, project and main view

## Stays a dedicated tool

Not every agent action is a command. These stay as `nyra_*` tools or app ops
because they block for minutes on a consent prompt, stream, or return rich data
behind permission rules: `desktop.allow`, `secret.request`, `chat.start`,
`chat.list/status/read/projects`, `design.system` (digest), `design.render`,
`design.questionnaireAnswers`, `nyra_design ask/answers/list`, `nyra_flow
list/read/write/run/status/output/runs/continue`, and all of `nyra_agent`,
`nyra_secret`. `state`, `commands` and `layout` remain the cheap reads.

## Found along the way

- Fixed: the Summary's browser row toggled the side panel shut when it was
  already open.
- `nyra_flow`'s unknown-action error lists six of its twelve actions.
- `CommandInfo` and `CommandGroup` each name two different things (slash-command
  info and cmdk's group component).
