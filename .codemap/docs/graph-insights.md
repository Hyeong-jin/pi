# Pi Monorepo — Graph Insights

> Generated: 2026-05-10 (HEAD `981bcc9d`)
> Source: `graphify-out/graph.json` (built 2026-05-09 14:57; **fresh** — HEAD matches `.pi_codemaps_seen_head`, 0 dirty TS/JS files, 0 commits since)
> Hooks: `graphify hook status` reports `post-commit: installed`, `post-checkout: installed`
> Regenerate: `/pi-codemaps`

This file consolidates everything derived purely from the graphify symbol graph (5,964 nodes / 12,318 links / 98 hyperedges / 343 communities). It complements (does not duplicate) the file-level codemap analysis in the other four docs.

## Top god nodes (by degree)

| Rank | Symbol | Degree | Location | Community |
|---:|---|---:|---|---:|
| 1 | `EventStream.push()` | 370 | `packages/ai/src/utils/event-stream.ts:20` | 1 |
| 2 | `InteractiveMode` | 164 | `packages/coding-agent/src/modes/interactive/interactive-mode.ts:229` | 0 |
| 3 | `CustomProvidersStore.get()` | 147 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:35` | 7 |
| 4 | `theme.fg()` | 129 | `packages/coding-agent/src/modes/interactive/theme/theme.ts:371` | 0 |
| 5 | `AgentSession` | 113 | `packages/coding-agent/src/core/agent-session.ts:244` | 5 |
| 5 | `CustomProvidersStore.set()` | 113 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:39` | 7 |
| 7 | `SettingsManager` | 111 | `packages/coding-agent/src/core/settings-manager.ts:241` | 14 |
| 8 | `pi coding agent` (root concept) | 100 | (graph-internal) | 6 |
| 9 | `Box.addChild` | 93 | `packages/tui/src/components/box.ts:29` | 0 |
| 10 | `DefaultPackageManager` | 88 | `packages/coding-agent/src/core/package-manager.ts:757` | 9 |
| 11 | `Tui.requestRender` | 84 | `packages/tui/src/tui.ts:495` | 0 |
| 12 | `Editor` | 78 | `packages/tui/src/components/editor.ts:217` | 12 |
| 13 | `CustomProvidersStore.has()` | 75 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:59` | 7 |
| 14 | `marked.html()` | 71 | `packages/coding-agent/src/core/export-html/vendor/marked.min.js:6` | 2 |
| 14 | `marked.parse()` | 71 | `packages/coding-agent/src/core/export-html/vendor/marked.min.js:6` | 10 |
| 14 | `DefaultPackageManager.resolve()` | 71 | `packages/coding-agent/src/core/package-manager.ts:851` | 9 |
| 17 | `PendingMessageQueue.clear()` | 68 | `packages/agent/src/agent.ts:141` | 0 |
| 18 | `ModelRegistry.find()` | 61 | `packages/coding-agent/src/core/model-registry.ts:630` | 7 |
| 19 | `export-html/template.js` | 55 | `packages/coding-agent/src/core/export-html/template.js:1` | 23 |
| 20 | `IndexedDBStorageBackend.keys()` | 54 | `packages/web-ui/src/storage/backends/indexeddb-storage-backend.ts:83` | 7 |
| 20 | `openai-codex-responses.ts` (file node) | 54 | `packages/ai/src/providers/openai-codex-responses.ts:1` | 4 |
| 22 | `highlight.add()` | 52 | `packages/coding-agent/src/core/export-html/vendor/highlight.min.js:29` | 15 |
| 22 | `theme.bold()` | 52 | `packages/coding-agent/src/modes/interactive/theme/theme.ts:383` | 0 |
| 24 | `main()` | 47 | `packages/coding-agent/src/main.ts:423` | 3 |
| 25 | `theme.ts` (file node) | 46 | `packages/coding-agent/src/modes/interactive/theme/theme.ts:1` | 3 |

**Reading.** `EventStream.push()` is structurally singular — every provider funnels into it. The `CustomProvidersStore` triumvirate (`get/set/has`) is a strong signal that Web-UI has many small reads/writes of the same object — a candidate for caching or batching. `theme.fg/bold` and `Box.addChild` show the TUI's fine-grained styling/composition pattern.

## Communities (top 8 by size, of 343 total)

| Community | Size | Top packages (by node count) |
|---:|---:|---|
| 0 | 520 | agent, coding-agent, tui, web-ui |
| 1 | 438 | ai, coding-agent, other, tui, web-ui |
| 2 | 378 | ai, coding-agent, tui, web-ui |
| 3 | 366 | agent, ai, coding-agent, web-ui |
| 4 | 311 | agent, ai, tui |
| 5 | 289 | agent, ai, coding-agent, web-ui |
| 6 | 281 | ai, coding-agent, other, web-ui |
| 7 | 255 | agent, ai, coding-agent, tui, web-ui |

The eight largest communities are all multi-package — graphify's clustering recognizes feature-aligned slices (e.g., session lifecycle, provider routing, render stack) rather than package boundaries. This matches the manual hyperedge labels.

## Layering check

Declared order: `presentation < application < domain < infrastructure < utility`.

Mapping used:
- `tui`, `web-ui` → presentation
- `coding-agent` → application/presentation
- `agent` → application
- `ai` → domain/infrastructure

**Workspace-edge violations: none.** No graph link runs from a domain (`ai`) symbol back into a presentation (`tui`/`web-ui`) symbol. `ai` self-contains all its high-degree symbols (`EventStream.push`, openai-codex-responses, etc.). Cross-package links flow downward through the stack.

Within-package layering is not separately checked here — by design, the codemap pipeline operates at the workspace level.

## Full hyperedge catalog (98 edges)

### Confidence ≥ 0.95

| Confidence | Label | Members | Source |
|---:|---|---:|---|
| 1.00 | Unified Storage Layer (Store subclasses) | 5 | `packages/web-ui/src/storage/store.ts` |
| 1.00 | ToolDefinition registration pattern | (cluster) | (cross-cutting) |
| 1.00 | Tests that import `src/stream.js` (streamSimple / complete / completeSimple) | 7 | `packages/ai/test/google-thinking-disable.test.ts` |
| 1.00 | Tests targeting `openai-completions` provider module | 5 | `packages/ai/test/openai-completions-cache-control-format.test.ts` |
| 1.00 | Tests targeting `google-shared` provider module | 4 | `packages/ai/test/google-shared-convert-tools.test.ts` |
| 1.00 | Sandbox Runtime Message Pipeline | 4 | `packages/web-ui/src/components/sandbox/RuntimeMessageRouter.ts` |
| 0.98 | DynamicBorder Frame Composition Pattern | (cluster) | tui borders |
| 0.97 | Theme Module as Universal Style Provider | (cluster) | tui/coding-agent themes |
| 0.97 | `rpc_protocol_stack` | (cluster) | `packages/coding-agent/src/modes/rpc/` |
| 0.97 | Provider Extensibility Cluster | (cluster) | `packages/ai/src/providers/` |
| 0.97 | Lifecycle Guard Cluster | (cluster) | (cross-cutting) |
| 0.97 | Focusable Components (render+handleInput+focused) | (cluster) | tui components |
| 0.97 | Extensibility & Customization Layer | (cluster) | extension API |
| 0.97 | Custom Message Type Extension Pattern | (cluster) | extension API |
| 0.97 | Component Interface Implementors | (cluster) | components |
| 0.97 | Artifact type dispatch family | (cluster) | `packages/web-ui/src/tools/artifacts/` |
| 0.96 | UI Shell Customization Triad | (cluster) | shell UI |
| 0.96 | TUI-heavy extensions | (cluster) | example extensions |
| 0.96 | Tool renderer plugin system | (cluster) | tool rendering |
| 0.96 | Tool Bootstrap | (cluster) | tool init |
| 0.96 | `theme_driven_rendering` | (cluster) | render |
| 0.96 | Session Persistence & Branching Architecture | (cluster) | session-manager |
| 0.96 | Session Bootstrap Chain | 5 | session lifecycle |
| 0.96 | Sandbox Runtime Injection Pipeline | (cluster) | sandbox |
| 0.96 | Provider Routing Pipeline | 6 | `packages/ai/src/providers/` |
| 0.96 | Output Integration Surface | (cluster) | output |
| 0.96 | `minimal-core extensibility design pattern` | (cluster) | core extensibility |
| 0.96 | Message Rendering Pipeline | (cluster) | render |
| 0.96 | Artifact lifecycle pipeline | (cluster) | web-ui artifacts |
| 0.95 | Typebox Schema-Validated Tool Pattern | 6 | tool definitions |
| 0.95 | TUI Rendering Stack | (cluster) | tui |
| 0.95 | Tool Dispatch Pipeline | 8 | `packages/coding-agent/src/core/tools/` |
| 0.95 | Resource Assembly Pipeline | 5 | resource-loader |

### Confidence 0.85 – 0.94

| Confidence | Label | Members | Source |
|---:|---|---:|---|
| 0.92 | Session Lifecycle Runtime | 5 | `packages/coding-agent/examples/sdk/13-session-runtime.ts` |
| 0.91 | Streaming Event Infrastructure | 5 | event-stream + providers |
| 0.91 | Anthropic SSE Streaming Message Pipeline | 5 | `packages/ai/src/providers/anthropic.ts` |
| 0.90 | Agent Session Lifecycle Pattern | 6 | `packages/coding-agent/src/core/agent-session-runtime.ts` |
| 0.88 | Copilot Dynamic Request Header Pipeline | 5 | `packages/ai/src/providers/github-copilot/headers.ts` |
| 0.85 | Settings Durability Pattern | 4 | `packages/coding-agent/examples/sdk/10-settings.ts` |
| 0.85 | Session Lifecycle and Navigation Cluster | 5 | (cluster) |

### Confidence < 0.85 or unscored

These are mostly test-suite groupings and broad architectural labels with no `confidence_score`:

> TUI Overlay Test Suite, Tool Execution Pipeline, Tool correctness tests (read/bash/edit/write/find), Terminal Image Rendering Test Suite, Stateful Agent Lifecycle, Shared test infrastructure (harness, faux provider, utilities), SessionManager test suite, SDK integration tests (createAgentSession consumers), RPC subsystem tests, Regression test suite (issues #2791–#4167), Regression test suite, Package manager subsystem tests, Model Resolution and Registry, Kill Ring and Undo Test Suite, HTML Export Rendering Pipeline, Extension Lifecycle Pipeline, AgentSession test suite (harness-based), Agent Extension Contract, Image Pipeline Utilities (0.80).

These remain useful as discovery handles into the test suite even though they lack point-confidence — the labels themselves were curated by graphify's analysis pass.

## How this graph stays current

- `graphify hook status` shows `post-commit: installed` and `post-checkout: installed`. Each commit triggers a graph rebuild; each branch switch triggers a rebuild as well. So `graph.json` should rarely drift from HEAD in normal workflow.
- `.pi_codemaps_seen_head` (this skill's own baseline) currently matches HEAD `981bcc9d` — confirms the graph was used at this exact revision.
- Force-rebuild manually: `graphify --update`.
