# Pi Monorepo — Dependencies

> Generated: 2026-05-10 (HEAD `981bcc9d`)
> Sources: `codemap -deps -json packages`, `graphify-out/graph.json` (fresh)
> Regenerate: `/pi-codemaps`

## Inter-package graph

```mermaid
graph LR
  agent["agent\n(pi-agent-core)"]
  ai["ai\n(pi-ai)"]
  coding["coding-agent\n(pi-coding-agent)"]
  tui["tui\n(pi-tui)"]
  web["web-ui\n(pi-web-ui)"]

  agent -->|7| ai

  coding -->|92| tui
  coding -->|91+8| ai
  coding -->|54| agent

  web -->|27| ai
  web -->|14| agent
```

Edge labels = number of distinct import statements (codemap `@earendil-works/*` references).

**No cycles.** Every workspace edge points down the layer stack: `coding-agent`/`web-ui` (presentation+app) → `agent` (app) → `ai` (domain). `tui` is a leaf used only by `coding-agent`.

## Per-package import counts (workspace edges)

| From → To | Count | Notes |
|---|---:|---|
| `coding-agent` → `pi-tui` | 92 | Heaviest workspace dependency; interactive mode pulls box/editor/render |
| `coding-agent` → `pi-ai` | 91 | + 7 to `/oauth` + 1 to `/bedrock-provider` (subpath exports) |
| `coding-agent` → `pi-coding-agent` | 88 | Workspace self-imports (intra-package via npm name) |
| `coding-agent` → `pi-agent-core` | 54 | Wraps `Agent` + `agent-loop` |
| `web-ui` → `pi-ai` | 27 | Provider + stream types |
| `web-ui` → `pi-agent-core` | 14 | Reuses agent loop in browser |
| `web-ui` → `pi-web-ui` | 2 | Self-import |
| `agent` → `pi-ai` | 7 | Streaming + types |

## File-level hubs (top fan-in across the monorepo)

These are the most-imported files (relative-import count):

| Rank | File | Importers | Why |
|---|---|---:|---|
| 1 | `packages/ai/src/types.ts` | 57 | Provider/stream type contract |
| 2 | `packages/ai/src/models.ts` | 43 | Model catalog |
| 3 | `packages/coding-agent/src/modes/interactive/theme/theme.ts` | 31 + 16 | TUI styling (also imported as `../theme/theme.js`) |
| 3 | `packages/ai/src/stream.ts` | 31 | `streamSimple` / `complete` (graph hyperedge confidence 1.0) |
| 5 | (various) `types.ts` modules | 29 / 19 | Local type barrels |
| 6 | `packages/coding-agent/src/core/session-manager.ts` | 27 | Session persistence |
| 7 | `packages/coding-agent/src/core/settings-manager.ts` | 20 | Config facade |
| 7 | `packages/coding-agent/src/core/auth-storage.ts` | 20 | Provider auth |
| 9 | `packages/tui/src/components/dynamic-border.ts` | 18 | Border rendering |
| 9 | `packages/coding-agent/src/config.ts` | 18 | App config |
| 11 | `packages/ai/src/oauth.ts` | 17 | OAuth flows |
| 12 | `packages/coding-agent/src/core/model-registry.ts` | 15 | Model lookup |

## Files with the most imports (highest outgoing fan-out)

| File | Imports | Role |
|---|---:|---|
| `coding-agent/src/modes/interactive/interactive-mode.ts` | 63 | TUI loop driver |
| `coding-agent/src/main.ts` | 32 | CLI bootstrap |
| `web-ui/src/tools/artifacts/artifacts.ts` | 27 | Artifact dispatch |
| `coding-agent/src/core/agent-session.ts` | 27 | Session composition root |
| `coding-agent/src/core/extensions/types.ts` | 20 | Extension API surface |
| `coding-agent/src/core/extensions/loader.ts` | 19 | Extension discovery |
| `coding-agent/src/core/tools/read.ts` | 18 | Read tool |
| `coding-agent/src/core/sdk.ts` | 18 | Public SDK barrel |
| `web-ui/src/tools/artifacts/HtmlArtifact.ts` | 17 | HTML artifact |
| `web-ui/src/dialogs/ModelSelector.ts` | 16 | Model selector dialog |

