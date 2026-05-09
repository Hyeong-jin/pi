# Pi Monorepo — Module Catalog

Per-package detail of all 5 packages with responsibilities, key types, and internal modules.

Graph: 5,964 nodes · 12,318 edges · 98 hyperedges (source: graphify-out/.codemap_slice.json)

---

## packages/agent (base agent abstraction)

**npm**: `@earendil-works/pi-agent-core` v0.74.0
**Role**: Stateless agent loop primitives and a thin stateful wrapper. Any specialised agent (coding, research, etc.) builds on these primitives without pulling in TUI or tool dependencies.

**Stats**: 11 source files, 5 top-level exports

**Key exports** (from `src/index.ts`):
- `agentLoop()` — stateless single-turn LLM loop driver; pure function, no side effects
- `agentLoopContinue()` — resumes an existing transcript from a prior loop result
- `Agent` class — stateful orchestrator; wraps the loop with `PendingMessageQueue` for deferred message injection
- `PendingMessageQueue.clear()` — god-node (degree 68); queued messages are cleared between turns
- `streamProxy()` — server-side SSE proxy utility for proxying LLM streams over HTTP
- `AgentTool`, `AgentEvent`, `AgentState`, `ThinkingLevel` — core discriminated types

**Internal modules**:
- `src/agent.ts` — `Agent` class + `PendingMessageQueue` (C28: Agent Class + Pending Queues, 33 nodes)
- `src/agent-loop.ts` — pure `agentLoop` / `agentLoopContinue` functions (C5 contributor)
- `src/proxy.ts` — `streamProxy` for proxying LLM SSE streams
- `src/types.ts` — shared type definitions

**Key communities**: C5 (Agent Loop Core, 289 nodes), C28 (Agent Class + Pending Queues, 33 nodes)

**Dependencies**: `@earendil-works/pi-ai`, `typebox`

---

## packages/ai (LLM provider layer)

**npm**: `@earendil-works/pi-ai` v0.74.0
**Role**: Unified LLM API with automatic model discovery and multi-provider routing. Exposes a single streaming interface; each provider is a named sub-export.

**Stats**: 133 source files; god-node `EventStream.push()` (degree 370) is the hub of all streaming output

**Key exports** (from `src/index.ts`):
- `EventStream` / `EventStream.push()` — streaming event bus; highest-degree node in the entire graph (370 edges)
- `ApiRegistry` — dynamic provider registry with model auto-discovery
- `registerBuiltins()` — registers all built-in providers (Anthropic, OpenAI, Google, Bedrock, …)
- `SessionResources` — per-session API resource bundle (model, keys, retries)
- `stream()` — unified streaming call that routes through the active provider
- Provider option types: `AnthropicOptions`, `OpenAIResponsesOptions`, `GoogleOptions`, `BedrockOptions`, `MistralOptions`, `AzureOpenAIResponsesOptions`, `OpenAICodexResponsesOptions`
- OAuth types: `OAuthProvider`, `OAuthCredentials`, `OAuthLoginCallbacks`
- `Type`, `Static` (typebox re-exports) — schema primitives used across all packages
- `diagnostics` utilities — model cost, token counting

**Sub-exports** (tree-shakeable provider modules):
- `@earendil-works/pi-ai/anthropic` — Anthropic provider + thinking display
- `@earendil-works/pi-ai/openai-responses` — OpenAI Responses API provider
- `@earendil-works/pi-ai/openai-codex-responses` — OpenAI Codex WebSocket provider (degree 54)
- `@earendil-works/pi-ai/google` / `/google-vertex` — Gemini providers
- `@earendil-works/pi-ai/mistral` — Mistral provider
- `@earendil-works/pi-ai/azure-openai-responses` — Azure OpenAI provider
- `@earendil-works/pi-ai/bedrock-provider` — Amazon Bedrock provider
- `@earendil-works/pi-ai/oauth` — OAuth flow utilities

