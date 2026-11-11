//! The app's own MCP server: Claude driving Nyra.
//!
//! A sibling of `/browser/mcp/{chat_id}`, and served the same way — one POST
//! carrying one JSON-RPC message, answered with one. The difference is who ends
//! up doing the work. The browser server relays to the sidecar because the
//! sidecar owns Playwright. Nothing here does: flows are files Rust already
//! reads, the updater is a Rust plugin, and the panels, the theme and the
//! command registry live in the renderer. So this one terminates here, and the
//! renderer half is reached through `ask_renderer` rather than a second process.
//!
//! The rule the browser's local tools already set still holds: the model asks,
//! the owner of the state changes it, and the UI finds out through the channel
//! it already had. Nothing is driven by synthesising input.
//!
//! **Three tools, on purpose.** Every schema here is in the context window of
//! every turn of every chat that has this attached, whether or not it is ever
//! used. So the catalogues — forty commands, the node types, the valid targets
//! — live in what a call *returns*, never in what it declares. `nyra_ui` with
//! `action: "commands"` is the menu; the schema just says the menu exists.

use once_cell::sync::Lazy;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::time::Duration;
use tokio::sync::oneshot;

use crate::util;
use crate::workflow::types::WorkflowDefinition;

/// One secret per run, like the browser's. Loopback is not a boundary — every
/// process on the machine can reach a loopback port, and this one changes the
/// user's app.
static MCP_TOKEN: Lazy<String> = Lazy::new(|| util::rand_hex(16));

pub fn mcp_token() -> &'static str {
    &MCP_TOKEN
}

/// The `--mcp-config` entry, or nothing if the loopback server never came up.
pub fn mcp_endpoint(chat_id: &str) -> Option<(String, String)> {
    let port = crate::webhook_server::port()?;
    Some((
        format!("http://127.0.0.1:{port}/app/mcp/{chat_id}"),
        MCP_TOKEN.clone(),
    ))
}

// ---------------------------------------------------------------------------
// Asking the window
// ---------------------------------------------------------------------------
//
// Rust could already shout at the renderer — `util::emit` — but never ask it
// anything. Every existing event is one-way, and the one place that needed an
// answer, `devtools::eval_js`, gets it by evaluating arbitrary JavaScript
// through a debug-only route that does not exist in a release build.
//
// This is the missing half, and deliberately the narrow version of it: a named
// op with a JSON payload, answered by one subscriber. No code crosses.

type Pending = Mutex<HashMap<String, oneshot::Sender<Value>>>;
static PENDING: Lazy<Pending> = Lazy::new(|| Mutex::new(HashMap::new()));

/// How long to wait for the window. Generous for a store read that takes
/// microseconds, short enough that a wedged renderer fails the tool rather than
/// hanging the turn behind it.
const RENDERER_TIMEOUT: Duration = Duration::from_secs(3);

/// Put a question to the renderer and wait for its answer.
pub async fn ask_renderer(op: &str, args: Value) -> Result<Value, String> {
    ask_renderer_within(RENDERER_TIMEOUT, op, args).await
}

/// Ask with a deadline of your own.
///
/// Three seconds is right for the ops that move the UI — they are a store
/// update and a re-render. It is fatally wrong for rendering a design: the
/// first one in a session pays for launching a headless Chromium, so the
/// default would time out every cold render and nothing else would explain why.
pub async fn ask_renderer_within(
    timeout: Duration,
    op: &str,
    args: Value,
) -> Result<Value, String> {
    let request_id = util::rand_hex(8);
    let (tx, rx) = oneshot::channel();
    PENDING.lock().insert(request_id.clone(), tx);

    util::emit(
        "nyra:app-request",
        json!({ "requestId": request_id, "op": op, "args": args }),
    );

    match tokio::time::timeout(timeout, rx).await {
        Ok(Ok(value)) => Ok(value),
        // The sender was dropped — the window went away mid-question.
        Ok(Err(_)) => {
            PENDING.lock().remove(&request_id);
            Err("the Nyra window closed before it answered".into())
        }
        Err(_) => {
            PENDING.lock().remove(&request_id);
            Err(format!(
                "the Nyra window did not answer '{op}' within {}s",
                timeout.as_secs()
            ))
        }
    }
}

/// The renderer's reply, routed back to whoever is waiting. An id nobody is
/// waiting on is dropped rather than logged loudly: a late answer to a timed-out
/// question is expected, not a fault.
pub fn deliver_response(request_id: &str, result: Value) {
    if let Some(tx) = PENDING.lock().remove(request_id) {
        let _ = tx.send(result);
    }
}

// ---------------------------------------------------------------------------
// Validating a flow before it is written
// ---------------------------------------------------------------------------
//
// `workflow_import` checks that `id`, `nodes` and `edges` are *present* and
// nothing more, so `{"nodes": "hello"}` imports "successfully", draws an empty
// canvas, and fails at run time with "Workflow not found" — the typed parse only
// happens in `load_workflow_typed`. A person hand-importing a file hits that
// rarely. A model writing flows would hit it constantly, and the failure would
// arrive minutes later somewhere unrelated.
//
// So: parse it here, and say what is wrong in terms the writer can act on.

/// Handles a node type is allowed to send an edge out of. `None` means the node
/// has one unnamed output and a handle on it is a mistake.
fn legal_handles(node_type: &str) -> Option<&'static [&'static str]> {
    match node_type {
        "condition" => Some(&["yes", "no"]),
        "loop" => Some(&["body", "exit"]),
        _ => None,
    }
}

/// Every problem with a definition, not just the first — a model fixing one
/// error at a time round-trips once per mistake.
pub fn validate_flow(raw: &Value) -> Result<WorkflowDefinition, Vec<String>> {
    let mut errors = Vec::new();

    let Some(object) = raw.as_object() else {
        return Err(vec!["a flow must be a JSON object".into()]);
    };
    for key in ["id", "name", "nodes", "edges"] {
        if !object.contains_key(key) {
            errors.push(format!("missing required field '{key}'"));
        }
    }
    if !errors.is_empty() {
        return Err(errors);
    }

    // The typed parse is the real gate: it is what the engine will do later, so
    // anything it rejects is a flow that would have saved and then failed.
    let definition: WorkflowDefinition = match serde_json::from_value(raw.clone()) {
        Ok(d) => d,
        Err(e) => {
            return Err(vec![format!(
                "does not match the flow schema: {e}. Read the write-a-flow skill for the node types and their fields."
            )])
        }
    };

    if definition.nodes.is_empty() {
        errors.push("a flow needs at least one node".into());
    }

    let ids: HashSet<&str> = definition.nodes.iter().map(|n| n.id.as_str()).collect();
    if ids.len() != definition.nodes.len() {
        errors.push("two nodes share an id; every node id must be unique".into());
    }

    for edge in &definition.edges {
        if !ids.contains(edge.source.as_str()) {
            errors.push(format!(
                "edge '{}' starts at '{}', which is not a node in this flow",
                edge.id, edge.source
            ));
        }
        if !ids.contains(edge.target.as_str()) {
            errors.push(format!(
                "edge '{}' ends at '{}', which is not a node in this flow",
                edge.id, edge.target
            ));
        }

        // A handle that names nothing is the quiet one: the edge saves, draws,
        // and is never taken, so the branch simply never runs.
        let Some(handle) = edge.handle() else { continue };
        let source_type = definition
            .nodes
            .iter()
            .find(|n| n.id == edge.source)
            .map(|n| node_type_name(n));
        let Some(source_type) = source_type else { continue };
        match legal_handles(source_type) {
            Some(allowed) if !allowed.contains(&handle) => errors.push(format!(
                "edge '{}' leaves a {source_type} node by '{handle}', but a {source_type} only has {}",
                edge.id,
                allowed.join(" and ")
            )),
            None => errors.push(format!(
                "edge '{}' leaves a {source_type} node by '{handle}', but only condition and loop nodes have named outputs",
                edge.id
            )),
            _ => {}
        }
    }

    if errors.is_empty() {
        Ok(definition)
    } else {
        Err(errors)
    }
}

