# Pi Monorepo — Overview

> Generated: 2026-05-10 (HEAD `981bcc9d`)
> Sources: `codemap -deps -json packages`, `graphify-out/graph.json` (built 2026-05-09 14:57; fresh — HEAD matches `.pi_codemaps_seen_head`, 0 dirty files, 0 commits since)
> Regenerate: `/pi-codemaps`

## Project Snapshot

| Metric | Value |
|---|---|
| Workspaces | `packages/*` + 6 example extensions |
| Source files (under `packages/`) | 605 (TypeScript) |
| External JS deps | 60 |
| Top-level packages | 5 (`agent`, `ai`, `coding-agent`, `tui`, `web-ui`) |
| Symbol graph nodes | 5,964 |
| Symbol graph links | 12,318 |
| Curated hyperedges | 98 |

## Package Map

| Package | npm name | Files | Role | Layer |
|---|---|---:|---|---|
| `agent` | `@earendil-works/pi-agent-core` | 10 | Provider-agnostic agent loop & message queue | application |
| `ai` | `@earendil-works/pi-ai` | 117 | Multi-provider LLM client + streaming + OAuth | domain / infrastructure |
| `coding-agent` | `@earendil-works/pi-coding-agent` | 354 | `pi` CLI: tools, sessions, modes, extensions | application / presentation |
| `tui` | `@earendil-works/pi-tui` | 53 | Terminal UI primitives (box, editor, render loop) | presentation |
| `web-ui` | `@earendil-works/pi-web-ui` | 71 | Browser chat UI + storage stores + sandbox runtime | presentation |

## Key Architectural Patterns (inferred from imports)

1. **Provider abstraction** — `packages/ai/src/providers/` hosts 11 provider modules (anthropic, openai-codex-responses, openai-completions, openai-responses, google, google-vertex, azure-openai-responses, bedrock-provider, mistral, oauth, plus shared); each exported as a separate subpath in `packages/ai/package.json` `exports`.
2. **Agent session lifecycle** — `AgentSession` (`packages/coding-agent/src/core/agent-session.ts:244`) composes services and runs the agent loop from `packages/agent/src/agent-loop.ts`.
3. **Streaming pipeline** — central `EventStream.push()` (`packages/ai/src/utils/event-stream.ts:20`) is the highest-degree symbol in the graph (370 edges).
4. **Extension/tool registry** — `coding-agent/src/core/extensions/loader.ts` (19 imports) loads user extensions; `coding-agent/src/core/tools/index.ts` aggregates built-in tools.
5. **Storage stores** — web-ui `storage/store.ts` is the base for `CustomProvidersStore`, settings, etc. (graph hyperedge `Unified Storage Layer (Store subclasses)`).

## Entry-Point Surfaces

| Surface | Binary / file | npm `bin` |
|---|---|---|
| `pi` CLI | `packages/coding-agent/dist/cli.js` (← `packages/coding-agent/src/cli.ts`) | `pi` |
| `pi-ai` CLI | `packages/ai/dist/cli.js` (← `packages/ai/src/cli.ts`) | `pi-ai` |
| Coding-agent SDK main | `packages/coding-agent/src/index.ts` | `main` |
| AI SDK main | `packages/ai/src/index.ts` | `main` |
| TUI lib | `packages/tui/src/index.ts` | `main` |
| Web UI lib | `packages/web-ui/src/index.ts` | `main` |
| Agent core lib | `packages/agent/src/index.ts` | `main` |
| Bun bundle | `packages/coding-agent/src/bun/cli.ts` | (build target) |

## External Dependency Snapshot (60 total; selected)