**Internal modules**:
- `src/providers/` — 15 provider implementations
  - `register-builtins.ts` — auto-registers all built-in providers at startup
  - `faux.ts` — in-process test/faux provider (C10: Faux Provider HTTP, 170 nodes)
  - `github-copilot/` — Copilot OAuth device code flow (HE: `github_copilot_oauth_device_flow`, confidence 0.95)
  - `transform-messages.ts` — cross-provider message normalisation (H02: Message Normalisation Chain)
  - `openai-codex-responses.ts` — WebSocket-based Codex streaming (god-node, degree 54)
- `src/utils/`
  - `event-stream.ts` — `EventStream` class; `.push()` is the top god-node (H03: Streaming Event Infrastructure)
  - `oauth/` — OAuth login callbacks and token storage
  - `diagnostics.ts` — token/cost metrics
  - `validation.ts` — typebox runtime validation
  - `json-parse.ts` — partial-JSON streaming parser
- `src/api-registry.ts` — provider/model registry
- `src/models.generated.ts` — auto-generated model catalogue (via `scripts/generate-models.ts`)
- `src/stream.ts` — unified stream entry point
- `src/session-resources.ts` — per-session resource assembly (HE: `he-resource-assembly-pipeline`, confidence 0.95)
- `src/cli.ts` — standalone `pi-ai` CLI binary

**Key communities**: C10 (Faux Provider HTTP, 170 nodes), C4 (System Prompt + Message Convert, 311 nodes), C24 (Provider Compat Copilot/Google, 40 nodes)

**Dependencies**: `@anthropic-ai/sdk`, `openai`, `@google/genai`, `@mistralai/mistralai`, `@aws-sdk/client-bedrock-runtime`, `undici`, `zod`, `proxy-agent`

---

## packages/coding-agent (the actual coding agent)

**npm**: `@earendil-works/pi-coding-agent` v0.74.0
**Role**: Production coding agent CLI (`pi` binary). The largest package by far (380 source files). Assembles all other packages into a complete interactive agent with file-system tools, session management, extension API, compaction, and multiple run modes.

**Stats**: 380 source files (largest package); top god-nodes: `InteractiveMode` (degree 164), `AgentSession` (degree 113), `SettingsManager` (degree 111), `DefaultPackageManager` (degree 88), `Theme.fg()` (degree 129)

**Key exports** (from `src/index.ts`):
- `AgentSession` — master session object; orchestrates model calls, tool dispatch, compaction, and events (degree 113)
- `SettingsManager` — reads and hot-reloads `.pi/config.yaml` (degree 111)
- `SessionManager` — JSONL-based session persistence and history tree
- `ModelRegistry` — resolves model IDs to provider configs (`.find()` degree 61)
- `DefaultPackageManager` — skill/extension package resolution (degree 88; `.resolve()` degree 71)
- `DefaultResourceLoader` / `loadProjectContextFiles` — loads CLAUDE.md and project context files
- `ExtensionRunner`, `createExtensionRuntime`, `discoverAndLoadExtensions` — extension lifecycle
- `compact()`, `shouldCompact()`, `generateSummary()` — context compaction subsystem (HE: `hyperedge_compaction_subsystem`, 11 nodes, confidence 0.95)
- `createAgentSession()`, `createAgentSessionFromServices()` — SDK factory functions for programmatic usage
- Tool factories: `createBashTool()`, `createReadTool()`, `createEditTool()`, `createWriteTool()`, `createFindTool()`, `createGrepTool()`, `createLsTool()`
- `InteractiveMode` — god-node for the TUI interactive mode (degree 164)
- `runPrintMode()`, `runRpcMode()`, `RpcClient` — alternative run modes
- `Theme`, `initTheme()`, `highlightCode()` — theme system (HE: `he_theme_module_as_universal_style_provider`, confidence 0.97)
- `AuthStorage`, `FileAuthStorageBackend` — credential persistence
- `loadSkills()`, `loadSkillsFromDir()`, `formatSkillsForPrompt()` — skill discovery and prompt formatting
- `main()` — CLI entry point

**Sub-exports**:
- `@earendil-works/pi-coding-agent/hooks` — public hook API for external extensions