/// The `type` discriminator as it appears in JSON, for error text.
fn node_type_name(node: &crate::workflow::types::WorkflowNode) -> &'static str {
    use crate::workflow::types::WorkflowNodeData as D;
    match node.data {
        D::Prompt { .. } => "prompt",
        D::Condition { .. } => "condition",
        D::Script { .. } => "script",
        D::Parallel { .. } => "parallel",
        D::Join { .. } => "join",
        D::Loop { .. } => "loop",
        D::HumanReview { .. } => "humanReview",
        D::Chat { .. } => "chat",
        D::Subworkflow { .. } => "subworkflow",
    }
}

// ---------------------------------------------------------------------------
// The tools
// ---------------------------------------------------------------------------
//
// Read these as a token budget. Every word is carried by every turn of every
// chat, so a description earns its place by preventing a wrong call, not by
// being complete. Anything that is a *list* belongs in a result.

fn tool_schemas() -> Value {
    json!([
        {
            "name": "nyra_ui",
            "description": "Read Nyra's state, or run one of its commands. Start with action:\"state\" — it is cheap and tells you what is already open, so you never toggle something shut. action:\"commands\" lists everything runnable.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["state", "commands", "run", "open_file", "layout", "resize"],
                        "description": "state: panels, theme, version, active flow. commands: the runnable list. run: execute one. open_file: show a file in the side panel. layout: rail sizes. resize: set one."
                    },
                    "panel": {
                        "type": "string",
                        "enum": ["sidebarWidth", "rightPanelWidth", "bottomPanelHeight"],
                        "description": "Which rail, for action:\"resize\"."
                    },
                    "px": { "type": "number", "description": "New size in px, for action:\"resize\". Clamped the way a drag is." },
                    "reset": { "type": "boolean", "description": "For action:\"resize\": put the panel back to its default instead." },
                    "command": { "type": "string", "description": "Command id, for action:\"run\"." },
                    "args": { "type": "object", "description": "For action:\"run\": the command's arguments, named as action:\"commands\" lists them." },
                    "on": {
                        "type": "boolean",
                        "description": "For action:\"run\": true to open/enable, false to close/disable. Omit to flip. Prefer setting it — a bare run on a toggle closes what you meant to open."
                    },
                    "path": { "type": "string", "description": "Absolute path, for action:\"open_file\"." }
                },
                "required": ["action"]
            }
        },
        {
            "name": "nyra_design",
            "description": "Design documents Nyra renders, and design systems. Load the nyra-design skill for the vocabulary and questionnaires, nyra-design-system for systems.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["list", "create", "render", "upgrade", "ask", "answers", "comments", "resolve"],
                        "description": "list: designs and systems (design:<system> gives its digest). create: where to write a new one. render: PNG per artboard. upgrade: to the current format. ask/answers: questionnaires. comments: open ones on a design. resolve: close one."
                    },
                    "name": { "type": "string", "description": "For create and ask: a short human name." },
                    "design": { "type": "string", "description": "A name or id from list, or a file's absolute path." },
                    "artboard": { "type": "string", "description": "Render only this artboard id." },
                    "kind": { "type": "string", "enum": ["design", "system"], "description": "For create and ask." },
                    "location": { "type": "string", "enum": ["nyra", "repo"], "description": "For create kind:system." },
                    "anyway": { "type": "boolean", "description": "kind:system when the project has one. Only once the user said so." },
                    "questions": { "type": "array", "items": { "type": "object" }, "description": "For ask." },
                    "id": { "type": "string", "description": "A questionnaire or comment id." },
                    "note": { "type": "string", "description": "For resolve: what you changed, in one line." },
                    "project": { "type": "string", "description": "Absolute project path. Defaults to the chat's." }
                },
                "required": ["action"]
            }
        },
        {
            "name": "nyra_flow",
            "description": "Nyra Flows: saved graphs of headless Claude runs, stored at ~/.nyra/workflows/<id>.json. Write one here instead of telling the user to import JSON. Read the write-a-flow skill before composing a definition.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["list", "read", "write", "open", "delete", "start", "status", "output", "runs", "continue", "stop", "run"],
                        "description": "write: create or replace (validated). open: show it. start: run it; the chat hears when it pauses or ends. continue: only once the user says so. run: blocks; prefer start."
                    },
                    "id": { "type": "string", "description": "Flow id. Omit on write to create one." },
                    "run": { "type": "string", "description": "Run id. Defaults to this chat's latest." },
                    "step": { "type": "string" },
                    "output": { "type": "string", "description": "For continue: what the step hands on, in full." },
                    "approve": { "type": "boolean", "description": "false rejects or stops." },
                    "definition": { "type": "object", "description": "The whole flow JSON." },
                    "cwd": { "type": "string", "description": "Defaults to this chat's folder." },
                    "inputs": { "type": "object" }
                },
                "required": ["action"]
            }
        },
        {
            "name": "nyra_agent",
            "description": "Hand a task to another agent CLI (Claude or Codex) in this project. spawn returns an agent_id at once; wait until it is done. Its prompt sees none of this chat. models lists the model and effort names.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "action": { "type": "string", "enum": ["models", "spawn", "wait", "reply", "cancel"] },
                    "provider": { "type": "string", "enum": ["claude", "codex"] },
                    "model": { "type": "string" },
                    "effort": { "type": "string" },
                    "prompt": { "type": "string" },
                    "agent_id": { "type": "string" },
                    "timeout_seconds": { "type": "number" }
                },
                "required": ["action"]
            }
        },
        {
            "name": "nyra_update",
            "description": "Check whether a newer Nyra has been released. Reports the version and gives you a link to offer — installing restarts the app, so the user presses it, never you.",
            "inputSchema": { "type": "object", "properties": {} }
        },
        crate::secrets::tool_schema(),
        crate::chat_tool::tool_schema()
    ])
}

// ---------------------------------------------------------------------------
// JSON-RPC
// ---------------------------------------------------------------------------

const PROTOCOL_VERSION: &str = "2024-11-05";

/// Handle one message. `Null` means it was a notification and there is nothing
/// to answer with — the route turns that into a 202.
pub async fn handle(chat_id: &str, message: Value) -> Value {
    let id = message.get("id").cloned();
    let method = message.get("method").and_then(Value::as_str).unwrap_or("");

    // A notification carries no id and expects no reply.
    if id.is_none() {
        return Value::Null;
    }
    let id = id.unwrap();

    match method {
        "initialize" => reply(
            id,
            json!({
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": { "tools": {} },
                "serverInfo": { "name": "nyra-app", "version": env!("CARGO_PKG_VERSION") }
            }),
        ),
        "ping" => reply(id, json!({})),
        "tools/list" => reply(id, json!({ "tools": tool_schemas() })),
        "tools/call" => {
            let name = message
                .get("params")
                .and_then(|p| p.get("name"))
                .and_then(Value::as_str)
                .unwrap_or("");
            let args = message
                .get("params")
                .and_then(|p| p.get("arguments"))
                .cloned()
                .unwrap_or_else(|| json!({}));

            match call_tool(chat_id, name, args).await {
                // The call happened and did not work: an MCP tool error, not a
                // JSON-RPC one, so the model reads why and tries something else
                // rather than seeing a protocol fault.
                Err(why) => reply(
                    id,
                    json!({ "content": [{ "type": "text", "text": why }], "isError": true }),
                ),
                Ok(text) => reply(id, json!({ "content": [{ "type": "text", "text": text }] })),
            }
        }
        other => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("Unknown method {other}") }
        }),
    }
}

fn reply(id: Value, result: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

async fn call_tool(chat_id: &str, name: &str, args: Value) -> Result<String, String> {
    match name {
        "nyra_ui" => ui_tool(chat_id, args).await,
        "nyra_design" => design_tool(chat_id, args).await,
        "nyra_flow" => flow_tool(chat_id, args).await,
        "nyra_update" => update_tool().await,
        "nyra_agent" => crate::agent::delegate::tool(chat_id, args).await,
        "nyra_secret" => crate::secrets::tool(chat_id, args, chat_cwd(chat_id).await).await,
        "nyra_chat" => crate::chat_tool::tool(chat_id, args).await,
        other => Err(format!(
            "Unknown tool '{other}'. This server offers nyra_ui, nyra_design, nyra_flow, nyra_agent, nyra_update, nyra_secret and nyra_chat."
        )),
    }
}

fn pretty(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_else(|_| value.to_string())
}

fn arg_str(args: &Value, key: &str) -> Option<String> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::to_string)
        .filter(|s| !s.is_empty())
}