| Category | Examples |
|---|---|
| AI providers / SDKs | `@anthropic-ai/sdk`, `@google/genai`, `openai`, `@aws-sdk/client-bedrock-runtime`, `@mistralai/mistralai`, `@lmstudio/sdk`, `ollama` |
| Sandbox / runtime | `@anthropic-ai/sandbox-runtime` |
| Terminal | `@xterm/headless`, `@xterm/xterm`, `chalk`, `cli-highlight`, `strip-ansi`, `get-east-asian-width` |
| Web/Lit | `lit`, `@mariozechner/mini-lit`, `lucide`, `marked`, `pdfjs-dist`, `docx-preview`, `xlsx`, `jszip` |
| Build / tooling | `vite`, `vitest`, `typescript`, `jiti`, `concurrently`, `shx`, `@tailwindcss/vite`, `@tailwindcss/cli` |
| Schema / parsing | `zod`, `zod-to-json-schema`, `typebox`, `partial-json`, `yaml` |
| Util | `diff`, `glob`, `ignore`, `minimatch`, `mime-types`, `ms`, `uuid`, `proper-lockfile`, `proxy-agent`, `undici`, `hosted-git-info`, `extract-zip`, `file-type`, `canvas`, `@silvia-odwyer/photon-node` |
| Workspace cross-deps | `@earendil-works/pi-{agent-core,ai,tui,web-ui,coding-agent}` |

<!-- graph:begin -->
## Key Abstractions (god nodes, top by graph degree)

| Symbol | Degree | Location | Role (inferred) |
|---|---:|---|---|
| `EventStream.push()` | 370 | `packages/ai/src/utils/event-stream.ts:20` | Central SSE event sink — every provider funnels chunks through here |
| `InteractiveMode` | 164 | `packages/coding-agent/src/modes/interactive/interactive-mode.ts:229` | Main TUI driver class for `pi` interactive sessions |
| `CustomProvidersStore.get/set/has` | 147+75+54 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:35,39,59` | Web-UI provider config persistence |
| `theme.fg / theme.bold` | 129 / 52 | `packages/coding-agent/src/modes/interactive/theme/theme.ts:371,383` | TUI styling primitives |
| `AgentSession` | 113 | `packages/coding-agent/src/core/agent-session.ts:244` | Composition root for agent execution context |
| `SettingsManager` | 111 | `packages/coding-agent/src/core/settings-manager.ts:241` | User/project settings facade |
| `Box.addChild` | 93 | `packages/tui/src/components/box.ts:29` | Layout primitive |
| `DefaultPackageManager / .resolve` | 88 / 71 | `packages/coding-agent/src/core/package-manager.ts:757,851` | Workspace package resolution for extensions |
| `Tui.requestRender` | 84 | `packages/tui/src/tui.ts:495` | Render loop trigger |
| `ModelRegistry.find` | 61 | `packages/coding-agent/src/core/model-registry.ts:630` | Model catalog lookup |
| `main()` | 47 | `packages/coding-agent/src/main.ts:423` | CLI bootstrap |

## Architectural Patterns (curated hyperedges, confidence ≥ 0.97)

| Pattern | Confidence | Source |
|---|---:|---|
| Unified Storage Layer (Store subclasses) | 1.00 | `packages/web-ui/src/storage/store.ts` |
| Sandbox Runtime Message Pipeline | 1.00 | `packages/web-ui/src/components/sandbox/RuntimeMessageRouter.ts` |
| Tests importing `src/stream.js` (streamSimple / complete / completeSimple) | 1.00 | `packages/ai/test/*` |
| `ToolDefinition` registration pattern | 1.00 | (cross-cutting) |
| DynamicBorder Frame Composition | 0.98 | tui borders |
| Theme Module as Universal Style Provider | 0.97 | tui/coding-agent themes |
| RPC protocol stack | 0.97 | coding-agent rpc |
| Custom Message Type Extension Pattern | 0.97 | extensibility surface |
| Artifact type dispatch family | 0.97 | `packages/web-ui/src/tools/artifacts/` |
| Focusable Components (render+handleInput+focused) | 0.97 | tui components |
| Lifecycle Guard Cluster | 0.97 | (cross-cutting) |
| Provider Extensibility Cluster | 0.97 | `packages/ai/src/providers/` |
<!-- graph:end -->

## Where to go next

- Per-package detail → `modules.md`
- Inter-package + symbol-level dependencies → `dependencies.md`
- CLI / SDK / extension surfaces → `entry-points.md`
- Runtime request/response paths → `data-flow.md`
- Communities, layering violations, full hyperedge catalog → `graph-insights.md`
