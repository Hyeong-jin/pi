# Pi Monorepo — Dependencies

## Inter-Package Dependencies (intra-monorepo)

```mermaid
graph LR
    coding-agent -->|473| tui
    coding-agent -->|362| ai
    coding-agent -->|339| web-ui
    coding-agent -->|92| agent
    coding-agent -->|108| _root_
    web-ui -->|114| ai
    web-ui -->|7| agent
    tui -->|63| ai
    tui -->|44| web-ui
    tui -->|4| coding-agent
    tui -->|4| agent
    agent -->|27| ai
    _root_ -->|72| coding-agent
    _root_ -->|28| web-ui
    _root_ -->|18| ai
    _root_ -->|3| tui
    ai -->|4| _root_
    tui -->|1| _root_
    web-ui -->|1| _root_
```

## Detailed Counts (from graph)

| Source | Target | Edges | Notes |
|--------|--------|-------|-------|
| coding-agent | tui | 473 | Dominant coupling — coding-agent drives terminal rendering via tui components (Box, Editor, TUI.requestRender) |
| coding-agent | ai | 362 | LLM calls, provider types, EventStream consumption |
| coding-agent | web-ui | 339 | Test files in coding-agent import web-ui stores (custom-providers-store) and dialogs (SettingsDialog) for integration tests |
| coding-agent | _root_ | 108 | References to root-level scripts and shared config |
| web-ui | ai | 114 | Web UI consumes pi-ai for provider APIs, streaming, and model types |
| coding-agent | agent | 92 | coding-agent uses the agent-core abstraction for session and pending-queue management |
| _root_ | coding-agent | 72 | Root workspace scripts and top-level entry points reference coding-agent internals |
| tui | ai | 63 | TUI package references ai types for rendering AI-generated content (attachments, artifacts) |
| tui | web-ui | 44 | Test utilities in tui import web-ui artifact and attachment components for virtual-terminal tests |
| _root_ | web-ui | 28 | Root-level example and configuration scripts reference web-ui components |
| agent | ai | 27 | agent-core depends on pi-ai for LLM transport, message types, and streaming |
| _root_ | ai | 18 | Root scripts (model generation, profiling) import ai package utilities |
| web-ui | agent | 7 | web-ui example app and artifacts module integrate agent-core for chat sessions |
| tui | coding-agent | 4 | tui/src/keybindings.ts references coding-agent keybindings — potential layering violation |
| tui | agent | 4 | TUI references agent-core for lifecycle hooks |
| ai | _root_ | 4 | ai package references root-level shared utilities |
| _root_ | tui | 3 | Root references tui for terminal profile setup |
| tui | _root_ | 1 | Minor root reference from tui |
| web-ui | _root_ | 1 | Minor root reference from web-ui |

## Reverse Direction (Potential Circular / Layering Issues)

Low-level packages referencing high-level packages indicate potential circular dependencies or layering violations:

| Source | Target | Edges | Verdict |
|--------|--------|-------|---------|
| tui | coding-agent | 4 | **Code smell** — `tui/src/keybindings.ts` imports from `coding-agent/src/core/keybindings.ts`. `tui` is a low-level UI library and should not know about `coding-agent`. Keybinding definitions should be extracted to a shared location. |
| tui | web-ui | 44 | **Test-only** — all sampled edges originate in `tui/test/virtual-terminal.ts`. Production code is clean; only test harness borrows web-ui artifact types. |
| coding-agent | web-ui | 339 | **Test-only** — sampled edges originate exclusively in `coding-agent/test/`. Production `coding-agent` does not import `web-ui`. Tests share store fixtures across packages. |

## External Dependencies (Third-Party)

### packages/ai (`@earendil-works/pi-ai`)

Core LLM abstraction layer. Supports multiple providers.

| Dependency | Purpose |
|------------|---------|
| `@anthropic-ai/sdk` ^0.91.1 | Anthropic Claude API |
| `@aws-sdk/client-bedrock-runtime` ^3.1030.0 | AWS Bedrock (Claude, Titan) |
| `@google/genai` ^1.40.0 | Google Gemini API |
| `@mistralai/mistralai` ^2.2.0 | Mistral AI API |
| `openai` 6.26.0 | OpenAI + compatible providers (Codex, Azure, Copilot) |
| `zod` ^3.24.0 \|\| ^4.0.0 | Schema validation for API responses |
| `zod-to-json-schema` ^3.24.6 | Tool schema generation |
| `typebox` ^1.1.24 | TypeBox schema runtime |
| `partial-json` ^0.1.7 | Streaming JSON parsing for SSE responses |
| `undici` ^7.19.1 | HTTP client (fetch with proxy support) |
| `proxy-agent` ^6.5.0 | HTTP/HTTPS proxy support |
| `chalk` ^5.6.2 | CLI color output |

### packages/coding-agent (`@earendil-works/pi-coding-agent`)

Main CLI agent with tools, session management, and interactive TUI.