// ---------------------------------------------------------------------------
// nyra_ui
// ---------------------------------------------------------------------------

async fn ui_tool(chat_id: &str, args: Value) -> Result<String, String> {
    let action = arg_str(&args, "action").ok_or("nyra_ui needs an action.")?;
    match action.as_str() {
        "state" => {
            let mut state = ask_renderer("state", json!({})).await?;
            // The version is Rust's to know; folding it in here keeps the model
            // from a second call for a one-line fact.
            if let Value::Object(map) = &mut state {
                map.insert("version".into(), json!(env!("CARGO_PKG_VERSION")));
            }
            Ok(pretty(&state))
        }
        "commands" => {
            let list = ask_renderer("commands", json!({})).await?;
            Ok(format!(
                "{}\n\nRun one with action:\"run\". Pass `on` for anything with a `state` field, so \"open\" cannot close it, and `args` for anything that lists them.",
                pretty(&list)
            ))
        }
        "layout" => Ok(pretty(&ask_renderer("layout", json!({})).await?)),

        "resize" => {
            let outcome = ask_renderer(
                "resize",
                json!({
                    "panel": args.get("panel").cloned(),
                    "px": args.get("px").cloned(),
                    "reset": args.get("reset").cloned(),
                }),
            )
            .await?;
            Ok(pretty(&outcome))
        }

        "run" => {
            let command = arg_str(&args, "command")
                .ok_or("nyra_ui action:\"run\" needs a command id. Use action:\"commands\" for the list.")?;
            let outcome = ask_renderer(
                "run",
                json!({
                    "command": command,
                    "on": args.get("on").cloned(),
                    "args": args.get("args").cloned(),
                    "sessionId": chat_id,
                }),
            )
            .await?;
            if outcome.get("ok").and_then(Value::as_bool) == Some(false) {
                return Err(outcome
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("the command did not run")
                    .to_string());
            }
            Ok(format!(
                "Ran {}.{}{}\n\nTell the user what you changed, in one line.",
                outcome.get("label").and_then(Value::as_str).unwrap_or(&command),
                match outcome.get("state").and_then(Value::as_bool) {
                    Some(true) => " It is now open.",
                    Some(false) => " It is now closed.",
                    None => "",
                },
                match outcome.get("result") {
                    Some(result) if !result.is_null() => format!("\n\n{}", pretty(result)),
                    _ => String::new(),
                }
            ))
        }
        "open_file" => {
            let path = arg_str(&args, "path")
                .ok_or("nyra_ui action:\"open_file\" needs an absolute path.")?;
            ask_renderer("open_file", json!({ "path": path })).await?;
            Ok(format!("Opened {path} in the side panel."))
        }
        other => Err(format!(
            "Unknown action '{other}'. nyra_ui takes state, commands, run or open_file."
        )),
    }
}

// ---------------------------------------------------------------------------
// nyra_flow
// ---------------------------------------------------------------------------

/// How the model should refer to a flow in prose. Nyra renders this as a chip
/// that opens the flow; see `MarkdownRenderer.tsx`.
fn flow_link(id: &str, name: &str) -> String {
    format!("[{name}](nyra://flow/{id})")
}

/// Rendering takes seconds on a cold start, and a tool that gives up before
/// Chromium finishes launching is worse than a slow one.
const DESIGN_TIMEOUT: Duration = Duration::from_secs(60);

/// Which project this is, asked of the app rather than of the model.
///
/// Resolved lazily, and only in the arms that need it: eagerly awaiting the
/// renderer here parks a request in the process-wide `PENDING` map, which is
/// precisely the race `the_bridge_delivers_an_answer_and_gives_up_without_one`
/// exists to warn about.
async fn design_project(chat_id: &str, args: &Value) -> Option<std::path::PathBuf> {
    if let Some(p) = arg_str(args, "project") {
        return Some(std::path::PathBuf::from(p));
    }
    ask_renderer("design.project", json!({ "sessionId": chat_id }))
        .await
        .ok()
        .and_then(|v| {
            v.get("project")
                .and_then(Value::as_str)
                .map(std::path::PathBuf::from)
        })
}

async fn design_tool(chat_id: &str, args: Value) -> Result<String, String> {
    let action = arg_str(&args, "action").ok_or("nyra_design needs an action.")?;

    match action.as_str() {
        "list" => {
            let project = design_project(chat_id, &args).await;
            if let Some(needle) = arg_str(&args, "design") {
                if let Some(system) = crate::design_systems::resolve(&needle, project.as_deref()) {
                    let answer =
                        ask_renderer_within(DESIGN_TIMEOUT, "design.system", json!({ "id": system.id, "root": system.root })).await?;
                    return answer
                        .get("digest")
                        .and_then(Value::as_str)
                        .map(str::to_string)
                        .ok_or_else(|| {
                            answer.get("error").and_then(Value::as_str).unwrap_or("could not read the system").to_string()
                        });
                }
            }
            let designs = crate::designs::list(project.as_deref());
            let systems = crate::design_systems::list(project.as_deref());
            if designs.is_empty() && systems.is_empty() {
                return Ok("No designs yet. action:\"create\" with a name registers one and tells you where to write it.".into());
            }
            let systems: Vec<Value> = systems
                .iter()
                .map(|s| json!({ "id": s.id, "name": s.name, "root": s.root, "kind": "system" }))
                .collect();
            let mut out = pretty(&json!({ "systems": systems, "designs": designs }));
            if !systems.is_empty() {
                out.push_str("\n\nlist with design:\"<system name>\" returns a system's digest: its tokens, components and rules.");
            }
            Ok(out)
        }
        "create" => {
            let name = arg_str(&args, "name")
                .ok_or("nyra_design action:\"create\" needs a name — a short human one, like \"Billing\".")?;
            let project = design_project(chat_id, &args).await.ok_or(
                "nyra_design action:\"create\" could not tell which project this is. Pass `project` with the absolute path.",
            )?;
            if arg_str(&args, "kind").as_deref() == Some("system") {
                check_no_system(&project, &args)?;
                let location = match arg_str(&args, "location").as_deref() {
                    Some("repo") => crate::design_systems::Location::Repo("design".into()),
                    _ => crate::design_systems::Location::Nyra,
                };
                let system = crate::design_systems::create(&name, &project, location)?;
                return Ok(system_created(&system));
            }
            let entry = crate::designs::create(&name, &project)?;
            Ok(format!(
                "Registered \"{}\" as {}.\n\nWrite the document to:\n{}\n\nThen render it with action:\"render\", design:\"{}\".",
                entry.name,
                entry.id,
                entry.path.display(),
                entry.name
            ))
        }
        "render" => {
            let needle = arg_str(&args, "design")
                .ok_or("nyra_design action:\"render\" needs a design name or id, or a file's path. Use action:\"list\".")?;
            let project = design_project(chat_id, &args).await;
            let (path, name, id) = design_target(&needle, project.as_deref())?;

            let answer = ask_renderer_within(
                DESIGN_TIMEOUT,
                "design.render",
                json!({
                    "path": path,
                    "artboard": args.get("artboard").cloned(),
                }),
            )
            .await?;

            if answer.get("ok").and_then(Value::as_bool) == Some(false) {
                return Err(answer
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("the render failed")
                    .to_string());
            }
            if let Some(id) = id {
                crate::designs::touch(&id).ok();
            }
            Ok(render_summary(&name, &answer))
        }
        "upgrade" => {
            let needle = arg_str(&args, "design")
                .ok_or("nyra_design action:\"upgrade\" needs a design or system name, or a file's path. Use action:\"list\".")?;
            let project = design_project(chat_id, &args).await;
            if let Some(system) = crate::design_systems::resolve(&needle, project.as_deref()) {
                let answer =
                    ask_renderer_within(DESIGN_TIMEOUT, "design.upgradeSystem", json!({ "id": system.id, "root": system.root })).await?;
                if answer.get("ok").and_then(Value::as_bool) == Some(false) {
                    return Err(answer.get("error").and_then(Value::as_str).unwrap_or("the upgrade failed").to_string());
                }
                return Ok(system_upgrade_summary(&system.name, &answer));
            }
            let (path, name, id) = design_target(&needle, project.as_deref())?;
            let answer = ask_renderer_within(DESIGN_TIMEOUT, "design.upgrade", json!({ "path": path })).await?;
            if answer.get("ok").and_then(Value::as_bool) == Some(false) {
                return Err(answer
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("the upgrade failed")
                    .to_string());
            }
            if let Some(id) = id {
                crate::designs::touch(&id).ok();
            }
            Ok(upgrade_summary(&name, &answer))
        }
        "ask" => {
            let questions = args.get("questions").and_then(Value::as_array).cloned().unwrap_or_default();
            let id = arg_str(&args, "id");
            if questions.is_empty() && id.is_none() && arg_str(&args, "kind").as_deref() != Some("system") {
                return Err("nyra_design action:\"ask\" needs questions, or the id of a questionnaire to open again.".into());
            }
            let project = design_project(chat_id, &args).await;
            // A system's questionnaire: the brief is Nyra's to add. Naming a
            // system the project has is filling that one in, so where it lives
            // is settled; otherwise it is a new one, and a project that has a
            // system already is told so first.
            let brief = match (&project, id.is_none() && arg_str(&args, "kind").as_deref() == Some("system")) {
                (Some(p), true) => match arg_str(&args, "design").and_then(|d| crate::design_systems::resolve(&d, Some(p))) {
                    Some(_) => Some(false),
                    None => {
                        check_no_system(p, &args)?;
                        Some(p.join(".git").exists())
                    }
                },
                _ => None,
            };
            let project = project.map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
            let title = arg_str(&args, "name").unwrap_or_default();
            let q = crate::questionnaires::ask(id.as_deref(), &title, &project, chat_id, &questions, brief)?;
            let qid = q["id"].as_str().unwrap_or_default().to_string();
            // A round added to one already asked opens on its first question,
            // not on the first page of everything asked before.
            let focus = match (&id, questions.is_empty()) {
                (Some(_), false) => q["rounds"].as_array().and_then(|r| r.last()).and_then(|r| r["questions"][0]["id"].as_str()),
                _ => None,
            };
            // Opened in the chat that asked; a failure to open is not a failure
            // to ask — the chip in the transcript opens it too.
            ask_renderer("design.openQuestionnaire", json!({ "id": qid, "sessionId": chat_id, "focus": focus })).await.ok();
            let opened = questionnaire_opened(&q, !questions.is_empty() || brief.is_some());
            Ok(match brief {
                Some(_) => format!(
                    "{opened}\n\nNyra put the brief around your questions: the product, a logo and references (files), \
                     where the system lives (for a new one in a git repo) and anything else. Files arrive as paths; read them. \
                     The user can see all of it, so don't describe it."
                ),
                None => opened,
            })
        }
        "answers" => {
            let id = arg_str(&args, "id").ok_or("nyra_design action:\"answers\" needs the questionnaire's id.")?;
            let answer = ask_renderer("design.questionnaireAnswers", json!({ "id": id })).await?;
            answer
                .get("text")
                .and_then(Value::as_str)
                .map(str::to_string)
                .ok_or_else(|| answer.get("error").and_then(Value::as_str).unwrap_or("could not read it").to_string())
        }
        "comments" => {
            let needle = arg_str(&args, "design")
                .ok_or("nyra_design action:\"comments\" needs a design or system name, or a file's path.")?;
            let project = design_project(chat_id, &args).await;
            let (scope, label) = comment_scope(&needle, project.as_deref())?;
            let all = crate::comments::list(&scope)?;
            Ok(comments_summary(&label, &all))
        }
        "resolve" => {
            let id = arg_str(&args, "id").ok_or("nyra_design action:\"resolve\" needs the comment's id.")?;
            let note = arg_str(&args, "note").unwrap_or_default();
            let scope = crate::comments::scope_of(&id).ok_or_else(|| format!("no comment {id}"))?;
            let c = crate::comments::update(&scope, &id, &json!({ "status": "resolved", "note": note, "by": "claude" }))?;
            Ok(format!(
                "Resolved comment {} (#{}). Your note is a reply on its pin; the user can answer it there.",
                id,
                c["n"].as_u64().unwrap_or(0)
            ))
        }
        other => Err(format!(
            "nyra_design has no action \"{other}\". It has: list, create, render, upgrade, ask, answers, comments, resolve."
        )),
    }
}

