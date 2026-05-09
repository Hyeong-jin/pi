# Pi Entry Points — How to Invoke Pi

Pi exposes multiple entry surfaces depending on integration mode.

---

## 1. CLI (interactive terminal)

**Invocation**: `pi` (binary defined in `packages/coding-agent/package.json` `bin.pi` field → `dist/cli.js`)

**Entry file**: `packages/coding-agent/src/cli.ts` (L1–L22)

**Bootstrap chain** (graph hyperedge `hyperedge_cli_bootstrap`: "CLI Bootstrap Chain (bun → cli → args → session)"):

| Step | Node ID | File | Symbol |
|------|---------|------|--------|
| 1 | `bun_cli_entry` | `packages/coding-agent/src/bun/cli.ts` | Compiled binary entry (`#!/usr/bin/env node`) |
| 2 | `bun_restore_sandbox_env` | `packages/coding-agent/src/bun/restore-sandbox-env.ts` | `restoreSandboxEnv()` — recovers `process.env` in Bun sandbox |
| 3 | `bun_register_bedrock` | `packages/coding-agent/src/bun/register-bedrock.ts` | AWS Bedrock provider registration |
| 4 | `cli_main_entry` | `packages/coding-agent/src/cli.ts` L22 | `main(process.argv.slice(2))` |
| 5 | `cli_args_parseargs` | `packages/coding-agent/src/cli/args.ts` | `parseArgs()` |
| 6 | `cli_initial_message_buildinitial` | `packages/coding-agent/src/cli/initial-message.ts` | `buildInitialMessage()` |
| 7 | `cli_file_processor_processfilearguments` | `packages/coding-agent/src/cli/file-processor.ts` | `processFileArguments()` |

**Mode resolution** (`packages/coding-agent/src/main.ts` L96–L109):

```
resolveAppMode(parsed, stdinIsTTY) → "interactive" | "print" | "json" | "rpc"
```

- No flags, stdin is TTY → **interactive**
- `-p "prompt"` or stdin is not TTY → **print**
- `--mode rpc` → **rpc**
- `--mode json` → **json**

**Modes**:
- Interactive (default) — TUI session via `InteractiveMode` (`packages/coding-agent/src/modes/interactive/interactive-mode.ts`)
- Non-interactive (`-p "prompt"`) — one-shot text output via `runPrintMode()`
- RPC mode (`--mode rpc`) — JSONL subprocess protocol via `runRpcMode()`
- JSON mode (`--mode json`) — JSON event stream via `runPrintMode()` with `mode: "json"`

---

## 2. SDK (programmatic Node.js use)

**Package**: `@earendil-works/pi-coding-agent`

**Entry**: `import { createAgentSession } from '@earendil-works/pi-coding-agent'`

**Function**: `createAgentSession()` at `packages/coding-agent/src/core/sdk.ts` L193

**Graph node**: `sdk` — "Public SDK entry point: wires together ResourceLoader, SessionManager, SettingsManager, ModelRegistry, and tools to produce an AgentSession"

**Graph hyperedge**: `he-session-bootstrap` (confidence: 0.96) — `createAgentSession` is the assembly root coordinating:
- `ResourceLoader` — skills, extensions, prompt templates, themes, context files
- `SessionManager` — session persistence and restore
- `SettingsManager` — configuration
- tool factory instantiation (`createCodingTools`, `createReadOnlyTools`, etc.)

**Key options** (`CreateAgentSessionOptions`, L33–L80):

| Option | Type | Description |
|--------|------|-------------|
| `cwd` | `string` | Working directory (default: `process.cwd()`) |
| `model` | `Model<any>` | LLM model to use |
| `thinkingLevel` | `ThinkingLevel` | Reasoning depth (`off`/`minimal`/`low`/`medium`/`high`/`xhigh`) |
| `tools` | `string[]` | Allowlist of enabled tool names |
| `customTools` | `ToolDefinition[]` | Additional custom tools |
| `noTools` | `"all" \| "builtin"` | Suppress default tools |
| `sessionManager` | `SessionManager` | Session backend (use `SessionManager.inMemory()` for stateless) |
| `resourceLoader` | `ResourceLoader` | Custom resource loader |

