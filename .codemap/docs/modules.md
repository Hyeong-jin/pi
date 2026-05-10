# Pi Monorepo — Modules

> Generated: 2026-05-10 (HEAD `981bcc9d`)
> Sources: `codemap -deps -json packages`, `graphify-out/graph.json` (fresh)
> Regenerate: `/pi-codemaps`

Per-package catalog. Sub-modules are inferred from `packages/<pkg>/src/` directory layout via `codemap -depth 3`.

---

## `agent` — `@earendil-works/pi-agent-core` (10 files)

**Purpose.** A small, provider-agnostic kernel for running an agent loop on top of `@earendil-works/pi-ai`. It wraps the LLM stream, exposes a pending-message queue, and provides a `Proxy` for transparent service composition.

**Public surface (`packages/agent/src/index.ts`).** Re-exports the `Agent`, the agent loop, `Proxy`, and shared `types`.

**Sub-modules.**

| File | Role |
|---|---|
| `agent.ts` | `Agent` class + `PendingMessageQueue` (graph: `.clear()` on line 141 has degree 68) |
| `agent-loop.ts` | Main turn-taking loop (consumed by `coding-agent/src/core/agent-session.ts`) |
| `proxy.ts` | Service-injection proxy used by `agent-session-services.ts` |
| `types.ts` | Shared message / event types |
| `index.ts` | Barrel |

**Layer.** Application (orchestration). Depends on `pi-ai` for streaming.

---

## `ai` — `@earendil-works/pi-ai` (117 files)

**Purpose.** Multi-provider LLM client with a unified streaming protocol. Owns provider implementations, model registry, OAuth flows, and the `EventStream` event sink.

**Public surface (`packages/ai/package.json` `exports`).** Subpath exports for each provider plus root: `.`, `./anthropic`, `./azure-openai-responses`, `./bedrock-provider`, `./google`, `./google-vertex`, `./mistral`, `./oauth`, `./openai-codex-responses`, `./openai-completions`, `./openai-responses`. CLI binary `pi-ai`.

**Sub-modules.**

| Path | Role |
|---|---|
| `src/cli.ts` | `pi-ai` CLI entry |
| `src/index.ts` | SDK barrel |
| `src/stream.ts` | `streamSimple`, `complete`, `completeSimple` — referenced by 7+ tests (graph hyperedge confidence 1.0) |
| `src/utils/event-stream.ts` | `EventStream.push()` — degree 370, the single highest-degree symbol in the graph (`packages/ai/src/utils/event-stream.ts:20`) |
| `src/providers/` | 20 provider files: `anthropic`, `openai-responses`, `openai-codex-responses`, `openai-completions`, `google`, `google-vertex`, `google-shared`, `azure-openai-responses`, `amazon-bedrock`, `mistral`, `cloudflare`, `faux`, `github-copilot/{auth,compat,headers,models}`, `register-builtins`, `simple-options`, `transform-messages`, `openai-responses-shared` |
| `src/models.generated.ts` | Auto-generated model catalog |
| `src/api-registry.ts` / `src/env-api-keys.ts` | API key resolution |
| `src/oauth.ts` + `src/utils/oauth/index.ts` | OAuth flows (Anthropic, Google, etc.) |
| `src/bedrock-provider.ts` | Subpath export entry for AWS Bedrock |
| `src/session-resources.ts` | Per-session resource caching |
| `src/types.ts` | Public type contract |

**Notable hubs (codemap fan-in).**
- `ai/src/types.ts` — imported by virtually every provider and stream consumer.
- `ai/src/stream.ts` — used by 7+ test files directly (hyperedge `Tests targeting src/stream.js`).

**Layer.** Domain (model abstractions) + infrastructure (network/SSE/OAuth).

---

## `coding-agent` — `@earendil-works/pi-coding-agent` (354 files)

**Purpose.** The `pi` CLI: a coding-focused agent with tools (read/edit/bash/grep/find/ls/write), session management, extensions, RPC mode, interactive TUI mode, and a print mode. Largest package; orchestrates everything.

**Public surface (`packages/coding-agent/package.json` `exports`).** `.` and `./hooks`. CLI binary `pi`.

**Top-level layout.**

| Dir | Role |
|---|---|
| `src/cli.ts`, `src/main.ts`, `src/cli/` | CLI entry & argv handling — `main.ts` has 32 imports |
| `src/config.ts`, `src/migrations.ts` | App-level config + persisted-state migrations |
| `src/core/` | Domain core (see below) |
| `src/modes/{interactive,print-mode.ts,rpc}` | Run modes — interactive TUI, headless print, RPC server |
| `src/bun/cli.ts` | Bun-bundled CLI variant |
| `src/package-manager-cli.ts` | Standalone package-manager CLI |
| `src/utils/` | Shared utilities |

**`src/core/` sub-modules.**