/// What the model reads back. The PNG paths are the point — it displays them
/// with the image convention it is already taught — so they lead, and the
/// validator's warnings follow rather than burying them.
fn render_summary(name: &str, answer: &Value) -> String {
    let mut out = String::new();
    let artboards = answer
        .get("artboards")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    out.push_str(&format!("Rendered \"{name}\":\n"));
    for a in &artboards {
        let id = a.get("id").and_then(Value::as_str).unwrap_or("?");
        let label = a.get("name").and_then(Value::as_str).unwrap_or(id);
        let w = a.get("width").and_then(Value::as_i64).unwrap_or(0);
        let h = a.get("height").and_then(Value::as_i64).unwrap_or(0);
        let png = a.get("png").and_then(Value::as_str).unwrap_or("");
        out.push_str(&format!("  {label} ({id}) — {w}x{h}\n  {png}\n"));
    }

    let issues = answer
        .get("issues")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if !issues.is_empty() {
        out.push_str("\nThe validator noted:\n");
        for i in &issues {
            let severity = i.get("severity").and_then(Value::as_str).unwrap_or("note");
            let code = i.get("code").and_then(Value::as_str).unwrap_or("");
            let message = i.get("message").and_then(Value::as_str).unwrap_or("");
            out.push_str(&format!("  {severity}: {code}: {message}\n"));
        }
    }

    // An old file renders from its upgraded copy, but an edit written into it
    // would still be in the old format. Said here, where Claude is about to edit.
    if let Some(format) = answer.get("format").filter(|f| !f.is_null()) {
        let from = format.get("from").and_then(Value::as_i64).unwrap_or(0);
        let to = format.get("to").and_then(Value::as_i64).unwrap_or(0);
        out.push_str(&format!(
            "\nThis file is format v{from}; it was rendered from an upgraded copy (current is v{to}). \
             Run action:\"upgrade\" before editing it, or your edits land in the old format.\n"
        ));
    }

    // What the model reads immediately before deciding how to hand this over.
    // The skill says the same thing; this is the reminder at the point of use.
    out.push_str(
        "\nLook at each PNG yourself before describing it. Hand the design to the user as a chip \
         — the document path in backticks — not as an image. Post a PNG only if they asked to see \
         it in the conversation.",
    );
    out
}

/// Which comment scope a design, system or file names: a system's comments are
/// shared by all its files; a draft has its own.
fn comment_scope(needle: &str, project: Option<&std::path::Path>) -> Result<(String, String), String> {
    if let Some(s) = crate::design_systems::resolve(needle, project) {
        return Ok((format!("sys:{}", s.id), s.name));
    }
    let path = std::path::Path::new(needle);
    if path.is_absolute() {
        if let Some((s, _, _)) = crate::design_systems::system_of(path) {
            return Ok((format!("sys:{}", s.id), s.name));
        }
        if let Some(d) = crate::designs::list(None).into_iter().find(|d| d.path == path) {
            return Ok((format!("design:{}", d.id), d.name));
        }
    }
    let d = crate::designs::resolve(needle, project).ok_or_else(|| format!("No design or system matches \"{needle}\"."))?;
    Ok((format!("design:{}", d.id), d.name))
}