**Internal modules**:
- `src/core/` — 30+ modules
  - `agent-session.ts` — `AgentSession` class; session lifecycle and event bus (C19: AgentSession + Auth Storage, 70 nodes; HE: `hyperedge_session_lifecycle`, confidence 0.9)
  - `session-manager.ts` — JSONL log format, session tree, branch/fork (C0: Session Export + Persistence, 520 nodes; C20: JSONL Persistence + Streaming, 60 nodes)
  - `settings-manager.ts` — `SettingsManager`; config parsing and watchers
  - `model-registry.ts` — model ID resolution and provider dispatch
  - `package-manager.ts` — `DefaultPackageManager`; npm/bun package resolution for extensions/skills
  - `resource-loader.ts` — project context file discovery and loading (HE: `he-resource-assembly-pipeline`)
  - `skills.ts` — YAML frontmatter parsing and skill prompt formatting (C8: Find Tool + Skill Parsing, 232 nodes)
  - `sdk.ts` — `createAgentSession*` factory surface for programmatic use
  - `auth-storage.ts` — credential storage backends
  - `event-bus.ts` — typed `EventBus` with `EventBusController`
  - `compaction/` — `compact()`, `findCutPoint()`, `generateBranchSummary()` (HE: `hyperedge_compaction_subsystem`)
  - `extensions/` — `ExtensionRunner`, loader, runner, type definitions for the extension API (C7: Extension Binding System, 255 nodes; C29: Extension API + Core, 32 nodes)
  - `tools/` — tool implementations
    - `bash.ts` — bash execution with sandboxing (C14: Bash Execution + Compaction, 116 nodes)
    - `read.ts`, `write.ts`, `edit.ts` — file R/W with lockfile safety (HE: `he-file-mutation-safety`, confidence 0.93)
    - `find.ts`, `grep.ts`, `ls.ts` — filesystem search
    - `file-mutation-queue.ts` — concurrency-safe file mutation queue
    - `truncate.ts` — output truncation utilities
  - `system-prompt.ts` — system prompt assembly (C4: System Prompt + Message Convert, 311 nodes)
  - `export-html/` — HTML export pipeline with marked + highlight.js (HE: `hyperedge_html_export_pipeline`; `template.js` degree 55)
  - `footer-data-provider.ts` — git branch and extension status for TUI footer (C26: Git Watcher + Footer, 34 nodes)
  - `diagnostics.ts`, `telemetry.ts` — runtime metrics
  - `prompt-templates.ts` — slot-based prompt template system (C9: Prompt Templates + Frontmatter, 184 nodes)
- `src/modes/`
  - `interactive/` — `InteractiveMode` (degree 164); full TUI session loop
    - `interactive-mode.ts` — main interactive loop; assembles all TUI components
    - `components/` — 20+ UI components (ArminComponent, FooterComponent, ToolExecutionComponent, etc.)
    - `theme/` — `Theme` singleton with `.fg()` (degree 129), `.bold()` (degree 52); JSON theme files
  - `print-mode.ts` — non-interactive single-shot print mode
  - `rpc/` — JSON-RPC server mode; `RpcClient`, `rpc-mode.ts`, `rpc-types.ts` (C3: Runtime + Session Creation, 366 nodes)
- `src/cli.ts` — CLI argument parsing and bootstrap (HE: `hyperedge_cli_bootstrap`, 7 nodes, confidence 0.85)
- `src/main.ts` — `main()` entry point (degree 47)
- `src/config.ts` — `getAgentDir()`, `VERSION` constants
- `src/migrations.ts` — session format migration logic

**Key communities**: C0 (Session Export + Persistence, 520 nodes), C3 (Runtime + Session Creation, 366 nodes), C4 (System Prompt + Message Convert, 311 nodes), C5 (Agent Loop Core, 289 nodes), C7 (Extension Binding System, 255 nodes), C8 (Find Tool + Skill Parsing, 232 nodes), C9 (Prompt Templates + Frontmatter, 184 nodes), C14 (Bash Execution + Compaction, 116 nodes), C19 (AgentSession + Auth Storage, 70 nodes)

