# Pi Monorepo — Data Flow

> Generated: 2026-05-10 (HEAD `981bcc9d`)
> Sources: `codemap -deps -json packages` (static imports), `graphify-out/graph.json` (curated hyperedges)
> Regenerate: `/pi-codemaps`

Static analysis cannot directly observe runtime sequences. The flows below are *(inferred from imports)* unless explicitly grounded in a graph hyperedge — those are tagged with their confidence score.

## 1. Interactive `pi` turn — user prompt → streamed response

```mermaid
sequenceDiagram
  autonumber
  participant U as User (terminal)
  participant CLI as cli.ts → main()
  participant IM as InteractiveMode
  participant AS as AgentSession
  participant AG as Agent (pi-agent-core)
  participant AI as pi-ai stream / providers
  participant ES as EventStream
  participant Tools as Tools (read/edit/bash/...)

  U->>CLI: keystrokes / Enter
  CLI->>IM: dispatch (modes/interactive)
  IM->>AS: submit user message
  AS->>AG: agent-loop iteration
  AG->>AI: streamSimple / complete
  AI->>ES: push() chunks (SSE)
  ES-->>IM: render deltas
  AG->>Tools: tool_use dispatch
  Tools-->>AG: tool_result
  AG->>AI: continue loop
  ES-->>IM: final assistant message
  IM-->>U: rendered output
```

Citations:
- `cli.ts → main`: `packages/coding-agent/src/cli.ts` → `packages/coding-agent/src/main.ts:423`
- `InteractiveMode`: `packages/coding-agent/src/modes/interactive/interactive-mode.ts:229`
- `AgentSession`: `packages/coding-agent/src/core/agent-session.ts:244`
- `Agent` + `agent-loop`: `packages/agent/src/agent.ts`, `packages/agent/src/agent-loop.ts`
- `streamSimple` / `complete`: `packages/ai/src/stream.ts` (hyperedge `Tests targeting src/stream.js`, confidence 1.0)
- `EventStream.push()`: `packages/ai/src/utils/event-stream.ts:20` (degree 370 — universal sink)
- Tools dispatch: `packages/coding-agent/src/core/tools/index.ts` + per-tool files (`bash.ts`, `read.ts`, `edit.ts`, …)

## 2. Provider routing & request building

```mermaid
sequenceDiagram
  participant App as caller (AgentSession)
  participant API as api-registry
  participant ENV as env-api-keys
  participant MR as ModelRegistry
  participant P as Provider (anthropic / openai-* / google / ...)
  participant Net as undici / SDK
  participant ES as EventStream

  App->>MR: find(modelId)
  MR-->>App: model + provider id
  App->>API: get provider entry
  API->>ENV: resolve API key / OAuth
  App->>P: complete / streamSimple
  P->>Net: HTTP request (SSE)
  Net-->>P: chunks
  P->>ES: push normalized events
  ES-->>App: unified stream
```

Citations:
- `api-registry`: `packages/ai/src/api-registry.ts`
- `env-api-keys`: `packages/ai/src/env-api-keys.ts`
- `ModelRegistry.find()`: `packages/coding-agent/src/core/model-registry.ts:630` (degree 61)
- Provider files: `packages/ai/src/providers/{anthropic,openai-codex-responses,openai-completions,openai-responses,google,google-vertex,google-shared,azure-openai-responses,amazon-bedrock,mistral,cloudflare,faux,github-copilot/*}.ts`
- Network: `undici` (with `EnvHttpProxyAgent`, configured in `cli.ts`)

Hyperedges:
- `Provider Routing Pipeline` (confidence 0.96)
- `Streaming Event Infrastructure` (0.91)
- `Anthropic SSE Streaming Message Pipeline` (0.91, src `packages/ai/src/providers/anthropic.ts`)
- `Copilot Dynamic Request Header Pipeline` (0.88, src `packages/ai/src/providers/github-copilot/headers.ts`)

## 3. Tool execution path

```mermaid
sequenceDiagram
  participant Loop as agent-loop
  participant TR as ToolRegistry (tools/index.ts)
  participant TW as tool-definition-wrapper
  participant Tool as concrete tool (e.g. bash.ts)
  participant FS as file system / shell
  participant FMQ as FileMutationQueue

  Loop->>TR: dispatch(name, args)
  TR->>TW: validate input (typebox)
  TW->>Tool: invoke
  Tool->>FS: side effect (read/exec/edit)
  Tool->>FMQ: queue mutation (for edit/write)
  Tool-->>Loop: tool_result
```

Citations:
- Registry: `packages/coding-agent/src/core/tools/index.ts`
- Wrapper: `packages/coding-agent/src/core/tools/tool-definition-wrapper.ts`
- Tools: `bash.ts`, `read.ts` (18 imports), `edit.ts`, `edit-diff.ts`, `find.ts`, `grep.ts`, `ls.ts`, `write.ts`
- `FileMutationQueue`: `packages/coding-agent/src/core/tools/file-mutation-queue.ts`

Hyperedges:
- `Tool Dispatch Pipeline` (0.95, 8 nodes)
- `Typebox Schema-Validated Tool Pattern` (0.95, 6 nodes)
- `Tool Execution Pipeline`

## 4. Web UI render & sandbox