/// Open comments, each with what it is pinned to and where to make the change.
fn comments_summary(label: &str, all: &[Value]) -> String {
    let open: Vec<&Value> = all.iter().filter(|c| c["status"] != "resolved").collect();
    if open.is_empty() {
        return format!("No open comments on \"{label}\".");
    }
    let mut out = format!("Open comments on \"{label}\" ({}):\n", open.len());
    for c in open {
        let a = &c["anchor"];
        let s = |v: &Value| v.as_str().unwrap_or("").to_string();
        let o = &a["origin"];
        let edit = if o.is_object() {
            let file = s(&o["file"]);
            // On a variant, an inherited node is written in the artboard it
            // comes from: name that one, and the override, as the renderer does.
            // `from` is about the outermost instance when there is one, and
            // this line names `origin`, so it only applies outside instances.
            let outside = a["inside"].as_array().is_none_or(|v| v.is_empty());
            let from = if outside { s(&a["from"]) } else { String::new() };
            let at = if from.is_empty() {
                format!("{}#{}", s(&o["scope"]), s(&o["id"]))
            } else {
                format!("{from}#{} (inherited by \"{}\"; or override it in that artboard's \"set\")", s(&o["id"]), s(&o["scope"]))
            };
            if file.is_empty() { at } else { format!("{file} · {at}") }
        } else {
            "the artboard (the element it was on is gone)".to_string()
        };
        let file = c["rel"].as_str().filter(|r| !r.is_empty()).map_or_else(|| s(&c["file"]), str::to_string);
        out.push_str(&format!(
            "\n{} · pin {} · {} · artboard \"{}\"\n  on: {}\n  edit at: {}\n  \"{}\"\n",
            s(&c["id"]),
            c["n"].as_u64().unwrap_or(0),
            file,
            s(&c["artboardId"]),
            s(&a["label"]),
            edit,
            s(&c["text"])
        ));
        // The rounds so far: what was tried, and what the user said back.
        for r in c["replies"].as_array().into_iter().flatten() {
            let who = if r["by"] == "claude" { "you (Claude)" } else { "the user" };
            out.push_str(&format!("  ↳ {who}: \"{}\"\n", s(&r["text"])));
        }
    }
    out.push_str("\nAfter acting on one, resolve it with action:\"resolve\", id, and a one-line note.");
    out
}

/// What Claude reads after asking: where the questions are, and that the turn
/// should end — the answers come as the user's next message.
fn questionnaire_opened(q: &Value, asked: bool) -> String {
    let id = q["id"].as_str().unwrap_or_default();
    let total: usize = q["rounds"]
        .as_array()
        .map(|r| r.iter().map(|x| x["questions"].as_array().map_or(0, Vec::len)).sum())
        .unwrap_or(0);
    let answered = q["answers"].as_object().map_or(0, |a| a.len());
    let head = if asked {
        format!("Opened the questionnaire {id} in the side panel: {total} question(s), {answered} answered.")
    } else {
        format!("Opened the questionnaire {id} again: {answered} of {total} answered; nothing was lost.")
    };
    format!(
        "{head}\n\nEnd your turn now. The answers arrive as the user's next message, whenever they send them — \
         possibly partial; anything unanswered is yours to decide. Read the current answers any time with \
         action:\"answers\", id:\"{id}\". To add questions later, ask again with this id."
    )
}

/// A design by name or id, or a `.nyui.json` file by absolute path — which is
/// how a file inside a design system is named, since those are found by
/// folder rather than registered one by one.
fn design_target(needle: &str, project: Option<&std::path::Path>) -> Result<(std::path::PathBuf, String, Option<String>), String> {
    let as_path = std::path::Path::new(needle);
    if as_path.is_absolute() && needle.ends_with(".nyui.json") {
        let name = as_path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.trim_end_matches(".nyui.json").to_string())
            .unwrap_or_else(|| needle.to_string());
        return Ok((as_path.to_path_buf(), name, None));
    }
    let entry = crate::designs::resolve(needle, project).ok_or_else(|| {
        format!("No design matches \"{needle}\". Use action:\"list\" to see what there is, or pass a file's absolute path.")
    })?;
    Ok((entry.path, entry.name, Some(entry.id)))
}

/// What Claude reads after creating a system: where it is, and how it is laid
/// out — files are found by folder, so there is nothing to register.
/// Refuse to start a second design system for a project unless the user has
/// said they want one. Someone asking for "a design system" may well have
/// forgotten theirs, and a second one splits every component and token in two.
fn check_no_system(project: &std::path::Path, args: &Value) -> Result<(), String> {
    if args.get("anyway").and_then(Value::as_bool) == Some(true) {
        return Ok(());
    }
    let systems = crate::design_systems::list(Some(project));
    match system_exists(project, &systems) {
        Some(warning) => Err(warning),
        None => Ok(()),
    }
}

fn system_exists(project: &std::path::Path, systems: &[crate::design_systems::SystemEntry]) -> Option<String> {
    let first = systems.first()?;
    let place = |s: &crate::design_systems::SystemEntry| {
        if s.root.starts_with(project) {
            format!("in the repo at {}", s.root.display())
        } else {
            format!("in Nyra's folder at {}", s.root.display())
        }
    };
    let head = if systems.len() == 1 {
        format!("This project already has a design system: \"{}\", {}.", first.name, place(first))
    } else {
        let all: Vec<String> = systems.iter().map(|s| format!("\"{}\", {}", s.name, place(s))).collect();
        format!("This project already has {} design systems: {}.", systems.len(), all.join("; "))
    };
    Some(format!(
        "{head}\n\nDon't start another one. Tell the user it exists — they may have forgotten — and ask whether \
         to build on it or make a second one. action:\"list\", design:\"{name}\" shows what is in it; to ask about \
         building on it, use kind:\"system\" with design:\"{name}\". Only if they want a second one, repeat this \
         call with anyway:true.",
        name = first.name
    ))
}

fn system_created(s: &crate::design_systems::SystemEntry) -> String {
    format!(
        "Created the \"{name}\" design system ({id}) at:\n{root}\n\n\
         Write files into it; Nyra finds them by folder, so there is nothing to register:\n\
         \x20 components/<family>.nyui.json — a component family and its specimen artboards\n\
         \x20 patterns/<name>.nyui.json — compositions of components\n\
         \x20 screens/<name>.nyui.json — product screens built from the system\n\
         \x20 guidelines/brief.md — what was decided, and why\n\n\
         tokens.json is seeded with the built-in theme; change it to the system's colours, type and spacing.\n\
         Render a file with action:\"render\", design:\"<its absolute path>\". Load the nyra-design-system skill for the rest.",
        name = s.name,
        id = s.id,
        root = s.root.display()
    )
}

fn system_upgrade_summary(name: &str, answer: &Value) -> String {
    let files = answer.get("upgraded").and_then(Value::as_array).cloned().unwrap_or_default();
    if files.is_empty() {
        return format!("Every file in \"{name}\" is already the current format. Nothing to do.");
    }
    let backup = answer.get("backup").and_then(Value::as_str).unwrap_or("");
    let mut out = format!("Upgraded {} file(s) in \"{name}\". Originals are kept in {backup}.\n", files.len());
    for f in files.iter().filter_map(Value::as_str) {
        out.push_str(&format!("  {f}\n"));
    }
    out
}

/// What the model reads after an upgrade: what happened, where the original
/// went, and anything a migration step could not carry over.
fn upgrade_summary(name: &str, answer: &Value) -> String {
    if answer.get("current").and_then(Value::as_bool) == Some(true) {
        let v = answer.get("version").and_then(Value::as_i64).unwrap_or(0);
        return format!("\"{name}\" is already format v{v}. Nothing to do.");
    }
    let from = answer.get("from").and_then(Value::as_i64).unwrap_or(0);
    let to = answer.get("to").and_then(Value::as_i64).unwrap_or(0);
    let backup = answer.get("backup").and_then(Value::as_str).unwrap_or("");
    let mut out = format!("Upgraded \"{name}\" from format v{from} to v{to}. The original is kept at {backup}.\n");
    let notes = answer.get("notes").and_then(Value::as_array).cloned().unwrap_or_default();
    for n in notes.iter().filter_map(Value::as_str) {
        out.push_str(&format!("  {n}\n"));
    }
    out
}

/// The chat's working directory, asked of the window.
async fn chat_cwd(chat_id: &str) -> Option<String> {
    ask_renderer("design.project", json!({ "sessionId": chat_id }))
        .await
        .ok()
        .and_then(|v| v.get("project").and_then(Value::as_str).map(str::to_string))
}

/// The run a call names, or this chat's latest.
async fn run_arg(chat_id: &str, args: &Value) -> Result<String, String> {
    if let Some(run) = arg_str(args, "run") {
        return Ok(run);
    }
    crate::flow_runs::latest_for_chat(chat_id)
        .await
        .ok_or_else(|| "This chat has no flow runs. Pass `run`, or start one.".to_string())
}

