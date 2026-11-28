export type ReleaseNote = {
  version: string
  date: string
  notes: string[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: 'next',
    date: '',
    notes: []
  },
  {
    version: '1.1.10',
    date: '2026-11-28',
    notes: [
      "Projects can have a Setup script that runs in each new worktree before Claude starts, like npm install. Set it in Project settings, or commit a .nyra/scripts.json to the repo, which takes priority. $NYRA_ROOT_PATH points at the project's own folder, so setup can copy your .env. If setup fails, you can retry or start Claude anyway",
      "A Run button in the title bar starts the project's Run script in the chat's folder, so each worktree chat gets its own dev server. Its port shows up as a pill that opens in the browser, and the server keeps running when you close the terminal. The first time, Run offers the dev script from your package.json",
      'Tool approvals now show at the top of the composer instead of in a dialog, which could cut off its own buttons on a wide diff. An edit shows the first lines of its diff and how many lines it adds and removes, and Open full diff shows the rest in the side panel. To say no and explain why, type it in the composer and press Enter'
    ]
  },
  {
    version: '1.1.9',
    date: '2026-11-10',
    notes: [
      'A self-paced /loop no longer looks finished between rounds. The chat shows when the next round starts, like Next loop round in 4 min, and its sidebar row gets a timer with the time left. Projects and workspaces with a loop waiting show the timer too'
    ]
  },
  {
    version: '1.1.8',
    date: '2026-11-10',
    notes: [
      'New chats can start in a worktree by default. Turn it on in Settings › General › Worktrees and a new chat in a git project gets its own worktree instead of working in your checkout. Once Claude titles the chat, its branch is renamed to match, like nyra/fix-login-redirect',
      "Worktree chats now run Claude in the worktree Nyra made. They used to start a second one under the repo's .claude/worktrees, so the Changes tab and Merge showed nothing. You can remove the leftover folders with git worktree remove -f -f"
    ]
  },
  {
    version: '1.1.7',
    date: '2026-11-10',
    notes: [
      'Chats you start with a skill or slash command, like /qa-feedback with a link, now get a title from Claude. They used to keep the first 40 characters of what you typed as their name'
    ]
  },
  {
    version: '1.1.6',
    date: '2026-11-10',
    notes: [
      "Claude can start a new chat for you. It asks in the composer first, with the title, why it wants it, and the project, model, effort and plan mode it picked. You start it, decline, or send back a note. It can also see whether your other chats are running or waiting, but not what's in them. Seeing another project's chats needs your OK, once or always, which you can take back in Project settings",
      "In plan mode, the plan card shows up when Claude writes its plan. Claude used to say it couldn't show the plan, or ask for approval in the chat and stay stuck in plan mode",
      'Tables in file previews and in your messages no longer squeeze short columns down to one letter wide'
    ]
  },
  {
    version: '1.1.5',
    date: '2026-11-03',
    notes: [
      'A project can link more folders than its main one, in Project settings → Folders. Each can carry a note telling Claude what the folder is and what it may do there. Chats still start in the main folder. The Files tab, quick open and @ mentions search all of them',
      "Claude can read claude.ai artifact links you paste into a chat. Claude Code's Artifact tools used to be off in every Nyra chat"
    ]
  },
  {
    version: '1.1.4',
    date: '2026-10-30',
    notes: [
      "Workspaces now get your skills, commands, agents, rules and CLAUDE.md from Default. They used to have none of them. They're links, so an edit in Default reaches every workspace. A workspace's own with the same name wins. Turn it off per workspace in Edit workspace",
      'When Claude needs an API key, token or password, it asks for it in a masked field in the composer instead of the chat. Nyra writes it to the project\'s .env, or a private file for a command-line tool, and Claude only hears where it went',
      'Mermaid blocks in the chat are drawn as diagrams. Click one to open it full size, where you can zoom and pan. Images in the lightbox zoom and pan too',
      'An opened "Worked for" line now marks what it put back: a line runs down the left of the steps and ends at a Collapse button, so the reply below stands apart. Closed, it has a rule under it'
    ]
  },
  {
    version: '1.1.3',
    date: '2026-10-28',
    notes: [
      'A finished turn folds its commands and the notes between them into one "Worked for 3m 38s" line above the reply. Click it to see the steps. Plans, questions and errors stay in view',
      'Chats can have a background image, with a separate one for dark mode if you like. Set it in Settings → Appearance → Background, with brightness, blur, opacity, a fade at the bottom and an optional dither. Show it on new chats only or on every chat',
      'The new chat button on a project in the sidebar takes a click anywhere on it. When the project had chats running or waiting, or pull requests, parts of it did nothing'
    ]
  },
  {
    version: '1.1.2',
    date: '2026-10-26',
    notes: [
      'A chat whose agents are still working in the background keeps its spinner and elapsed time in the sidebar. It used to look finished the moment Claude handed the work off',
      'Status icons in the sidebar sit centred on the project\'s line, in front of it, in every style'
    ]
  },
  {
    version: '1.1.1',
    date: '2026-10-23',
    notes: [
      'Projects in the sidebar are easier to tell apart. Pick a style in Settings → Appearance → Sidebar: Headings puts a rule between projects, Cards boxes an open one, and Spine gives each project a tile and a line in its colour. A project with no colour gets one',
      'While a chat is open, the other projects fade so you can see which one you are in. Their spinners and waiting chips stay at full strength. Turn it off in the same place',
      'A chat waiting on you is now amber and says what it is waiting on: Allow Bash, Question or Plan. It used to be the same blue as unread',
      'A running chat shows its spinner left of the title and how long the turn has been going on the right',
      'Each project header counts its running and waiting chats and its open and merged pull requests, including chats under Show more',
      'A Needs you tray above Pinned gathers every chat waiting on you from every project, including collapsed ones. It can be turned off',
      "A project's chats are now sorted by last activity unless you pick another order. A chosen order still tints the sort button, which now only shows on hover",
      'Reorder your projects from the new button beside Projects: drag a project by its handle, or focus the handle and use the arrow keys',
      'Wrapping long lines in a code block is now remembered, and applies to every code block',
      "A code block's header, with Copy and Wrap, stays at the top of the chat while you scroll through a long block",
      'Choose how faded the other projects get, from 30% to 90%, under Dim other projects',
      "Turning off the task checklist now hides all of it: Claude's to-do tool lines in the transcript and the checklist line in the away recap too",
      'Shader code is highlighted: HLSL, GLSL, WGSL, ShaderLab and Godot shaders in the chat, and HLSL, GLSL and WGSL files in the file preview. Fences labelled frag, vert, fx, opengl, naga or metal work too',
      'Tables in a markdown file preview are drawn as tables',
      'Press Ctrl+Space right after an @ to see everything you can mention before typing anything: agents, and the top of the project to browse into',
      "A new workspace can use the Claude or Codex sign-in of one you already have, instead of signing in again. The two share one login, so it stays signed in in both. Sharing Codex also shares its Codex chats and settings. A workspace whose sign-in others use can't be deleted until they are"
    ]
  },
  {
    version: '1.1.0',
    date: '2026-10-23',
    notes: [
      'Chats can now run on Codex as well as Claude. Pick a Codex model in the composer to move a chat to Codex, and a Claude model to move it back. Each workspace has its own Codex account beside its Claude one',
      'Moving a long chat to the other CLI hands over a summary written by the one that was answering, plus the last exchange word for word. The composer shows what your next message will carry before you send it',
      'Claude and Codex can hand work to each other. Either one can start the other, wait for it and pass back its answer. The agent shows in the chat as a row with its own steps, and its approval prompts come to you',
      'An agent started this way can be given a model and effort, and the Subagents panel shows the CLI, model and effort each one got',
      "Codex chats can use your Claude skills and commands. Type /name to run one. The Skills page now lists Codex's own skills too",
      'Codex asks for approval in the same permission dialog as Claude',
      'Side questions, Edit, Regenerate and versions work in Codex chats, Codex rate limits show in the usage menu, and flow prompt steps can run on Codex',
      "A flow can now stop at a chat step and wait in the chat that started it. It carries on with what the conversation settled on: Claude's final version, its last reply, or yours",
      'A flow started from a chat shows there: a card in the chat, a tab in the side panel, a Flows section in the Pinned Summary, and a bar above the composer while it waits on you. Type /flow to start one',
      'Ignore now drops every open question and gives you the composer back. The questions tray has Ignore all',
      'Added a setting to hide the task checklist',
      'The prompt timeline moved to the left edge of the chat, clear of the Pinned Summary',
      'The sidebar shows a chat as busy while it waits on subagents or a flow',
      'Fixed diffs in permission dialogs and tool cards showing up blank',
      'Fixed messages sent into a chat while the Flows view was open getting lost',
      "Fixed a first message with no text blanking the chat's title"
    ]
  },
  {
    version: '1.0.0',
    date: '2026-10-21',
    notes: [
      'Replies now appear word by word as Claude writes them, and a chat starts its process as soon as you open it, so the first reply comes sooner',
      'Added Regenerate to a reply, between Copy and Fork. The reply it replaces is kept as a version, and Edit does the same with your message instead of deleting everything after it. Switch between versions with the ‹ 1 / 2 › arrows',
      'Regenerate, Edit and versions can put back the files a turn changed. Nyra keeps a copy of anything it overwrites and tells you where it is',
      'Added side questions. Select text and press Ask, or type /btw, to ask about the chat in a sheet beside it while Claude keeps working. Side questions never change files or the chat itself',
      'Added a timeline on the right edge of a chat with a mark for each of your messages. Hover one to see the message and the files it changed, and click to jump there. Press ⌘⇧J to list them all',
      'Claude can now ask you a question without stopping. It says what it is going with and carries on, and your answer reaches it while it works',
      'Compacting a chat now shows as a divider with how long it took',
      "The Pinned Summary folds long lists of pull requests and lists the artifacts and docs a chat published on claude.ai",
      'Fixed a chat losing its conversation when Nyra quit in the middle of a long turn',
      "Fixed subagents still running in the background being marked as interrupted when Claude's turn ended"
    ]
  },
  {
    version: '0.9.3',
    date: '2026-10-11',
    notes: [
      'Claude can now draw a screen in another state as a variant of an existing panel, writing down only what changed. An extra state takes a few lines instead of a full copy, and changing the original changes every state with it',
      'Upgrading a design to the new format turns panels that were near-copies of another into variants. The design looks exactly the same and the file gets smaller. On one large project the design files shrank by half',
      "Older versions of Nyra can't open an upgraded design, so update Nyra on every computer before upgrading a project you share"
    ]
  },
  {
    version: '0.9.2',
    date: '2026-10-10',
    notes: [
      'Fixed zooming in and out of a design with many panels stuttering. While you zoom, each panel shows a slightly softer picture of itself, and the sharp panel comes back when you stop',
      'Panels too small to read are now drawn as pictures, so a design zoomed out to show two dozen panels no longer slows the canvas down'
    ]
  },
  {
    version: '0.9.1',
    date: '2026-10-09',
    notes: [
      'When Claude saves a design, Nyra now redraws only the panels that changed, and panning and zooming no longer slow down as the design grows',
      'Zooming out on a design with many panels now fills them in a few at a time instead of freezing the window',
      "Fixed the design preview over the chat slowing all of Nyra down when many of a design's panels had changed"
    ]
  },
  {
    version: '0.9.0',
    date: '2026-10-09',
    notes: [
      'Added themes. Settings → Appearance now has one theme for light mode and one for dark mode, with Cyberpunk, Nord, Solarized, Rosé Pine and Tokyo Night built in. Arrowing through the list shows each theme on the whole window before you pick it',
      'Added a theme editor. Customize or New theme opens it beside the window, and the window changes as you edit. Click any part of Nyra to edit its colour, or hold ⌥ to see the theme as it was. Nothing is kept until you press Save',
      'Themes are files in ~/.nyra/themes, so you can share one by sending it, and add one with Import',
      'Added Corners to Settings → Appearance, to make everything in Nyra squarer or rounder',
      'Fixed a message you typed but did not send showing up in the next chat you opened. Each chat now keeps its own unsent message'
    ]
  },
  {
    version: '0.8.4',
    date: '2026-10-09',
    notes: [
      'Added a setting to keep your computer awake while Claude works, in the new Settings → System. It is off by default, only holds while a chat is replying or a monitor, background task or flow is still running, and shows Awake in the title bar while it does',
      'Settings → System also lists what macOS or Windows lets Nyra do (Accessibility, Screen Recording, the microphone and notifications), what each is for, and a button to allow it',
      'Fixed a chat whose folder was deleted spinning forever. It now says the folder is gone'
    ]
  },
  {
    version: '0.8.3',
    date: '2026-10-08',
    notes: [
      "Settings in a project's menu replaces Rename and Change folder, and can also give the project one of 16 icons and a colour",
      'Fixed the chat jumping while you scroll up, sometimes all the way to the top of the conversation',
      'Expanded tool calls and checklists stay expanded when you scroll away and back'
    ]
  },
  {
    version: '0.8.2',
    date: '2026-10-06',
    notes: [
      'Added comments on chat messages. Select text in any message, choose Comment, and your comments go out with the next message you send',
      'The sidebar now remembers Show more for each project after a reload',
      'Fixed two running chats sorted by last activity swapping places on every tool call',
      "The Subagents tab now shows each subagent's cat"
    ]
  },
  {
    version: '0.8.1',
    date: '2026-10-04',
    notes: [
      'Fixed a design opened at one panel jumping back to it while you pan around',
      'Fixed Copy as PNG on a design sometimes doing nothing',
      'Subagents in the summary are now listed newest first, so the running ones are at the top'
    ]
  },
  {
    version: '0.8.0',
    date: '2026-10-03',
    notes: [
      "Added design systems. Ask Claude for one and it asks a few questions, then builds the tokens, components and screens in a folder in your repo or in Nyra's own folder",
      'A design system opens as an overview, with pages for its colours and type and one page per component, pattern or screen showing its props, usage and where it is used',
      'Claude asks its questions in a form in the side panel that saves as you go, with previews for colours, type sizes, density and corner radius, and room for a logo and reference files',
      'Choosing Explore options on a question gets you two or three drawn directions to pick from',
      'Right-click a design to give feedback on it, or pin a comment to one element. When Claude acts on a comment it replies on the pin, and you can answer back',
      'If a project already has a design system, Claude tells you before starting another one',
      'Nyra now finds the design systems and designs committed to your projects when it starts, and lists them in the summary and the command palette',
      'Design files no longer have a size limit. Files made by older versions still open, with a button to upgrade them',
      'Added Create a design system to the command palette'
    ]
  },
  {
    version: '0.7.3',
    date: '2026-10-02',
    notes: [
      'Each subagent now gets its own cat, and it is the same cat in the chat and in the summary',
      'Added Fork into local and Fork into new worktree, from a reply, from your own message, or with /fork',
      'Queued messages get a pencil, so you can edit one before it sends',
      'Fixed attachments staying in the composer after you answered a question or a plan',
      'Fixed designs made from a chat in the background being filed under the wrong project',
      'Fixed a design chip sometimes opening a different design'
    ]
  },
  {
    version: '0.7.2',
    date: '2026-10-01',
    notes: [
      "Added sorting for a project's chats by created date, last activity, status, pull request or name, and you can apply one sort to the whole workspace",
      'Running chats show a spinner in the sidebar, in the same slot as the PR icon and pin',
      'Fixed images at Windows paths not showing in chat',
      'Fixed memories saved on Windows not showing as a memory chip in chat'
    ]
  },
  {
    version: '0.7.1',
    date: '2026-09-30',
    notes: [
      'Added PDF export for designs, one page per artboard, in the order you choose',
      "The chat's miniature shows a design live while Claude edits it",
      'Clicking a notification now opens the chat that sent it',
      'The workspace rail marks workspaces with a running or unread chat',
      "Fixed on/off options, borders and gradients not applying in Claude's designs"
    ]
  },
  {
    version: '0.7.0',
    date: '2026-09-30',
    notes: [
      'Added workspaces, each signed in to its own Claude account, so Work and Personal can run chats side by side',
      "Switch workspaces from the rail on the sidebar's left edge, and move a project to another with Move to workspace",
      'Deleting a workspace moves its chats and memory into another one first',
      'Background commands and monitors now get their own line in the chat, which says when they finish, fail or stop',
      'Fixed tool calls Claude makes together not appearing after you approved the first one',
      'Fixed a running monitor disappearing from the composer and the summary, mostly on Windows',
      'Fixed the sign-in window showing no terminal',
      'Fixed leaving a project closing its terminals'
    ]
  },
  {
    version: '0.6.2',
    date: '2026-09-29',
    notes: [
      'New versions now appear as a card in the bottom-right corner, with an Update and restart button',
      'Nyra shows what changed the first time it opens after an update',
      'Turn on Settings → About → Update automatically to download updates in the background and install them when you quit',
      'Added Extra high effort, between High and Max',
      "Fixed commands turning red when their output only mentioned an error. A command that really failed now says why, like \"exit 1\"",
      'A chat waiting on a background command, monitor or subagent now says so, instead of looking finished',
      'When background work reports back and Claude picks up on its own, the chat now shows it working',
      'A long list of subagents in the summary now shows only the running ones, with Show more for the rest'
    ]
  },
  {
    version: '0.6.1',
    date: '2026-09-29',
    notes: [
      'Fixed the chat sliding right, into the summary card, when a Mac is zoomed in or out',
      'Fixed the port pill above the composer sometimes never appearing, or disappearing while its server was still running',
      'The port pill and Chat RAM now work on Windows',
      'Fixed images attached on Windows showing as struck-through file paths instead of chips'
    ]
  },
  {
    version: '0.6.0',
    date: '2026-09-29',
    notes: [
      'Claude can now read, click and type in other apps on your Mac or PC. Turn it on in Settings → General → Other apps',
      'Claude asks before it touches each app, and never touches password managers, Keychain, System Settings, terminals or Nyra itself',
      'Sending, deleting or buying anything waits for your yes, and Esc stops Claude from anywhere',
      'The preview over the chat now shows the last window Claude looked at in another app',
      'Fixed plans not opening as a plan card on Windows'
    ]
  },
  {
    version: '0.5.0',
    date: '2026-09-28',
    notes: [
      'Nyra now runs on Windows',
      'On Windows, projects inside WSL run Claude, git and the terminal in their own distro',
      'Stop now ends the turn without restarting Claude, so the next reply starts right away',
      'Fixed memories and chat titles not being found for projects whose path contains a dot'
    ]
  },
  {
    version: '0.4.2',
    date: '2026-09-26',
    notes: [
      'Opening a file expands the file tree to it and scrolls it into view',
      "Fixed markdown file previews so scrollbars stay pinned to the panel's edge",
      "Fixed the file preview reusing the last file's scroll position"
    ]
  },
  {
    version: '0.4.1',
    date: '2026-09-25',
    notes: [
      'Subagents now show a line in the chat as they start and finish',
      'Loading a skill now shows a status line instead of a raw tool label',
      'Deleting a memory now gets its own line, instead of a raw shell command',
      'Memory saves fold nearby file lookups into one expandable line',
      'Bash steps now show a description of what ran, not the raw command',
      'Tool call and memory lines are more compact, with no status dot',
      'Queued messages show attachments as name chips, not full file paths',
      "Copy and the timestamp now appear only on a turn's final reply"
    ]
  },
  {
    version: '0.4.0',
    date: '2026-09-25',
    notes: [
      'Fixed chat history getting wiped while a large one was loading',
      'Saving no longer stalls once your chat history grows large'
    ]
  },
  {
    version: '0.3.6',
    date: '2026-09-24',
    notes: [
      "Edited and forked messages keep Claude's memory instead of a pasted recap",
      'Large attachments no longer get resent and re-billed every turn',
      "Context meter now tracks your model's real limit, not a flat 1M-token guess",
      "Claude's replies now quote just the relevant part of long output",
      'Resuming a chat no longer triggers an unwanted re-title'
    ]
  },
  {
    version: '0.3.5',
    date: '2026-09-23',
    notes: [
      'Archive chats, browse plugins, and inspect MCP servers',
      'Fixed the model picker capped by a stale Claude CLI install',
      'Settings → Advanced lists every Claude CLI install Nyra finds, with versions',
      'Claude generates chat titles again, matching newer CLI versions',
      'Nyra checks MCP server status at launch, before any chat is open',
      '/status now opens a live session panel in the composer, instead of a chip',
      "Slash-command autocomplete shows each command's expected arguments",
      '"While you were away" has a Settings toggle and a minutes field, default 30',
      "Press Up or Down to recall a prompt you've already sent",
      'File preview now shows images and renders markdown, not just plain text',
      'Clicking a file opens a reusable preview tab; double-click keeps it open',
      'Turn on "Chat RAM" in Settings to see memory use in the Pinned Summary',
      'Rename a chat from its right-click menu',
      'Changes card: click a filename to open it, a separate button opens the diff',
      'The unread dot now waits until a running turn finishes'
    ]
  },
  {
    version: '0.3.4',
    date: '2026-09-23',
    notes: [
      'Model picker now lists every model your account is offered',
      'Fixed a stale model label that could overwrite the current one'
    ]
  },
  {
    version: '0.3.3',
    date: '2026-09-23',
    notes: [
      'Scrolling up in the transcript no longer snaps to the bottom on new messages',
      'Browser panel resizing now tracks your drag instead of lagging or stuttering',
      'Paste images and files while editing a sent message; attachments now survive',
      'The "While you were away" recap now waits for two minutes, not a quick switch',
      "A script node's timeout in Flows now survives save instead of reverting to 120s"
    ]
  },
  {
    version: '0.3.2',
    date: '2026-09-22',
    notes: [
      'Fixed the model picker ignoring Opus and using the CLI\'s default instead',
      'Model names now show a version, like "Opus 5.5", matching what your chat runs'
    ]
  },
  {
    version: '0.3.1',
    date: '2026-09-22',
    notes: [
      'Return to a chat and see a recap of what happened while you were away',
      'Press Cmd P to fuzzy-find and jump straight to any project file',
      'Attaching a file now accepts any size or type, not just 10 MB of text',
      'Click any image in the chat — an attachment, an upload, something Claude drew — to view it full-size',
      'Dragging a file over 100 MB onto the chat is refused; use Attach files instead',
      'Monitors Claude leaves running now show a live "watching" pill, next to shells and ports',
      'An unfinished checklist now stays above the composer across turns instead of disappearing',
      'Slash-command autocomplete now recognizes every command the running CLI has',
      '/goal now leaves a chip in the transcript naming what the turn was aimed at',
      'Fixed the invisible selection highlight in Quick Open and the command palette'
    ]
  },
  {
    version: '0.3.0',
    date: '2026-09-22',
    notes: [
      'Press the mic in the composer to dictate, edit the transcript before sending',
      'Speech is transcribed entirely on this Mac: no account, no API key, no cost',
      'A live transcript shimmers as you speak, then sharpens into the final wording',
      'Dictation matches names and terms from your project as you speak',
      "Dictation warns when it can't hear the mic, instead of transcribing silence"
    ]
  },
  {
    version: '0.2.3',
    date: '2026-09-22',
    notes: [
      'Fixed washed-out timestamps, paths, and "+N more" labels across the app',
      'Light mode has visible panel shadows and surfaces, instead of flat white',
      'Skills, Commands, and Memory are full pages now, not cramped rail lists',
      'Commands lists your own custom slash commands, scanned from disk',
      'The conversation column recenters as panels open and close',
      'A new running indicator: a shimmering line with cat eyes and a verb',
      'Usage moved to the rail footer, with real quota numbers',
      'Answering questions one at a time no longer erases earlier answers',
      'Continuous spell-check underlines typos as you type',
      'macOS permission prompts no longer reset after every app update'
    ]
  },
  {
    version: '0.2.2',
    date: '2026-09-21',
    notes: ['A chat recovers pull requests it opened that Nyra missed']
  },
  {
    version: '0.2.1',
    date: '2026-09-21',
    notes: [
      'A chat shows the pull requests it opened, with live status from GitHub',
      'A chat lists the ports its dev servers are listening on; click one to open it',
      'A script node that times out has its process killed, not left running',
      "Set a script node's timeout in the inspector, instead of editing raw JSON",
      'Corners are 20% tighter across the app',
      'The queued-message tray no longer leaves a notch where it meets the composer'
    ]
  },
  {
    version: '0.2.0',
    date: '2026-09-21',
    notes: [
      'Ask Claude to design a screen and it shows you a picture before building it',
      'Designs open in a canvas tab of their own, and stay live as Claude revises them',
      'Click a design mentioned in chat to open it; naming a screen jumps straight to it',
      'Right-click a screen on the design canvas to copy it as a PNG or reference it in the composer',
      'Rename or remove a design from the list without touching its file',
      'Claude can resize a side panel, or reset it'
    ]
  },
  {
    version: '0.1.0',
    date: '2026-09-21',
    notes: [
      'Dark mode is darker, and cards and popovers lift off the page by shade instead of by a border',
      'Corners are three times rounder',
      'Ask Claude to open a panel or run a Cmd+K command, and it does it itself',
      'Claude can write a flow and open it on the canvas, instead of handing you JSON to import',
      'Nyra checks a flow Claude writes before saving it, and lists every problem at once',
      'Claude can check for an update and offer you a link to install it',
      'Asking Claude to open the terminal opens it, instead of closing it when it was already open',
      'A flow that fails at the last node no longer marks every node before it as failed',
      'A failed node shows how long it ran before it gave up',
      'Script nodes find npm, node and gh when you start Nyra from Finder',
      'Set a longer timeout on a script node, up to an hour, for a step like a build'
    ]
  },
  {
    version: '0.0.11',
    date: '2026-09-21',
    notes: [
      'A new device mode: pick a preset, type a size, rotate, or zoom to fit',
      "Claude can change the browser panel's device size, marked as its doing",
      'The browser panel is no longer blurry on Retina displays',
      'The page in the browser panel reflows live as you resize it',
      'The browser panel streams at full frame rate instead of a throttled one',
      "The agent's cursor now stays on screen the whole time Claude is driving the tab",
      'Right-click a flow row to open its context menu (used to fall through to the OS)'
    ]
  },
  {
    version: '0.0.10',
    date: '2026-09-20',
    notes: [
      'Click a subagent to watch it work, in a tab of its own',
      "Steer a queued message into the turn that's already running"
    ]
  },
  {
    version: '0.0.9',
    date: '2026-09-20',
    notes: [
      'The plan card waits until the plan is finished before asking for approval',
      'A plan still being written shows as one line in the transcript',
      'Editing a plan updates its card instead of adding another',
      'Nyra no longer marks a plan "Kept planning" when you never turned one down',
      'Click a plan to read it in the side panel',
      'Type in the composer to keep planning, or press Approve',
      "Claude's questions appear in the composer, and you answer by typing",
      '"Something else" is gone; type your own answer instead',
      'Pick an option or type your own, and whichever came last wins'
    ]
  },
  {
    version: '0.0.8',
    date: '2026-09-19',
    notes: [
      'The debug log is readable only by you now',
      'Attaching a file no longer breaks after another Nyra quits',
      'Screenshot a dev build, read its console, and run JS in it from outside'
    ]
  },
  {
    version: '0.0.7',
    date: '2026-09-19',
    notes: [
      'Flows is a view now, not a tab — switch with the Chat/Flow toggle or Cmd Shift W',
      'The rail lists flows under their project, with a + on each to make one there',
      'Right-click a flow to duplicate it, move it between projects, or delete it',
      'Flows run top to bottom, with loops drawn as a box around what they repeat',
      'A travelling pulse shows which edge the run is on',
      'Prompts and conditions highlight the variables they reference, and autocomplete them',
      'A reference that names nothing gets flagged before you run it',
      'Conditions are checked as you type — a broken one used to just be false, silently',
      'Shell commands in a script node are highlighted too',
      'The run panel summarises where the run is, and each step opens for its output',
      'Stop actually stops the run',
      'Flow details, inputs, variables, history, metrics and triggers are resizable panels',
      'Cmd 1 through Cmd 6 open them',
      'Claude can write a flow for you — Nyra installs the skill and keeps it current'
    ]
  },
  {
    version: '0.0.6',
    date: '2026-09-18',
    notes: [
      'A new chat takes the title Claude gives it, instead of keeping the first line you typed',
      'Rename a chat yourself and it stays renamed',
      "A Changes tab in the side panel: every changed file, with its diff in place",
      'Open it from the Changes row in the summary, or with Cmd Shift D',
      'Compare against the working tree, your base branch, or the commit a summary named',
      'New files are counted too, not just ones git already knew about',
      'Pick split or unified, wrap long lines, or ignore whitespace — and it remembers',
      'Diffs follow your theme instead of always being dark',
      'Claude can summarise what it changed in the chat; click a file to open its diff',
      'Picking a file in the tree scrolls the list to it',
      'Icon buttons across the app have proper tooltips now, with their shortcut'
    ]
  },
  {
    version: '0.0.5',
    date: '2026-09-18',
    notes: [
      'Messages you send render the way the composer previewed them: lists, quotes, tables, code blocks and emphasis',
      '@-mentions stay chips after you send; clicking one opens the file in the side panel',
      'Attachments in a message show their filename instead of a temp path',
      'Slash commands and ultrathink keep their colour once sent',
      'Click a file you attached to open it in the side panel',
      "Editing a message uses the composer's editor, with the same live preview and chips",
      'Enter saves an edit; Shift+Enter breaks the line'
    ]
  },
  {
    version: '0.0.4',
    date: '2026-09-18',
    notes: [
      'The side panel holds files as well as pages, mixed in any order',
      "Read a file from the chat's folder beside the conversation, with syntax highlighting",
      'The file tree respects .gitignore, and a filter box searches the whole repo',
      'Clicking a breadcrumb lists the files beside it, so you can switch without the tree',
      'Right-click a file to open it in an editor you have installed, reveal it in Finder, copy its path, or add it to the chat',
      'Edit a file outside Nyra and the preview follows',
      'File paths in the conversation open in the panel instead of a modal',
      'Cmd T opens a browser tab, Cmd P a file tab; both are rebindable in Settings',
      'Drag a tab to reorder it',
      'Opening the panel no longer starts a browser; it waits until you ask for one',
      'File tabs come back when you reopen Nyra'
    ]
  },
  {
    version: '0.0.3',
    date: '2026-09-18',
    notes: [
      'Fixed a browser process that kept running after quitting, pinning a CPU core',
      'Settings redesigned as vertical tabs, with permissions and shortcuts alongside',
      'Every keyboard shortcut is listed, searchable and reassignable',
      'Appearance settings — system fonts, text size, zoom and chat width',
      'Interface and conversation text sizes are set separately',
      'Plan mode, model and effort are per chat instead of global',
      'Panel layout and size are remembered per chat',
      'Enter always sends; Shift+Enter breaks the line or continues a list',
      'Pasted images and files become a chip straight away',
      'Fixed messages drawing on top of each other during long plans',
      'Scrollbars are visible again, and wide tables show that they scroll'
    ]
  },
  {
    version: '0.0.2',
    date: '2026-09-17',
    notes: []
  },
  {
    version: '0.0.1',
    date: '2026-09-17',
    notes: [
      'First release. Chats with Claude Code: streaming turns, message queueing, forking, rename, stash, and auto-compaction as the context fills',
      'A side panel for files, the browser, memory and your subagents, and a bottom panel sharing terminal tabs with background processes',
      'Flows — a canvas for wiring Claude runs, shell steps, conditions, loops, parallel branches and human review into something you run on a schedule, a file change, or a webhook',
      'Git worktrees for isolated parallel sessions',
      'Slash commands for permissions, stats, context, copy, loop and login, with an in-app sign-in',
      'Light, dark and system themes, with code blocks and diffs following along',
      'Live MCP server status, rate-limit countdown, and image compression before send'
    ]
  }
]