```mermaid
sequenceDiagram
  participant U as Browser user
  participant CP as ChatPanel
  participant AI_W as AgentInterface
  participant Store as CustomProvidersStore
  participant Backend as IndexedDB backend
  participant SB as Sandbox (RuntimeMessageRouter)

  U->>CP: input
  CP->>AI_W: render message stream
  AI_W->>Store: get(provider config)
  Store->>Backend: keys()/get
  Backend-->>Store: data
  AI_W->>SB: postMessage(runtime payload)
  SB-->>AI_W: result
  AI_W-->>U: artifact (HTML/code/PDF/...)
```

Citations:
- `ChatPanel`: `packages/web-ui/src/ChatPanel.ts`
- `AgentInterface`: `packages/web-ui/src/components/AgentInterface.ts` (14 imports)
- `CustomProvidersStore.{get,set,has}`: `packages/web-ui/src/storage/stores/custom-providers-store.ts:35,39,59` (degrees 147/113/54)
- IndexedDB backend: `packages/web-ui/src/storage/backends/indexeddb-storage-backend.ts:83`
- Sandbox router: `packages/web-ui/src/components/sandbox/RuntimeMessageRouter.ts` (hyperedge `Sandbox Runtime Message Pipeline`, confidence 1.0)

Hyperedges:
- `Sandbox Runtime Injection Pipeline` (0.96)
- `Sandbox Runtime Message Pipeline` (1.0)
- `Message Rendering Pipeline` (0.96)
- `Artifact type dispatch family` (0.97)

## 5. Side-effect channels

| Channel | Code surface |
|---|---|
| File IO (read/write/edit) | `coding-agent/src/core/tools/{read,write,edit,edit-diff}.ts` + `file-mutation-queue.ts` |
| Shell exec | `coding-agent/src/core/{exec.ts,bash-executor.ts}` + `tools/bash.ts` |
| Settings persistence | `coding-agent/src/core/settings-manager.ts:241` (degree 111) |
| Auth secrets | `coding-agent/src/core/auth-storage.ts` |
| Session storage (web) | `web-ui/src/storage/{store.ts,backends/indexeddb-storage-backend.ts,stores/*}` |
| Network (LLM SSE) | `undici` via `cli.ts` global dispatcher; provider SDKs in `packages/ai/src/providers/` |
| Telemetry | `coding-agent/src/core/telemetry.ts`, `timings.ts` |
| Render output | `tui` (`Box`, `Editor`, `Tui.requestRender`) for terminal; `lit` for web |

<!-- graph:begin -->
## Cross-cutting patterns (graph hyperedges, top by confidence)

| Pattern | Confidence | Members | Source |
|---|---:|---:|---|
| Unified Storage Layer (Store subclasses) | 1.00 | 5 | `packages/web-ui/src/storage/store.ts` |
| Sandbox Runtime Message Pipeline | 1.00 | 4 | `packages/web-ui/src/components/sandbox/RuntimeMessageRouter.ts` |
| Tests targeting `src/stream.js` (streamSimple/complete/completeSimple) | 1.00 | 7 | `packages/ai/test/google-thinking-disable.test.ts` |
| Tests targeting `openai-completions` provider module | 1.00 | 5 | `packages/ai/test/openai-completions-cache-control-format.test.ts` |
| Tests targeting `google-shared` provider module | 1.00 | 4 | `packages/ai/test/google-shared-convert-tools.test.ts` |
| `ToolDefinition` registration pattern | 1.00 | (cluster) | (cross-cutting) |
| DynamicBorder Frame Composition Pattern | 0.98 | (cluster) | tui borders |
| Theme Module as Universal Style Provider | 0.97 | (cluster) | tui/coding-agent themes |
| `rpc_protocol_stack` | 0.97 | (cluster) | `packages/coding-agent/src/modes/rpc/` |
| Custom Message Type Extension Pattern | 0.97 | (cluster) | extension API |
| Artifact type dispatch family | 0.97 | (cluster) | `packages/web-ui/src/tools/artifacts/` |
| Focusable Components (render+handleInput+focused) | 0.97 | (cluster) | tui components |
| Lifecycle Guard Cluster | 0.97 | (cluster) | (cross-cutting) |
| Provider Extensibility Cluster | 0.97 | (cluster) | `packages/ai/src/providers/` |
| Sandbox Runtime Injection Pipeline | 0.96 | (cluster) | `packages/web-ui/src/components/sandbox/` |
| Message Rendering Pipeline | 0.96 | (cluster) | render layer |
| Provider Routing Pipeline | 0.96 | 6 | `packages/ai/src/providers/` |
| Tool Dispatch Pipeline | 0.95 | 8 | `packages/coding-agent/src/core/tools/` |
| Typebox Schema-Validated Tool Pattern | 0.95 | 6 | tool definitions |
| TUI Rendering Stack | 0.95 | (cluster) | tui |
| Resource Assembly Pipeline | 0.95 | 5 | resource-loader |
| Session Lifecycle Runtime | 0.92 | 5 | `packages/coding-agent/examples/sdk/13-session-runtime.ts` |
| Anthropic SSE Streaming Message Pipeline | 0.91 | 5 | `packages/ai/src/providers/anthropic.ts` |
| Streaming Event Infrastructure | 0.91 | 5 | event-stream + providers |
| Agent Session Lifecycle Pattern | 0.90 | 6 | `packages/coding-agent/src/core/agent-session-runtime.ts` |
| Copilot Dynamic Request Header Pipeline | 0.88 | 5 | `packages/ai/src/providers/github-copilot/headers.ts` |
| Settings Durability Pattern | 0.85 | 4 | `packages/coding-agent/examples/sdk/10-settings.ts` |
<!-- graph:end -->