**Dependencies**: `@earendil-works/pi-agent-core`, `@earendil-works/pi-ai`, `@earendil-works/pi-tui`, `glob`, `ignore`, `yaml`, `diff`, `marked`, `uuid`, `proper-lockfile`, `jiti`

---

## packages/tui (terminal UI framework)

**npm**: `@earendil-works/pi-tui` v0.74.0
**Role**: Differential-rendering terminal UI library. Provides the layout, component, and input infrastructure that `coding-agent`'s interactive mode is built on. Designed to be reusable outside of Pi.

**Stats**: 54 source files; god-nodes: `Box.addChild()` (degree 93), `TUI.requestRender()` (degree 84), `Editor` (degree 78)

**Key exports** (from `src/index.ts`):
- `TUI` — main TUI controller; `.requestRender()` is a high-degree god-node (degree 84); manages differential render loop
- `Container`, `Component`, `Focusable` — layout and component interfaces
- `Box` — core layout primitive; `.addChild()` (degree 93) is the most-called method in TUI (HE: `he_component_interface_implementors`, confidence 0.97)
- `Editor` / `EditorOptions` / `EditorTheme` — multi-line text editor component (degree 78; C12: Editor Component, 152 nodes)
- `Input` — single-line input field
- `Markdown` / `MarkdownTheme` — Markdown renderer component
- `SelectList` / `SelectListTheme` — scrollable selection list
- `SettingsList` — key-value settings list component
- `Loader`, `CancellableLoader` — animated loading indicators
- `Text`, `TruncatedText`, `Spacer` — text display primitives
- `Image` / `ImageOptions` — inline terminal image rendering (Kitty + iTerm2 protocols)
- `ProcessTerminal`, `Terminal` — terminal abstraction over stdout/stdin
- `StdinBuffer` — batch stdin splitting for keyboard input
- `Key`, `parseKey()`, `matchesKey()`, `decodeKittyPrintable()` — keyboard event parsing (Kitty protocol support)
- `KeybindingsManager`, `TUI_KEYBINDINGS`, `getKeybindings()` — configurable keybinding system
- `CombinedAutocompleteProvider`, `AutocompleteProvider` — pluggable autocomplete API (C16: TUI Autocomplete Testing, 107 nodes; C17: Path Autocomplete Engine, 90 nodes)
- `fuzzyFilter()`, `fuzzyMatch()` — fuzzy text matching for autocomplete
- Terminal image utilities: `renderImage()`, `encodeKitty()`, `encodeITerm2()`, `detectCapabilities()`, `getImageDimensions()`
- Text utilities: `truncateToWidth()`, `visibleWidth()`, `wrapTextWithAnsi()`

**Internal modules**:
- `src/tui.ts` — `TUI` class + `Container`; differential rendering loop, overlay system, cursor management
- `src/components/` — 12 reusable components
  - `box.ts` — `Box`; flex-like layout container (HE: `he_component_interface_implementors`)
  - `editor.ts` — `Editor`; multi-line editor with undo stack and kill-ring
  - `markdown.ts` — `Markdown`; wraps `marked` for terminal rendering
  - `select-list.ts` — `SelectList`; scrollable item list
  - `image.ts` — `Image`; protocol-aware image rendering
- `src/terminal-image.ts` — Kitty/iTerm2 protocol encoding and capability detection
- `src/terminal.ts` — `ProcessTerminal` wrapping `process.stdout`/`process.stdin`
- `src/stdin-buffer.ts` — `StdinBuffer`; batches stdin events for frame-rate control
- `src/keys.ts` — keyboard event parsing including Kitty protocol extensions
- `src/keybindings.ts` — `KeybindingsManager`; JSON-configurable keybinding map
- `src/autocomplete.ts` — `CombinedAutocompleteProvider`; slash-command and path autocomplete
- `src/undo-stack.ts`, `src/kill-ring.ts` — editor history primitives
- `src/fuzzy.ts` — fuzzy match scoring
- `src/utils.ts` — ANSI-aware text utilities
- `src/editor-component.ts` — `EditorComponent` interface (for custom editor plugins)