| File / dir | Responsibility |
|---|---|
| `agent-session.ts` | `AgentSession` (line 244) — composition root; degree 113 |
| `agent-session-runtime.ts` | Runtime services creator; member of `Agent Session Lifecycle Pattern` hyperedge |
| `agent-session-services.ts` | Services interface |
| `tools/` | Built-in tool definitions: `bash`, `read`, `edit`, `edit-diff`, `find`, `grep`, `ls`, `write`, `file-mutation-queue`, `output-accumulator`, `truncate`, `tool-definition-wrapper`, `path-utils`, `render-utils`, `index.ts` |
| `extensions/` | Extension loader & types — `loader.ts` has 19 imports |
| `compaction/` | Conversation compaction (referenced by tests like `compaction-extensions.test.ts`) |
| `package-manager.ts` | `DefaultPackageManager` (line 757) — degree 88; resolves user-installed extensions |
| `model-registry.ts` | `ModelRegistry.find()` (line 630) — degree 61 |
| `model-resolver.ts` | Per-message model resolution |
| `settings-manager.ts` | `SettingsManager` (line 241) — degree 111 |
| `session-manager.ts`, `session-cwd.ts` | Session persistence + cwd tracking |
| `event-bus.ts` | In-process event bus |
| `bash-executor.ts`, `exec.ts` | Shell execution |
| `output-guard.ts`, `timings.ts`, `telemetry.ts` | Cross-cutting infra |
| `auth-guidance.ts`, `auth-storage.ts` | Provider auth UX |
| `slash-commands.ts`, `keybindings.ts` | Interactive command surface |
| `prompt-templates.ts`, `system-prompt.ts` | Prompt assembly |
| `skills.ts`, `resource-loader.ts` | Skill / resource loading |
| `export-html/` | HTML transcript export (vendors `marked.min.js`, `highlight.min.js`) |

**`src/modes/interactive/`** — TUI loop driver. `interactive-mode.ts` has 63 imports — biggest single file by import count. Contains `InteractiveMode` (line 229) — degree 164.

**`src/modes/rpc/`** — JSON-RPC mode (member of `rpc_protocol_stack` hyperedge, confidence 0.97).

**Notable hubs (codemap fan-in).**
- `core/agent-session.ts`, `core/extensions/types.ts` (20), `core/extensions/loader.ts` (19), `core/sdk.ts` (18), `core/tools/read.ts` (18), `core/resource-loader.ts` (16), `core/package-manager.ts` (15), `core/tools/bash.ts` (15).

**Layer.** Application + presentation.

---

## `tui` — `@earendil-works/pi-tui` (53 files)

**Purpose.** Reusable terminal UI primitives. Owns the render loop, layout (box), input editor, autocomplete, keybindings, and terminal image rendering.

**Public surface (`packages/tui/src/index.ts`).** Library `main` only (no `bin`, no subpath exports).

**Sub-modules.**

| File | Role |
|---|---|
| `tui.ts` | `Tui` driver — `requestRender()` (line 495) degree 84 |
| `terminal.ts`, `terminal-image.ts` | Low-level terminal IO + image rendering (uses `canvas`, `@silvia-odwyer/photon-node`) |
| `components/box.ts` | `Box.addChild` (line 29) degree 93 — layout primitive |
| `components/editor.ts` | `Editor` (line 217) — degree 78; member of `Focusable Components` hyperedge |
| `editor-component.ts` | Editor adapter |
| `autocomplete.ts`, `fuzzy.ts` | Completion |
| `keybindings.ts`, `keys.ts`, `kill-ring.ts`, `undo-stack.ts` | Input editing |
| `stdin-buffer.ts` | Buffered stdin |
| `utils.ts` | Misc helpers (incl. east-asian width) |

**Notable hyperedges.** `DynamicBorder Frame Composition`, `Focusable Components`, `Theme Module as Universal Style Provider` (shared with coding-agent's interactive theme).

**Layer.** Presentation.

---

## `web-ui` — `@earendil-works/pi-web-ui` (71 files)

**Purpose.** Browser-based chat UI built on Lit. Renders artifacts (HTML, code, PDF, docx, xlsx), persists state via storage stores, and runs sandboxed third-party content.

**Public surface (`packages/web-ui/package.json` `exports`).** `.` and `./app.css`.

**Sub-modules.**

| Dir / file | Role |
|---|---|
| `index.ts`, `ChatPanel.ts` | Top-level entry + chat shell |
| `components/` | Lit components — incl. `AgentInterface.ts` (14 imports) |
| `components/sandbox/` | Sandboxed runtime (uses `@anthropic-ai/sandbox-runtime`); `RuntimeMessageRouter.ts` is source of `Sandbox Runtime Message Pipeline` hyperedge (confidence 1.0) |
| `dialogs/` | Modal dialogs incl. `ModelSelector.ts` (16 imports) |
| `prompts/` | Prompt templates |
| `storage/` | Persistence layer |
| `storage/store.ts` | Base `Store` — source of `Unified Storage Layer (Store subclasses)` hyperedge |
| `storage/backends/indexeddb-storage-backend.ts` | IndexedDB backend (`.keys()` line 83 degree 54) |
| `storage/stores/custom-providers-store.ts` | `CustomProvidersStore` — three top-degree methods (`get/set/has`: 147/75/54) |
| `tools/` | Tool renderers + `tools/index.ts` (barrel) |
| `tools/artifacts/{HtmlArtifact,artifacts}.ts` | Artifact dispatch (`Artifact type dispatch family` hyperedge) — `artifacts.ts` has 27 imports |
| `utils/` | Shared utilities |

**Layer.** Presentation. Depends on `pi-ai` (27 imports) and `pi-agent-core` (14 imports).

---

## Cross-package observations

- **`coding-agent` is the orchestrator.** It is the only package that imports all of `pi-tui` (92), `pi-ai` (91), `pi-agent-core` (54). It also self-imports `@earendil-works/pi-coding-agent` 88 times — workspace-internal subpath imports.
- **`web-ui` depends on `pi-ai` + `pi-agent-core`** but not on `pi-tui` (different rendering target).
- **`agent` depends only on `pi-ai`** (7 imports). It is the leaf-most workspace package.
- **`ai` and `tui` have no internal workspace dependencies** — they sit at the bottom of the workspace dependency graph.

See `dependencies.md` for the mermaid graph and full per-package fan-in/out.
