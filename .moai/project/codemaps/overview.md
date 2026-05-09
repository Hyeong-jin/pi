# Pi Monorepo — Architecture Overview

> Auto-generated codemap. Source: graphify graph (5964 nodes / 12318 edges, 2026-05-09).
> Regenerate via `/moai codemaps`.

## Quick Summary

Pi is an open-source, self-extensible AI coding agent harness. Developers run it as a CLI (`pi`) and interact with an LLM of their choice — Anthropic, OpenAI, Google Gemini, AWS Bedrock, Mistral, GitHub Copilot, and more — through a unified provider abstraction. The monorepo ships five cooperating packages: a feature-rich interactive coding agent, a general-purpose agent runtime, a multi-provider LLM client library, a terminal UI (TUI) library, and a set of reusable web UI components. Pi is designed to be extended: users can author their own skills, tools, and agent configurations, and the agent can update its own extension set at runtime.

## 5 Packages at a Glance

| Package | NPM name | Role | Source files | Key exports |
|---------|----------|------|--------------|-------------|
| `packages/coding-agent` | `@earendil-works/pi-coding-agent` | Interactive CLI, SDK, session management, tool execution, extensions | 380 | `AgentSession`, `SettingsManager`, `InteractiveMode`, `createAgentSession()` |
| `packages/agent` | `@earendil-works/pi-agent-core` | General-purpose agent runtime: tool-call loop, state machine, transport abstraction | 11 | `Agent`, `PendingMessageQueue` |
| `packages/ai` | `@earendil-works/pi-ai` | Unified multi-provider LLM API with streaming, model registry, and OAuth | 133 | `EventStream`, provider adapters (openai, anthropic, google, bedrock, mistral, copilot) |
| `packages/tui` | `@earendil-works/pi-tui` | Terminal UI library with differential rendering, focusable components, ANSI colour | 54 | `Tui`, `Box`, `Editor`, `Theme` |
| `packages/web-ui` | `@earendil-works/pi-web-ui` | Reusable web components for AI chat UIs (Lit / mini-lit + Tailwind) | 73 | Storage stores (`CustomProvidersStore`), dialog components |

## Architecture Diagram

```mermaid
graph TD
    CLI["CLI entrypoint\npackages/coding-agent/src/cli.ts"]
    CA["coding-agent\n(380 files)"]
    AG["agent\n(11 files)"]
    AI["ai\n(133 files)"]
    TUI["tui\n(54 files)"]
    WUI["web-ui\n(73 files)"]
    ROOT["_root_\n(13 files)"]

    CLI --> CA

    CA -->|"473 edges"| TUI
    CA -->|"362 edges"| AI
    CA -->|"339 edges"| WUI
    CA -->|"108 edges"| ROOT
    CA -->|"92 edges"| AG

    ROOT -->|"72 edges"| CA
    ROOT -->|"28 edges"| WUI
    ROOT -->|"18 edges"| AI
    ROOT -->|"3 edges"| TUI

    TUI -->|"63 edges"| AI
    TUI -->|"44 edges"| WUI
    TUI -->|"4 edges"| CA
    TUI -->|"4 edges"| AG
    TUI -->|"1 edge"| ROOT

    WUI -->|"114 edges"| AI
    WUI -->|"7 edges"| AG
    WUI -->|"1 edge"| ROOT

    AG -->|"27 edges"| AI
    AI -->|"4 edges"| ROOT
```

`coding-agent` is the dominant hub: it depends on all other packages and accounts for the three highest cross-package edge counts in the graph. `ai` is the shared foundation that every other package imports.

## Key Abstractions (god nodes)

The following are the most-connected code entities in the graph, ranked by degree (number of graph edges).