**Key communities**: C1 (UI Rendering Utilities, 438 nodes), C12 (Editor Component, 152 nodes), C16 (TUI Autocomplete Testing, 107 nodes), C17 (Path Autocomplete Engine, 90 nodes), C21 (TUI Components Box/ANSI, 60 nodes)

**Dependencies**: `chalk`, `marked`, `mime-types`, `get-east-asian-width` (CJK width), `koffi` (optional, native clipboard/image)

---

## packages/web-ui (web app)

**npm**: `@earendil-works/pi-web-ui` v0.74.0
**Role**: Reusable Lit-based web component library for AI chat interfaces. Provides the full browser-side UI: message rendering, storage layer, artifact sandbox, tool renderers, dialogs, and provider management. Consumes `@earendil-works/pi-ai` and `@earendil-works/pi-tui` (for shared types).

**Stats**: 73 source files; god-nodes: `CustomProvidersStore.get()` (degree 147), `.set()` (degree 113), `.has()` (degree 75); `IndexedDBStorageBackend.keys()` (degree 54)

**Key exports** (from `src/index.ts`):
- `ChatPanel` — top-level chat interface component
- `AgentInterface` — agent lifecycle management component
- `MessageList`, `MessageEditor` — core message display and editing
- `AssistantMessage`, `UserMessage`, `ToolMessage`, `AbortedMessage` — message type components
- `registerMessageRenderer()`, `getMessageRenderer()` — plugin-style message renderer registry (HE: `he_custom_message_extension_pattern`, confidence 0.97)
- `StreamingMessageContainer` — streaming token display with progressive rendering
- `ThinkingBlock` — displays extended thinking / reasoning tokens
- `AppStorage`, `getAppStorage()`, `setAppStorage()` — singleton storage access point (HE: `dialog_appstorage_consumers`, 7 nodes, confidence 0.95)
- `Store` — base class for reactive stores over `StorageBackend`
- `IndexedDBStorageBackend` — browser IndexedDB storage adapter
- `CustomProvidersStore` — manages custom LLM provider configs (top god-node cluster)
- `ProviderKeysStore` — encrypted API key storage
- `SessionsStore` — session history persistence
- `SettingsStore` — user preference persistence
- Artifact components: `ArtifactsPanel`, `HtmlArtifact`, `SvgArtifact`, `MarkdownArtifact`, `ImageArtifact`, `TextArtifact` (HE: `HE-01` Artifact Lifecycle, confidence 0.96)
- `SandboxIframe`, `SandboxRuntimeProvider` — sandboxed iframe execution environment (HE: `sandbox_message_pipeline`, 4 nodes, confidence 1.0)
- Sandbox providers: `ArtifactsRuntimeProvider`, `AttachmentsRuntimeProvider`, `ConsoleRuntimeProvider`, `FileDownloadRuntimeProvider`
- Tool renderers: `DefaultRenderer`, `BashRenderer`, `CalculateRenderer`, `GetCurrentTimeRenderer` (HE: `HE-02` Tool Renderer Plugin System, confidence 0.96)
- `registerToolRenderer()`, `renderTool()` — tool renderer plugin API
- `ArtifactElement`, `ArtifactPill` — artifact UI affordances
- Dialogs: `ModelSelector`, `SettingsDialog`, `CustomProviderDialog`, `SessionListDialog`, `PersistentStorageDialog`, `ApiKeyPromptDialog`, `AttachmentOverlay`
- `createJavaScriptReplTool()`, `createExtractDocumentTool()` — built-in tool definitions
- `applyProxyIfNeeded()`, `createStreamFn()` — CORS proxy utilities (for browser → API)
- `i18n`, `setLanguage()` — internationalisation (C11: Web-UI Dialogs + Settings, 158 nodes)
- `loadAttachment()`, `convertAttachments()` — file attachment utilities
- `formatCost()`, `formatUsage()` — cost/usage display formatting