async fn flow_tool(chat_id: &str, args: Value) -> Result<String, String> {
    use crate::workflow::store;

    let action = arg_str(&args, "action").ok_or("nyra_flow needs an action.")?;
    match action.as_str() {
        "list" => {
            let flows = store::list_workflows().await;
            if flows.is_empty() {
                return Ok("No flows yet. ~/.nyra/workflows/ is empty.".into());
            }
            let rows: Vec<Value> = flows
                .iter()
                .map(|f| {
                    json!({
                        "id": f.get("id").cloned().unwrap_or(Value::Null),
                        "name": f.get("name").cloned().unwrap_or(Value::Null),
                        "description": f.get("description").cloned().unwrap_or(Value::Null),
                        "nodes": f.get("nodes").and_then(Value::as_array).map(Vec::len).unwrap_or(0),
                    })
                })
                .collect();
            Ok(format!(
                "{}\n\nStored at ~/.nyra/workflows/<id>.json. Link one as [Name](nyra://flow/<id>).",
                pretty(&json!(rows))
            ))
        }
        "read" => {
            let id = arg_str(&args, "id").ok_or("nyra_flow action:\"read\" needs an id.")?;
            let flow = store::load_workflow(&id)
                .await
                .ok_or_else(|| format!("No flow with id '{id}'. Use action:\"list\"."))?;
            Ok(pretty(&flow))
        }
        "write" => {
            let mut definition = args
                .get("definition")
                .cloned()
                .ok_or("nyra_flow action:\"write\" needs a `definition`. Read the write-a-flow skill first.")?;

            // A new flow gets an id and timestamps before validation, so the
            // model is never asked to invent either.
            let now = util::now_ms();
            if let Value::Object(map) = &mut definition {
                let id = arg_str(&args, "id")
                    .or_else(|| map.get("id").and_then(Value::as_str).map(str::to_string))
                    .unwrap_or_else(|| format!("wf-{now}"));
                map.insert("id".into(), json!(id));
                map.entry("createdAt").or_insert(json!(now));
                map.insert("updatedAt".into(), json!(now));
                map.entry("isTemplate").or_insert(json!(false));
            }

            let parsed = validate_flow(&definition).map_err(|errors| {
                format!(
                    "That flow will not load. Fix these and write again:\n{}",
                    errors.iter().map(|e| format!("  - {e}")).collect::<Vec<_>>().join("\n")
                )
            })?;

            // Through the command, not the store: `workflow_save` is also what
            // re-reads the triggers, and a flow saved behind its back would not
            // fire until the next launch.
            let saved = crate::commands::workflow_save(definition).await;
            if let Some(error) = saved.get("error").and_then(Value::as_str) {
                return Err(format!("Could not save: {error}"));
            }

            Ok(format!(
                "Saved to ~/.nyra/workflows/{id}.json.\n\nTell the user about it and link it as {link} — that renders as a chip they can click to open it. Use action:\"open\" as well if they should be looking at it now.",
                id = parsed.id,
                link = flow_link(&parsed.id, &parsed.name)
            ))
        }
        "open" => {
            let id = arg_str(&args, "id").ok_or("nyra_flow action:\"open\" needs an id.")?;
            let flow = store::load_workflow(&id)
                .await
                .ok_or_else(|| format!("No flow with id '{id}'. Use action:\"list\"."))?;
            ask_renderer("open_flow", json!({ "id": id })).await?;
            let name = flow.get("name").and_then(Value::as_str).unwrap_or(&id);
            Ok(format!(
                "Opened {name} in the Flows view. Say so — the user's screen just changed."
            ))
        }
        "run" => {
            let id = arg_str(&args, "id").ok_or("nyra_flow action:\"run\" needs an id.")?;
            let cwd = arg_str(&args, "cwd")
                .ok_or("nyra_flow action:\"run\" needs a `cwd` — the directory the flow's nodes run in.")?;
            let inputs: Option<HashMap<String, String>> = args
                .get("inputs")
                .and_then(|v| serde_json::from_value(v.clone()).ok());

            let result = crate::commands::workflow_run(id.clone(), cwd, inputs).await;
            if let Some(error) = result.get("error").and_then(Value::as_str) {
                return Err(format!("The run failed: {error}"));
            }
            Ok(format!(
                "Finished. Execution {}. The run is in the flow's History panel.",
                result.get("executionId").and_then(Value::as_str).unwrap_or("?")
            ))
        }
        "start" => {
            let id = arg_str(&args, "id").ok_or("nyra_flow action:\"start\" needs an id.")?;
            let flow = store::load_workflow_typed(&id)
                .await
                .ok_or_else(|| format!("No flow with id '{id}'. Use action:\"list\"."))?;
            let cwd = match arg_str(&args, "cwd") {
                Some(cwd) => cwd,
                None => chat_cwd(chat_id)
                    .await
                    .ok_or("Could not tell which folder this chat is in; pass `cwd`.")?,
            };
            let inputs: HashMap<String, String> = args
                .get("inputs")
                .and_then(|v| serde_json::from_value(v.clone()).ok())
                .unwrap_or_default();
            // Asked for by name rather than left blank: a run whose prompts
            // read `{{input.week}}` as nothing goes on to do the wrong work.
            let missing: Vec<String> = flow
                .inputs
                .iter()
                .flatten()
                .filter(|i| {
                    inputs.get(&i.key).is_none_or(|v| v.trim().is_empty())
                        && i.default_value.as_deref().is_none_or(|d| d.trim().is_empty())
                })
                .map(|i| format!("{} ({})", i.key, i.label))
                .collect();
            if !missing.is_empty() {
                return Err(format!(
                    "{} needs inputs: {}. Ask the user, then start again with `inputs`.",
                    flow.name,
                    missing.join(", ")
                ));
            }
            // Defaults the caller left out, the way the run dialog fills them.
            let mut values = inputs;
            for input in flow.inputs.iter().flatten() {
                if let Some(default) = &input.default_value {
                    values.entry(input.key.clone()).or_insert_with(|| default.clone());
                }
            }
            let run = crate::workflow::engine::start_workflow(
                &id,
                &cwd,
                util::settings(),
                Some(values),
                Some(crate::workflow::types::TriggerSource::Manual),
                Some(chat_id.to_string()),
            )
            .await
            .map_err(|e| format!("Could not start it: {e}"))?;
            Ok(format!(
                "Started {name} as run {run}. It shows in this chat and its side panel. Don't wait on it: this chat is told when it pauses for the user or ends. action:\"status\" says where it is.",
                name = flow.name
            ))
        }
        "status" => {
            let run = run_arg(chat_id, &args).await?;
            let view = crate::flow_runs::view(&run)
                .await
                .ok_or_else(|| format!("No run '{run}'."))?;
            Ok(crate::flow_runs::describe(&view, chat_id))
        }
        "output" => {
            let run = run_arg(chat_id, &args).await?;
            let step = arg_str(&args, "step").ok_or("nyra_flow action:\"output\" needs a `step`.")?;
            let view = crate::flow_runs::view(&run)
                .await
                .ok_or_else(|| format!("No run '{run}'."))?;
            crate::flow_runs::step_output(&view, &step)
        }
        "runs" => {
            let id = arg_str(&args, "id").ok_or("nyra_flow action:\"runs\" needs the flow's id.")?;
            Ok(crate::flow_runs::history(&id).await)
        }
        "continue" => {
            let run = run_arg(chat_id, &args).await?;
            let approve = args.get("approve").and_then(Value::as_bool).unwrap_or(true);
            let output = args.get("output").and_then(Value::as_str).map(str::to_string);
            crate::flow_runs::continue_run(&run, output, approve)
        }
        "stop" => {
            let run = run_arg(chat_id, &args).await?;
            if crate::workflow::engine::snapshot(&run).is_none() {
                return Err(format!("Run {run} is not running."));
            }
            crate::workflow::engine::abort_workflow(&run);
            Ok(format!("Stopped run {run}."))
        }
        "delete" => {
            let id = arg_str(&args, "id").ok_or("nyra_flow action:\"delete\" needs an id.")?;
            if store::load_workflow(&id).await.is_none() {
                return Err(format!("No flow with id '{id}'."));
            }
            let result = crate::commands::workflow_delete(id.clone()).await;
            if let Some(error) = result.get("error").and_then(Value::as_str) {
                return Err(format!("Could not delete: {error}"));
            }
            Ok(format!("Deleted {id}."))
        }
        other => Err(format!(
            "Unknown action '{other}'. nyra_flow takes list, read, write, run, open or delete."
        )),
    }
}

