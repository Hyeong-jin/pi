# Pi Monorepo — Entry Points

> Generated: 2026-05-10 (HEAD `981bcc9d`)
> Sources: `codemap -deps -json packages`, `package.json` (workspace + per-package), `graphify-out/graph.json` (fresh)
> Regenerate: `/pi-codemaps`

This file catalogs every callable surface the monorepo exposes: CLI binaries, SDK barrels, RPC servers, web UI mounting points, and the extension API.

## CLI binaries

| Binary | Source | Bootstrap | Notes |
|---|---|---|---|
| `pi` | `packages/coding-agent/src/cli.ts` | `import { main }` from `./main.js` then `main(process.argv.slice(2))` | Sets `process.title = APP_NAME`; disables undici body/headers timeouts so long-running local LLMs don't abort SSE streams |
| `pi-ai` | `packages/ai/src/cli.ts` | npm `bin` `pi-ai` → `dist/cli.js` | Standalone provider-test CLI |
| (bundled) | `packages/coding-agent/src/bun/cli.ts` | Bun-bundled distribution variant | Used when shipping a single-file binary |
| `package-manager-cli` | `packages/coding-agent/src/package-manager-cli.ts` | Standalone PM CLI for extension installs | — |

### `main()` entry

`packages/coding-agent/src/main.ts:423` exports `async function main(args, options?)`. It is the central CLI orchestrator (32 imports — second only to `interactive-mode.ts`).

### Run modes (selected at runtime by `main()`)

| Mode | Entry function | File |
|---|---|---|
| Interactive TUI | `InteractiveMode` (class) | `packages/coding-agent/src/modes/interactive/interactive-mode.ts:229` |
| Print | `runPrintMode(runtimeHost, options)` | `packages/coding-agent/src/modes/print-mode.ts:32` |
| RPC | `runRpcMode(runtimeHost)` | `packages/coding-agent/src/modes/rpc/rpc-mode.ts:48` |

## SDK / library main entries

