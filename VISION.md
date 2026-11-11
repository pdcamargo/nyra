# Nyra — Vision

Nyra is a desktop client for Claude Code. The CLI is the engine; Nyra is
everything a terminal cannot be — panels, canvases, diffs, a browser, and direct
manipulation of the things the CLI can only describe.

Two rules shape what lands on this list:

1. **Parity where the CLI leads.** Anything Claude Code ships that a GUI can
   host, Nyra should host — usually better, because it has somewhere to put it.
2. **Leverage where Nyra leads.** Nyra already has a hook editor, a skill
   editor, a flow canvas with cron/webhook/file triggers, an MCP layer that
   lets Claude drive the app itself, and both Claude and Codex in one window.
   Features that compound on those are worth more than features that merely
   catch up.

Items move from `## Roadmap` here into `SHIPPED.md` via `/ship-feature`.
`src/renderer/src/data/releaseNotes.ts` is the line-by-line user-facing record;
`SHIPPED.md` is the feature-level one.

## Roadmap

### Tier 1 — the review loop after Claude finishes

Where Claude Desktop, Codex, Conductor and Cursor have converged, and where Nyra
stops at showing the diff.

- [ ] Diff line comments — comment on a line in the Changes tab and it goes out with the next message, the way message comments do; `PatchView` already threads the line anchors through
- [ ] Setup and run scripts — a per-project script that runs when a worktree is created, and a Run button that starts the dev server and feeds the port chips
- [ ] Checks and review comments — a PR's CI checks and review comments in the chat, with Fix this to hand one to Claude, and Create PR from the chat
- [ ] Rewind to any point — restore files and conversation from the prompt timeline, including back past a `/clear`, with "summarise up to here"; Edit and Regenerate already put back the files a turn changed
- [ ] Scheduled chats — schedule a prompt into a new chat without building a flow, on the flow cron runtime, with run history and an inbox that archives runs with nothing to report

### Tier 2 — CLI parity, mostly a flag away

- [ ] Output styles — the built-in Concise style plus custom ones, picked per chat from the model settings
- [ ] The model settings still missing — ordered fallback models (`--fallback-model`) and which models the picker lists
- [ ] Start a chat from a PR or issue — pick one from `gh` and open the chat on it (`--from-pr`)
- [ ] Auto mode and permission rules — auto mode in the mode picker, and pattern rules like `Bash(git:*)` instead of four per-tool toggles
- [ ] Usage and cost — spend over time by project and model, plan-limit use broken down by skill, subagent, plugin and MCP server, and a spending cap per chat (`--max-budget-usd`)
- [ ] Goal mode — keep a chat working across turns until a completion condition holds
- [ ] Cross-session messaging — let chats message each other by name; Claude can already start chats and see whether others are running
- [ ] Move a chat's working directory — change directory mid-conversation without rebuilding the prompt cache
- [ ] Channels and live event monitoring — push external events into a running chat so Claude can tail logs and react, reusing the webhook server
- [ ] Claude Mods — find out whether a mod's UI (`$.ui.*` panels, bands, status lines) reaches Nyra, and host it if it doesn't

### Tier 2 — Claude and Codex together

No single-vendor client can do these.

- [ ] Best-of-N attempts — run a task on Claude and Codex in parallel worktrees and keep the diff you like
- [ ] Second opinion — have Codex critique a Claude turn or plan, or the other way round, on the existing delegate path

### Tier 3 — bigger bets

- [ ] Remote control and mobile — pick up a local chat from another device; start by trying `--remote-control` with the Claude mobile app
- [ ] Pop-out panes — tear a panel into its own window and dock it back later
- [ ] Quick prompt from anywhere — a global hotkey or menu-bar entry that starts a chat without switching to Nyra
- [ ] iOS Simulator pane — run and tap through an iOS app beside the conversation, the way the browser pane works
- [ ] Shareable session output — publish what a chat produced as a live page that updates as the chat works
- [ ] Touch ID for tool approval — confirm a sensitive MCP or tool call with the fingerprint reader