## External dependencies (60 unique JS packages)

Grouped by purpose:

### AI providers / SDKs
`@anthropic-ai/sdk`, `@google/genai`, `openai`, `@aws-sdk/client-bedrock-runtime`, `@mistralai/mistralai`, `@lmstudio/sdk`, `ollama`

### Sandbox / runtime
`@anthropic-ai/sandbox-runtime`

### Terminal / TUI
`@xterm/headless`, `@xterm/xterm`, `chalk`, `cli-highlight`, `strip-ansi`, `get-east-asian-width`

### Web / Lit
`lit`, `@mariozechner/mini-lit`, `lucide`, `marked`

### Document handling
`pdfjs-dist`, `docx-preview`, `xlsx`, `jszip`, `extract-zip`, `file-type`, `mime-types`, `@types/mime-types`

### Build / tooling
`vite`, `vitest`, `typescript`, `jiti`, `concurrently`, `shx`, `@tailwindcss/vite`, `@tailwindcss/cli`

### Schema / parsing
`zod`, `zod-to-json-schema`, `typebox`, `partial-json`, `yaml`, `diff`, `@types/diff`

### Network / IO
`undici`, `proxy-agent`, `proper-lockfile`, `@types/proper-lockfile`, `glob`, `ignore`, `minimatch`, `hosted-git-info`, `@types/hosted-git-info`

### Imaging
`canvas`, `@silvia-odwyer/photon-node`

### Misc / types
`ms`, `@types/ms`, `uuid`, `@types/node`

### Workspace cross-deps (npm names)
`@earendil-works/pi-agent-core`, `@earendil-works/pi-ai`, `@earendil-works/pi-tui`, `@earendil-works/pi-web-ui`, `@earendil-works/pi-coding-agent`

## Circular dependency report

**No workspace-level cycles detected.** Workspace edges form a DAG:

```
tui ─┐
     ├─→ coding-agent ─→ agent ─→ ai
ai ──┘                          ↑
                                │
web-ui ─────────────────────────┘
                  ↑
                  └─ web-ui → agent
```

Within `coding-agent`, the 88 self-imports use the npm name (`@earendil-works/pi-coding-agent`) rather than relative paths; `codemap` reports them as cross-package, but they are intra-package and do not constitute a cycle.

<!-- graph:begin -->
## Symbol-level hubs (top 10 by graph degree)

| Rank | Symbol | Degree | Location |
|---:|---|---:|---|
| 1 | `EventStream.push()` | 370 | `packages/ai/src/utils/event-stream.ts:20` |
| 2 | `InteractiveMode` | 164 | `packages/coding-agent/src/modes/interactive/interactive-mode.ts:229` |
| 3 | `CustomProvidersStore.get()` | 147 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:35` |
| 4 | `theme.fg()` | 129 | `packages/coding-agent/src/modes/interactive/theme/theme.ts:371` |
| 5 | `AgentSession` | 113 | `packages/coding-agent/src/core/agent-session.ts:244` |
| 5 | `CustomProvidersStore.set()` | 113 | `packages/web-ui/src/storage/stores/custom-providers-store.ts:39` |
| 7 | `SettingsManager` | 111 | `packages/coding-agent/src/core/settings-manager.ts:241` |
| 8 | `Box.addChild` | 93 | `packages/tui/src/components/box.ts:29` |
| 9 | `DefaultPackageManager` | 88 | `packages/coding-agent/src/core/package-manager.ts:757` |
| 10 | `Tui.requestRender` | 84 | `packages/tui/src/tui.ts:495` |

These mostly mirror the file-level hubs but expose **method-level** pressure points: `EventStream.push()` and `CustomProvidersStore.{get,set,has}` are accessed far more often than their owning file's import count would suggest.

## Layering check (graph)

Declared order: `presentation < application < domain < infrastructure < utility`.

Mapping:
- `tui`, `web-ui` → presentation
- `coding-agent` → application/presentation
- `agent` → application
- `ai` → domain/infrastructure

All workspace-edge directions match expected order (presentation→application→domain). The graph contains no cross-package link from a domain symbol back into presentation; **no layering violations were detected at the workspace level.**

Within-package cross-cutting links (e.g., `coding-agent` core → `coding-agent` modes) are expected and not flagged.
<!-- graph:end -->