**Internal modules**:
- `src/ChatPanel.ts` — top-level orchestrator; assembles all panels
- `src/components/` — 14 components
  - `Messages.ts` — message type system and discriminated union
  - `message-renderer-registry.ts` — plugin registry for custom message types
  - `MessageList.ts` — virtual-scroll message list
  - `SandboxedIframe.ts` — sandboxed iframe with postMessage bridge (HE: `he_sandbox_runtime_pipeline`, confidence 0.96)
  - `sandbox/` — 5 runtime providers (Artifacts, Attachments, Console, FileDownload, RuntimeMessageBridge)
- `src/storage/`
  - `app-storage.ts` — `AppStorage` singleton; root data access point
  - `store.ts` — `Store<T>` reactive base class
  - `backends/` — `IndexedDBStorageBackend` (god-node cluster, C22: Session Selector + Tree, 55 nodes)
  - `stores/` — 4 domain stores (CustomProviders, ProviderKeys, Sessions, Settings)
- `src/tools/`
  - `artifacts/` — artifact lifecycle: element, pill, panel, type renderers (HE: `HE-03` Artifact Type Dispatch)
  - `renderers/` — per-tool renderer components
  - `renderer-registry.ts` — `registerToolRenderer` plugin map
  - `javascript-repl.ts` — JavaScript REPL tool definition
  - `extract-document.ts` — document extraction tool (PDF, DOCX, spreadsheets)
- `src/dialogs/` — 8 dialog components for settings, model selection, storage, API keys
- `src/utils/`
  - `proxy-utils.ts` — CORS proxy detection and stream factory
  - `auth-token.ts` — browser-side auth token management (C18: OAuth Login Flow, 75 nodes)
  - `i18n.ts` — translations map and language switcher
  - `attachment-utils.ts`, `format.ts` — helpers

**Key communities**: C1 (UI Rendering Utilities, 438 nodes), C11 (Web-UI Dialogs + Settings, 158 nodes), C18 (OAuth Login Flow, 75 nodes), C22 (Session Selector + Tree, 55 nodes), C23 (HTML Export Template, 51 nodes)

**Dependencies**: `lit`, `@mariozechner/mini-lit`, `@earendil-works/pi-ai`, `@earendil-works/pi-tui`, `pdfjs-dist`, `docx-preview`, `jszip`, `xlsx`, `ollama`, `@lmstudio/sdk`, `lucide`

---

## Module Layer Classification

| Layer | Package | Role |
|---|---|---|
| **Foundation** | `agent` | Base agent loop abstraction; no domain knowledge |
| **Provider** | `ai` | LLM routing, streaming, and provider normalisation |
| **Application** | `coding-agent` | Complete coding agent with tools, sessions, modes, extensions |
| **Presentation / TUI** | `tui` | Terminal layout, differential rendering, keyboard input |
| **Presentation / Web** | `web-ui` | Browser chat UI, storage, artifact sandbox, tool renderers |

---

## Cross-Package Dependency Flow

```
coding-agent ──→ tui          (473 edges: UI components, interactive mode)
coding-agent ──→ ai           (362 edges: LLM calls, provider types)
coding-agent ──→ web-ui       (339 edges: HTML export, web UI components)
web-ui       ──→ ai           (114 edges: provider types, streaming)
coding-agent ──→ agent        ( 92 edges: agent loop, Agent class)
tui          ──→ ai           ( 63 edges: model types, streaming)
tui          ──→ web-ui       ( 44 edges: shared UI types)
agent        ──→ ai           ( 27 edges: provider types)
```

`coding-agent` is the integration hub: it is the only package that depends on all others.
`ai` has no upward dependencies; it is a pure leaf provider layer.
`agent` depends only on `ai` (for provider types).

---

## Cross-References

- Architecture overview: `overview.md` (pending)
- Dependencies graph: `dependencies.md` (pending)
- Graph source: `graphify-out/graph.json` (5,964 nodes, 12,318 edges)
- Codemap slice: `graphify-out/.codemap_slice.json`