**Returns**: `CreateAgentSessionResult` (L83–L90) with `session: AgentSession`, `extensionsResult`, optional `modelFallbackMessage`

**Minimal example** (from `packages/coding-agent/docs/sdk.md`):

```typescript
import { createAgentSession } from '@earendil-works/pi-coding-agent';

const { session } = await createAgentSession();
session.subscribe((event) => { /* handle events */ });
await session.prompt("What files are in the current directory?");
```

**Reference docs**: `packages/coding-agent/docs/sdk.md`

---

## 3. RPC mode (subprocess + JSONL)

**Invocation**: `pi --mode rpc [options]`

**Entry**: `packages/coding-agent/src/modes/rpc/rpc-mode.ts` L48 — `runRpcMode(runtimeHost)`

**Protocol**: Line-delimited JSON (JSONL) over stdin/stdout. Split records on `\n` only (not Unicode separators U+2028/U+2029).

**Message types**:
- **Commands** (stdin): JSON objects with `type` field and optional `id` for correlation
- **Responses** (stdout): `{ type: "response", command, success, data?, error? }`
- **Events** (stdout): `AgentSessionEvent` objects streamed as JSON lines

**Key commands** (from `packages/coding-agent/docs/rpc.md`):
- `prompt` — send a user message to the agent
- Session management, model switching, abort

**Sub-files**:
- `packages/coding-agent/src/modes/rpc/rpc-types.ts` — `RpcCommand`, `RpcResponse`, `RpcSessionState` type definitions
- `packages/coding-agent/src/modes/rpc/jsonl.ts` — `attachJsonlLineReader()`, `serializeJsonLine()`
- `packages/coding-agent/src/modes/rpc/rpc-client.ts` — TypeScript subprocess client reference implementation

**Use case**: Language-agnostic embedding — Python, Go, Rust or any runtime that can spawn a subprocess and read/write JSONL.

**Reference docs**: `packages/coding-agent/docs/rpc.md`

---

## 4. JSON event stream

**Invocation**: `pi --mode json -p "prompt"`

**Entry**: `packages/coding-agent/src/modes/print-mode.ts` L32 — `runPrintMode(runtime, { mode: "json", ... })`

**Output**: JSONL stream of `AgentSessionEvent` objects to stdout, one event per line.

**Routing** (`packages/coding-agent/src/main.ts` L714):

```typescript
const exitCode = await runPrintMode(runtime, {
  mode: toPrintOutputMode(appMode),  // "json" when --mode json
  messages: parsed.messages,
  initialMessage,
  initialImages,
});
```

**Use case**: CI/CD pipelines, automation scripts, structured output ingestion.

---

## 5. Web UI

**Package**: `packages/web-ui/`

**Entry**: `packages/web-ui/src/index.ts` — exports `ChatPanel`, `AgentInterface`, and web component primitives

**Architecture**: Lit web components + IndexedDB storage backend (`IndexedDBStorageBackend`), communicates with `@earendil-works/pi-ai` and `@earendil-works/pi-agent-core` directly (no subprocess).

**Key exports** (`packages/web-ui/src/index.ts`):
- `ChatPanel` — main chat interface component
- `AgentInterface` — agent interaction wrapper
- `IndexedDBStorageBackend` — browser-native session persistence

**Use case**: Browser-based embedding (Electron, web app, extension).

---

## Comparison

| Entry | Invocation | Mode | Primary use case |
|-------|-----------|------|------------------|
| CLI interactive | `pi` | Human | Interactive terminal session |
| CLI one-shot | `pi -p "..."` | Text | Shell scripts, quick queries |
| SDK | `createAgentSession()` | Code | Embed in Node.js / TypeScript app |
| RPC | `pi --mode rpc` | Subprocess | Cross-language embedding |
| JSON stream | `pi --mode json -p "..."` | Stream | Automation / CI |
| Web UI | Browser import | Browser | Web / Electron app |

---

## Cross-References

- Architecture overview: `overview.md`
- Graph node `hyperedge_cli_bootstrap` (confidence 0.85): CLI bootstrap chain
- Graph node `he-session-bootstrap` (confidence 0.96): SDK session assembly chain
- `packages/coding-agent/src/modes/index.ts`: mode exports (`InteractiveMode`, `runPrintMode`, `runRpcMode`)