| Abstraction | Degree | Location | Role |
|-------------|--------|----------|------|
| `EventStream.push()` | 370 | `packages/ai/src/utils/event-stream.ts:L20` | Central streaming primitive — every LLM response chunk and tool result is pushed through this event bus, making it the most-connected node in the entire graph. |
| `InteractiveMode` | 164 | `packages/coding-agent/src/modes/interactive/interactive-mode.ts:L229` | TUI orchestrator that coordinates the interactive REPL session: renders the prompt, dispatches key events, and drives the agent loop from the user's perspective. |
| `CustomProvidersStore.get()` / `.set()` / `.has()` | 147 / 113 / 75 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:L35/L39/L59` | Reactive singleton store for custom LLM provider configuration in the web UI; high degree reflects pervasive reads across dialog and settings components. |
| `Theme.fg()` / `Theme.bold()` | 129 / 52 | `packages/coding-agent/src/modes/interactive/theme/theme.ts:L371/L383` | Universal style provider — nearly every TUI component calls theme methods for ANSI colour and text styling rather than using colour codes directly. |
| `AgentSession` | 113 | `packages/coding-agent/src/core/agent-session.ts:L244` | The primary SDK surface: encapsulates conversation history, active tools, compaction state, and the LLM call loop. Consumer entry point for programmatic use. |
| `SettingsManager` | 111 | `packages/coding-agent/src/core/settings-manager.ts:L241` | Loads, merges, and watches `~/.pi/settings.json` + project-level config; gate for model selection, tool permissions, and extension configuration. |
| `Box.addChild()` | 93 | `packages/tui/src/components/box.ts:L29` | Foundational layout primitive — all TUI panels and dialogs are composed as trees of `Box` nodes. High degree reflects use by every layout-aware component. |
| `DefaultPackageManager` / `.resolve()` | 88 / 71 | `packages/coding-agent/src/core/package-manager.ts:L757/L851` | Manages npm/bun/pnpm/yarn resolution for extension installation and self-update; `resolve()` maps package names to disk paths at runtime. |
| `Tui.requestRender()` | 84 | `packages/tui/src/tui.ts:L495` | Triggers a differential re-render of the terminal surface; called after any state change by any component that owns visual output. |
| `Agent.PendingMessageQueue.clear()` | 68 | `packages/agent/src/agent.ts:L141` | Drains the in-flight message queue; called on session reset, abort, and compaction boundaries. |

## Architectural Patterns (hyperedges)

The graph identifies the following high-confidence cross-cutting patterns:

**Agent Session Lifecycle Pattern** (confidence 0.90) — A six-node cluster governing how sessions are created, active, paused during compaction, and torn down. Entry is `createAgentSession()` in `packages/coding-agent/src/core/sdk.ts`; teardown calls `AgentSession.abort()`.

**Context Compaction Subsystem** (confidence 0.95) — Eleven nodes implement automatic context window management. When token usage approaches the model limit, the Bash execution layer (`packages/coding-agent`, community "Bash Execution + Compaction") snapshots the conversation, summarises it, and injects the summary as a synthetic system message.

**CLI Bootstrap Chain** (confidence 0.85) — Seven nodes form the startup sequence: `bun dist/cli.js` → `main()` (`packages/coding-agent/src/main.ts:L423`) → argument parsing → `SettingsManager` initialisation → mode selection (interactive / JSON / RPC / print).

**Provider Routing Pipeline** (confidence 0.96) — Six nodes route a model ID to the correct provider adapter at runtime. `ModelRegistry.find()` (`packages/coding-agent/src/core/model-registry.ts:L630`) resolves the model string, selects the adapter (openai-responses, anthropic, google, bedrock, copilot …), and wires the `EventStream` for streaming output.

**Session Bootstrap Chain** (confidence 0.96) — Five nodes: `AgentSession` constructor → resource assembly → tool registration → system prompt build → first LLM call. Mirrors the CLI bootstrap but operates at the SDK layer for programmatic callers.

**Anthropic SSE Streaming Pipeline** (confidence 0.91) — Five nodes handle the server-sent-event stream from Anthropic: raw HTTP response → SSE parser → message delta accumulation → `EventStream.push()` → consumer callbacks.

**Unified Storage Layer** (confidence 1.00) — Five `Store` subclasses in `packages/web-ui/src/storage/stores/` back every web UI dialog with IndexedDB persistence via a shared `IndexedDBStorageBackend.keys()` (`packages/web-ui/src/storage/backends/indexeddb-storage-backend.ts:L83`).

**GitHub Copilot OAuth Device Code Flow** (confidence 0.95) — Five nodes implement the Copilot provider's auth handshake: device-code request → polling loop → token exchange → credential persistence.

**Concurrent File Mutation Safety** (confidence 0.93) — Four nodes guard concurrent file writes with `proper-lockfile`-based advisory locks, preventing race conditions during parallel tool execution.

## Where to Start (entry points)

- **CLI binary**: `packages/coding-agent/src/cli.ts` — parsed by bun at startup; delegates to `main()` in `packages/coding-agent/src/main.ts:L423`.
- **SDK (programmatic)**: `packages/coding-agent/src/core/sdk.ts` — export `createAgentSession()` creates a fully-configured `AgentSession` without the TUI.
- **Interactive TUI mode**: `packages/coding-agent/src/modes/interactive/interactive-mode.ts:L229` — `InteractiveMode` class wires the TUI render loop to the agent loop.
- **JSON / RPC mode**: Modes directory alongside `interactive-mode.ts` — used by editor integrations and headless tooling.
- **LLM provider entry**: `packages/ai/src/utils/event-stream.ts:L20` — `EventStream.push()` is where all model output first lands before fan-out to callers.
- **Agent runtime loop**: `packages/agent/src/agent.ts:L141` — `Agent` class with `PendingMessageQueue` manages the tool-call / response cycle.
- **TUI rendering root**: `packages/tui/src/tui.ts:L495` — `Tui.requestRender()` triggers a differential terminal repaint.

## Cross-References

- Detailed packages: `modules.md`
- Dependencies: `dependencies.md`
- Entry points: `entry-points.md`
- User input → response flow: `data-flow.md`
- Extension surface: `extension-points.md`
- LLM provider routing: `provider-routing.md`
- Skill system: `skill-system.md`