// ---------------------------------------------------------------------------
// nyra_update
// ---------------------------------------------------------------------------

/// Check only.
///
/// Installing calls `app.restart()`, which kills the CLI child that made this
/// call — the tool would never return and the reply would stop mid-sentence.
/// So the model reports, and the link it is handed is what the user presses.
async fn update_tool() -> Result<String, String> {
    let app = util::app_handle().ok_or("Nyra is still starting up.")?;
    let info = crate::updates::check(app).await?;

    if !info.available {
        return Ok(format!("Nyra {} is the latest version.", info.current));
    }

    // Light the badge the app already has, so this agrees with the UI.
    util::emit("nyra:update-available", json!({ "version": info.version }));

    Ok(format!(
        "Nyra {new} is out — this is {current}.{notes}\n\nOffer it as [update and restart](nyra://update): that renders as a button. Do not try to install it yourself; installing restarts Nyra and would cut this conversation off mid-reply.",
        new = info.version,
        current = info.current,
        notes = if info.notes.trim().is_empty() {
            String::new()
        } else {
            format!("\n\nRelease notes:\n{}", info.notes.trim())
        }
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn node(id: &str, kind: &str) -> Value {
        json!({ "id": id, "label": id, "position": { "x": 0, "y": 0 }, "data": { "type": kind } })
    }

    fn flow(nodes: Value, edges: Value) -> Value {
        json!({ "id": "wf-1", "name": "T", "nodes": nodes, "edges": edges,
                "createdAt": 1, "updatedAt": 1 })
    }

    /// The load-bearing one. These eight ship inside the binary and are what a
    /// model will copy from, so a validator that rejects any of them is wrong
    /// about the schema rather than right about the flow.
    #[test]
    fn every_shipped_template_passes_its_own_validator() {
        let templates = crate::workflow::store::built_in_templates();
        assert_eq!(templates.len(), 8, "the template set changed");
        for template in templates {
            let id = template.get("id").and_then(Value::as_str).unwrap_or("?");
            if let Err(errors) = validate_flow(template) {
                panic!("built-in template {id} fails validation: {errors:?}");
            }
        }
    }

    /// What `workflow_import` lets through today: the three keys are present,
    /// so it saves, draws an empty canvas, and fails much later with
    /// "Workflow not found".
    #[test]
    fn rejects_the_shape_that_imports_and_then_fails_at_run_time() {
        let bad = json!({ "id": "wf-1", "name": "T", "nodes": "hello", "edges": [] });
        let errors = validate_flow(&bad).unwrap_err();
        assert!(errors[0].contains("does not match the flow schema"), "{errors:?}");
    }

    #[test]
    fn names_every_missing_field_at_once() {
        let errors = validate_flow(&json!({ "name": "T" })).unwrap_err();
        // One round trip per mistake is what this avoids.
        assert_eq!(errors.len(), 3);
        for field in ["id", "nodes", "edges"] {
            assert!(errors.iter().any(|e| e.contains(field)), "{field}: {errors:?}");
        }
    }

    #[test]
    fn catches_an_edge_that_goes_nowhere() {
        let f = flow(
            json!([node("a", "prompt")]),
            json!([{ "id": "e1", "source": "a", "target": "ghost" }]),
        );
        let errors = validate_flow(&f).unwrap_err();
        assert!(errors.iter().any(|e| e.contains("'ghost'")), "{errors:?}");
    }

    #[test]
    fn catches_a_branch_handle_the_engine_will_never_take() {
        // 'maybe' saves, draws, and is silently never followed.
        let f = flow(
            json!([node("c", "condition"), node("a", "prompt")]),
            json!([{ "id": "e1", "source": "c", "target": "a", "sourceHandle": "maybe" }]),
        );
        let errors = validate_flow(&f).unwrap_err();
        assert!(errors.iter().any(|e| e.contains("yes and no")), "{errors:?}");
    }

    #[test]
    fn catches_a_handle_on_a_node_that_has_no_branches() {
        let f = flow(
            json!([node("p", "prompt"), node("q", "prompt")]),
            json!([{ "id": "e1", "source": "p", "target": "q", "sourceHandle": "yes" }]),
        );
        let errors = validate_flow(&f).unwrap_err();
        assert!(
            errors.iter().any(|e| e.contains("only condition and loop")),
            "{errors:?}"
        );
    }

    #[test]
    fn accepts_the_handles_that_are_real() {
        for (kind, handles) in [("condition", ["yes", "no"]), ("loop", ["body", "exit"])] {
            for handle in handles {
                let f = flow(
                    json!([node("s", kind), node("t", "prompt")]),
                    json!([{ "id": "e1", "source": "s", "target": "t", "sourceHandle": handle }]),
                );
                assert!(validate_flow(&f).is_ok(), "{kind}/{handle}");
            }
        }
    }

    /// `label` is the legacy way of naming a handle and is still read by the
    /// engine, so the validator has to judge it the same way.
    #[test]
    fn judges_a_legacy_label_handle_like_a_real_one() {
        let f = flow(
            json!([node("c", "condition"), node("a", "prompt")]),
            json!([{ "id": "e1", "source": "c", "target": "a", "label": "maybe" }]),
        );
        assert!(validate_flow(&f).is_err());
    }

    #[test]
    fn catches_two_nodes_sharing_an_id() {
        let f = flow(json!([node("a", "prompt"), node("a", "script")]), json!([]));
        let errors = validate_flow(&f).unwrap_err();
        assert!(errors.iter().any(|e| e.contains("share an id")), "{errors:?}");
    }

    #[test]
    fn refuses_a_flow_with_no_nodes() {
        let errors = validate_flow(&flow(json!([]), json!([]))).unwrap_err();
        assert!(errors.iter().any(|e| e.contains("at least one node")), "{errors:?}");
    }

    /// The link form is what the model is told to write, and the renderer
    /// matches on it. Pinning it here means the two cannot drift silently.
    #[test]
    fn the_flow_link_is_the_scheme_the_renderer_parses() {
        assert_eq!(flow_link("wf-9", "Nightly"), "[Nightly](nyra://flow/wf-9)");
    }

    /// Both outcomes of the bridge, in one test on purpose: `PENDING` is a
    /// process-wide map, and as two tests they raced — whichever ran second
    /// picked "a parked request" off the map and answered the *other* one,
    /// so the timeout case passed and the delivery case hung.
    #[tokio::test]
    async fn the_bridge_delivers_an_answer_and_gives_up_without_one() {
        let waiting = tokio::spawn(async { ask_renderer("state", json!({})).await });
        // Long enough for the emit to land and the sender to park itself.
        tokio::time::sleep(Duration::from_millis(50)).await;
        let id = PENDING.lock().keys().next().cloned().expect("a parked request");
        deliver_response(&id, json!({ "summaryOpen": true }));
        let answered = waiting.await.unwrap().unwrap();
        assert_eq!(answered.get("summaryOpen"), Some(&json!(true)));
        assert!(PENDING.lock().is_empty(), "the answered request was not cleared");

        // Nothing is listening now, so this is the path that keeps a wedged
        // window from holding the whole turn open behind it.
        let started = std::time::Instant::now();
        let gave_up = ask_renderer("state", json!({})).await;
        assert!(gave_up.unwrap_err().contains("did not answer"));
        assert!(started.elapsed() >= RENDERER_TIMEOUT);
        assert!(PENDING.lock().is_empty(), "the timed-out request was not cleared");
    }

    #[test]
    fn a_late_answer_to_a_forgotten_question_is_dropped() {
        deliver_response("never-asked", json!({ "ok": true }));
    }

    #[test]
    fn a_second_system_is_refused_until_the_user_says_so() {
        let project = std::path::Path::new("/repo");
        let entry = |name: &str, root: &str| crate::design_systems::SystemEntry {
            id: "s_1".into(),
            name: name.into(),
            root: root.into(),
            project: project.into(),
            updated_at: String::new(),
            previous_roots: vec![],
            project_skill: false,
        };
        assert_eq!(system_exists(project, &[]), None);
        let one = system_exists(project, &[entry("Closeup", "/repo/design")]).unwrap();
        assert!(one.starts_with("This project already has a design system: \"Closeup\", in the repo at /repo/design."));
        assert!(one.contains("anyway:true"));
        let two = system_exists(project, &[entry("Closeup", "/repo/design"), entry("Docs", "/Users/me/.nyra/designs/systems/docs-s_2")]).unwrap();
        assert!(two.contains("2 design systems"));
        assert!(two.contains("\"Docs\", in Nyra's folder at"));
        assert!(check_no_system(std::path::Path::new("/nowhere/at/all"), &json!({})).is_ok());
        assert!(check_no_system(project, &json!({ "anyway": true })).is_ok());
    }

    #[tokio::test]
    async fn tools_list_carries_exactly_the_seven() {
        let listed = handle("chat", json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" })).await;
        let tools = listed["result"]["tools"].as_array().unwrap();
        let names: Vec<&str> = tools.iter().map(|t| t["name"].as_str().unwrap()).collect();
        assert_eq!(names, ["nyra_ui", "nyra_design", "nyra_flow", "nyra_agent", "nyra_update", "nyra_secret", "nyra_chat"]);
        // Every one of these rides in every turn, so the schemas stay small on
        // purpose. If this trips, move a catalogue into a result. It was 4000
        // until nyra_agent, which is a fifth tool rather than a catalogue and
        // costs about 120 tokens a turn on its own. 4600 until nyra_flow learnt
        // to follow its runs — start, status, output, runs, continue, stop —
        // which is about 50 more. 4800 until nyra_secret, a sixth tool for the
        // same reason as nyra_agent, at about 155 tokens. 5500 until nyra_chat,
        // a seventh for the same reason again, at about 200.
        let weight = serde_json::to_string(&tool_schemas()).unwrap().len();
        println!("  tool schemas    {weight:>5} chars  ~{:>4} tokens", weight / 4);
        assert!(weight < 6300, "tool schemas grew to {weight} bytes");
    }

    #[tokio::test]
    async fn design_actions_say_what_they_need_rather_than_failing_vaguely() {
        // Each of these is a message the model reads and acts on, so the text
        // has to name the missing argument.
        let no_action = design_tool("chat", json!({})).await.unwrap_err();
        assert!(no_action.contains("action"), "{no_action}");

        let no_name = design_tool("chat", json!({ "action": "create", "project": "/p" }))
            .await
            .unwrap_err();
        assert!(no_name.contains("name"), "{no_name}");

        // `render` with no design errors before it asks the app anything, which
        // is what keeps this test out of the shared PENDING map.
        let no_design = design_tool("chat", json!({ "action": "render" })).await.unwrap_err();
        assert!(no_design.contains("list"), "{no_design}");

        let bogus = design_tool("chat", json!({ "action": "teleport" })).await.unwrap_err();
        assert!(bogus.contains("list, create, render"), "{bogus}");
    }

    #[test]
    fn a_render_summary_leads_with_the_paths_and_keeps_the_warnings() {
        let answer = json!({
            "ok": true,
            "artboards": [
                { "id": "main", "name": "Billing — desktop", "width": 1280, "height": 840,
                  "png": "/tmp/nyra-designs-1/main@2x.png" }
            ],
            "issues": [
                { "severity": "warning", "code": "raw-literal", "message": "\"gap\" is 12" }
            ]
        });
        let text = render_summary("Billing", &answer);
        assert!(text.contains("/tmp/nyra-designs-1/main@2x.png"), "{text}");
        assert!(text.contains("1280x840"), "{text}");
        // The warnings are the other half of the answer and must not be dropped.
        assert!(text.contains("raw-literal"), "{text}");
        // And it is told to look before describing.
        assert!(text.contains("Look at each PNG"), "{text}");
        // The chip is the handoff; a PNG in chat is on request only.
        assert!(text.contains("as a chip"), "{text}");
        assert!(text.contains("not as an image"), "{text}");
    }

    // An old file renders fine from its upgraded copy, which is exactly why
    // Claude has to be told: its edits would still land in the old format.
    #[test]
    fn open_comments_say_what_they_are_on_and_where_to_edit() {
        let all = vec![
            json!({ "id": "c_1", "n": 1, "status": "open", "text": "Say Allow", "file": "/r/design/screens/settings.nyui.json",
                    "rel": "screens/settings.nyui.json", "artboardId": "settings",
                    "anchor": { "label": "Grant access", "origin": { "scope": "Button", "id": "label", "file": "components/button.nyui.json" } } }),
            json!({ "id": "c_2", "n": 2, "status": "resolved", "text": "Done already" }),
            json!({ "id": "c_3", "n": 3, "status": "open", "text": "Too much air", "file": "/d.nyui.json", "artboardId": "a",
                    "anchor": { "label": "a", "origin": null },
                    "replies": [{ "by": "claude", "text": "Halved the padding" }, { "by": "you", "text": "Now it's cramped" }] })
        ];
        let out = comments_summary("Closeup", &all);
        assert!(out.starts_with("Open comments on \"Closeup\" (2):"));
        // On a variant, an inherited node is edited in the artboard it comes from.
        let variant = vec![json!({ "id": "c_4", "n": 4, "status": "open", "text": "Shorter", "file": "/d.nyui.json",
            "artboardId": "denied", "anchor": { "label": "Permissions", "inside": [], "from": "ready",
            "origin": { "scope": "denied", "id": "heading", "file": "screens/p.nyui.json" } } })];
        assert!(comments_summary("P", &variant)
            .contains("edit at: screens/p.nyui.json · ready#heading (inherited by \"denied\"; or override it in that artboard's \"set\")"));
        assert!(out.contains("c_1 · pin 1 · screens/settings.nyui.json · artboard \"settings\""));
        assert!(out.contains("edit at: components/button.nyui.json · Button#label"));
        assert!(out.contains("edit at: the artboard (the element it was on is gone)"));
        assert!(out.contains("  ↳ you (Claude): \"Halved the padding\"\n  ↳ the user: \"Now it's cramped\""));
        assert!(!out.contains("Done already"));
        assert_eq!(comments_summary("Closeup", &all[1..2]), "No open comments on \"Closeup\".");
    }

    #[test]
    fn a_render_of_an_old_file_says_to_upgrade_before_editing() {
        let answer = json!({ "ok": true, "artboards": [], "issues": [],
                             "format": { "from": 1, "to": 2, "notes": [] } });
        let text = render_summary("Billing", &answer);
        assert!(text.contains("format v1"), "{text}");
        assert!(text.contains("action:\"upgrade\""), "{text}");
        let current = json!({ "ok": true, "artboards": [], "issues": [], "format": null });
        assert!(!render_summary("Billing", &current).contains("upgrade"));
    }

    #[test]
    fn an_upgrade_summary_names_the_backup_and_the_notes() {
        let done = json!({ "ok": true, "from": 1, "to": 2, "backup": "/b/billing.v1.nyui.json",
                           "notes": ["v1 → v2: slots", "theme \"brand\" was dropped"] });
        let text = upgrade_summary("Billing", &done);
        assert!(text.contains("from format v1 to v2"), "{text}");
        assert!(text.contains("/b/billing.v1.nyui.json"), "{text}");
        assert!(text.contains("was dropped"), "{text}");
        let current = json!({ "ok": true, "current": true, "version": 2 });
        assert!(upgrade_summary("Billing", &current).contains("already format v2"));
    }

    #[tokio::test]
    async fn an_unknown_tool_is_a_tool_error_not_a_protocol_error() {
        // The call happened; it just did not work. A JSON-RPC error would read
        // as a broken server and take the session down with it.
        let answered = handle("chat", json!({
            "jsonrpc": "2.0", "id": 2, "method": "tools/call",
            "params": { "name": "nyra_teleport", "arguments": {} }
        }))
        .await;
        assert!(answered.get("error").is_none());
        assert_eq!(answered["result"]["isError"], json!(true));
        let text = answered["result"]["content"][0]["text"].as_str().unwrap();
        assert!(text.contains("nyra_ui"), "the refusal should name what is offered");
    }

    #[tokio::test]
    async fn a_notification_gets_no_reply() {
        let answered = handle("chat", json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).await;
        assert_eq!(answered, Value::Null);
    }

    #[tokio::test]
    async fn initialize_answers_with_the_servers_name() {
        let answered = handle("chat", json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize" })).await;
        assert_eq!(answered["result"]["serverInfo"]["name"], json!("nyra-app"));
        assert!(answered["result"]["capabilities"]["tools"].is_object());
    }
}