| Package | `main` | Public barrel |
|---|---|---|
| `@earendil-works/pi-coding-agent` | `dist/index.js` | `packages/coding-agent/src/index.ts` (re-exports `AgentSession`, `ModelRegistry`, `DefaultPackageManager`, `DefaultResourceLoader`, `convertToLlm`, event-bus, footer-data-provider, source-info, …) |
| `@earendil-works/pi-ai` | `dist/index.js` | `packages/ai/src/index.ts` (re-exports `api-registry`, `env-api-keys`, `models`, all providers' option types, `register-builtins`, `session-resources`, `stream`, `types`) |
| `@earendil-works/pi-agent-core` | `dist/index.js` | `packages/agent/src/index.ts` |
| `@earendil-works/pi-tui` | `dist/index.js` | `packages/tui/src/index.ts` |
| `@earendil-works/pi-web-ui` | `dist/index.js` | `packages/web-ui/src/index.ts` |

### `pi-coding-agent` subpath exports

- `.` → main SDK
- `./hooks` → hook helpers (file path resolved by tsconfig/dist mapping)

### `pi-ai` subpath exports (per `package.json`)

`./anthropic`, `./azure-openai-responses`, `./bedrock-provider`, `./google`, `./google-vertex`, `./mistral`, `./oauth`, `./openai-codex-responses`, `./openai-completions`, `./openai-responses` — each maps to a file under `packages/ai/src/providers/`.

### `pi-web-ui` subpath exports

`.` and `./app.css`.

## RPC surface

`packages/coding-agent/src/modes/rpc/`:

| File | Role |
|---|---|
| `rpc-mode.ts:48` | `runRpcMode(runtimeHost)` — JSON-RPC server entry |
| `rpc-types.ts` | RPC method/type definitions |
| `rpc-client.ts` | Client helper for in-process or spawned RPC |
| `jsonl.ts` | JSONL framing |

Member of the `rpc_protocol_stack` hyperedge (graph confidence 0.97).

## Web UI mounting points

| Surface | File |
|---|---|
| Library root | `packages/web-ui/src/index.ts` |
| Chat shell | `packages/web-ui/src/ChatPanel.ts` |
| Example app | `packages/web-ui/example/src/main.ts` (registered as a workspace) |
| Sandbox runtime | `packages/web-ui/src/components/sandbox/RuntimeMessageRouter.ts` (hyperedge `Sandbox Runtime Message Pipeline`, confidence 1.0) |
| Stylesheet | `packages/web-ui/src/app.css` (subpath export `./app.css`) |

## Extension API (coding-agent)

The extension surface is loaded by `packages/coding-agent/src/core/extensions/loader.ts` (19 imports). Type contract: `packages/coding-agent/src/core/extensions/types.ts` (20 imports — second-highest in core).

### Bundled example extensions (74 entries under `packages/coding-agent/examples/extensions/`)

Single-file extensions (excerpt): `auto-commit-on-exit`, `bash-spawn-hook`, `bookmark`, `border-status-editor`, `built-in-tool-renderer`, `claude-rules`, `commands`, `confirm-destructive`, `custom-compaction`, `custom-footer`, `custom-header`, `dirty-repo-guard`, `dynamic-tools`, `event-bus`, `file-trigger`, `git-checkpoint`, `github-issue-autocomplete`, `handoff`, `hello`, `inline-bash`, `input-transform`, `interactive-shell`, `mac-system-theme`, `message-renderer`, `minimal-mode`, `modal-editor`, `model-status`, `notify`, `permission-gate`, `preset`, `prompt-customizer`, `protected-paths`, `provider-payload`, `qna`, `question`, `questionnaire`, `reload-runtime`, `rpc-demo`, `send-user-message`, `session-name`, `shutdown-command`, `snake`, `space-invaders`, `ssh`, `status-line`, `structured-output`, `subagent` (also dir), `summarize`, `system-prompt-header`, `tic-tac-toe`, `timed-confirm`, `titlebar-spinner`, `todo`, `tool-override`, `tools`, `trigger-compact`, `truncated-tool`, `widget-placement`, `working-indicator`, `working-message-test`, `pirate`, `rainbow-editor`, `hidden-thinking-label`.

Directory-based examples (each is its own workspace): `custom-provider-anthropic`, `custom-provider-gitlab-duo`, `doom-overlay`, `dynamic-resources`, `plan-mode`, `sandbox`, `subagent`, `with-deps`. Of these, `custom-provider-anthropic`, `custom-provider-gitlab-duo`, `sandbox`, `with-deps` are listed in the root `package.json` `workspaces` array (the rest live under `examples/extensions/` but are not workspaces).

## Configuration / tooling entry points

| File | Role |
|---|---|
| Root `package.json` | Workspaces, release scripts (`release:major/minor/patch`), `version:set`, `publish` |
| `scripts/release.mjs` | Release driver |
| `scripts/sync-versions.js` | Version sync across workspace |
| `scripts/session-context-stats.mjs`, `tool-stats.ts`, `cost.ts`, `stats.ts` | Telemetry / inspection scripts |
| `scripts/profile-coding-agent-node.mjs` | Node profiler |
| `scripts/check-browser-smoke.mjs`, `browser-smoke-entry.ts` | Browser smoke test |
| `vitest.config.*` (per package) | Test runner config |
| `tsconfig*.json` | TS build config |

## Programmatic composition root

`AgentSession` (`packages/coding-agent/src/core/agent-session.ts:244`, degree 113) is the single composition point: callers (CLI `main`, `runRpcMode`, `runPrintMode`, `InteractiveMode`) construct an `AgentSession` and hand it the services from `agent-session-services.ts` and runtime from `agent-session-runtime.ts` (member of `Agent Session Lifecycle Pattern` hyperedge).