| Dependency | Purpose |
|------------|---------|
| `@earendil-works/pi-agent-core` ^0.74.0 | Internal: agent state machine |
| `@earendil-works/pi-ai` ^0.74.0 | Internal: LLM provider abstraction |
| `@earendil-works/pi-tui` ^0.74.0 | Internal: terminal UI rendering |
| `@silvia-odwyer/photon-node` ^0.3.4 | Image processing (WASM-based) |
| `glob` ^13.0.1 | File pattern matching for Glob tool |
| `ignore` ^7.0.5 | .gitignore-style filtering |
| `marked` ^15.0.12 | Markdown-to-HTML for export |
| `yaml` ^2.8.2 | YAML parsing (config, frontmatter) |
| `uuid` ^14.0.0 | Session and message ID generation |
| `diff` ^8.0.2 | Unified diff for Edit tool |
| `proper-lockfile` ^4.1.2 | File locking for concurrent session safety |
| `jiti` ^2.7.0 | Runtime TypeScript loading for extensions |
| `minimatch` ^10.2.3 | Glob pattern matching |
| `extract-zip` ^2.0.1 | Archive extraction |
| `file-type` ^21.1.1 | MIME type detection |
| `strip-ansi` ^7.1.0 | ANSI escape code stripping |
| `chalk` ^5.5.0 | CLI color output |
| `cli-highlight` ^2.1.11 | Syntax highlighting in terminal |
| `hosted-git-info` ^9.0.2 | Git remote URL parsing |
| `undici` ^7.19.1 | HTTP client |
| `typebox` ^1.1.24 | TypeBox schema runtime |

### packages/tui (`@earendil-works/pi-tui`)

Differential-rendering terminal UI library. No intra-monorepo dependencies in production.

| Dependency | Purpose |
|------------|---------|
| `chalk` ^5.5.0 | Color and style primitives |
| `marked` ^15.0.12 | Markdown rendering in terminal |
| `get-east-asian-width` ^1.3.0 | CJK character width calculation |
| `mime-types` ^3.0.1 | MIME type handling for attachments |
| `@types/mime-types` ^2.1.4 | TypeScript types for mime-types |
| `koffi` ^2.9.0 | Native FFI bindings (optional, platform features) |

### packages/web-ui (`@earendil-works/pi-web-ui`)

Web component library for browser-based AI chat interfaces.

| Dependency | Purpose |
|------------|---------|
| `@earendil-works/pi-ai` ^0.74.0 | Internal: LLM provider abstraction |
| `@earendil-works/pi-tui` ^0.74.0 | Internal: shared rendering utilities |
| `@lmstudio/sdk` ^1.5.0 | LM Studio local model integration |
| `ollama` ^0.6.0 | Ollama local model integration |
| `lit` ^3.3.1 (peer) | Web Components base framework |
| `@mariozechner/mini-lit` ^0.2.0 (peer) | Lightweight Lit wrapper |
| `pdfjs-dist` 5.4.394 | PDF rendering in browser |
| `docx-preview` ^0.3.7 | Word document preview |
| `jszip` ^3.10.1 | ZIP/DOCX archive handling |
| `xlsx` 0.20.3 | Excel spreadsheet parsing |
| `lucide` ^0.544.0 | Icon library |
| `typebox` ^1.1.24 | TypeBox schema runtime |

### packages/agent (`@earendil-works/pi-agent-core`)

Stateful agent abstraction with transport layer and pending message queue.

| Dependency | Purpose |
|------------|---------|
| `@earendil-works/pi-ai` ^0.74.0 | Internal: LLM types and streaming |
| `typebox` ^1.1.24 | TypeBox schema runtime |

## Workspace Structure

The monorepo root `package.json` defines the following workspaces:

```
packages/*                                              — All five core packages
packages/web-ui/example                                 — Web UI demo app
packages/coding-agent/examples/extensions/with-deps     — Extension with npm deps
packages/coding-agent/examples/extensions/custom-provider-anthropic
packages/coding-agent/examples/extensions/custom-provider-gitlab-duo
packages/coding-agent/examples/extensions/sandbox
```

Build order (from `scripts.build`):
```
tui -> ai -> agent -> coding-agent -> web-ui
```

This ordering reflects the dependency hierarchy: `tui` and `ai` have no intra-monorepo deps, `agent` depends on `ai`, `coding-agent` depends on all three, and `web-ui` depends on `ai` and `tui`.

## Circular Dependency Check

**No true circular dependencies detected** in production code.

The two apparent cycles in the graph data are test-only:

1. `tui → coding-agent` (4 edges): All edges traced to `tui/src/keybindings.ts` importing from `coding-agent/src/core/keybindings.ts`. This is a genuine layering violation in production source — `tui` should be keybinding-agnostic. However, it does not create a build-time cycle because `coding-agent` depends on `tui`, not vice versa in `package.json`.

2. `tui → web-ui` (44 edges) and `coding-agent → web-ui` (339 edges): All sampled edges originate in test files (`*/test/*.ts`). Neither `packages/tui` nor `packages/coding-agent` declare `@earendil-works/pi-web-ui` as a dependency in `package.json`, confirming these are test-harness cross-references only.

**Recommendation**: Extract keybinding constants shared between `tui` and `coding-agent` into a separate `@earendil-works/pi-shared` package or into `packages/ai` (which both already depend on) to eliminate the layering issue in `tui/src/keybindings.ts`.

## Cross-References

- Module details: `modules.md`
- Architecture: `overview.md`
