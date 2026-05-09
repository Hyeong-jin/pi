# Pi Data Flow — User Input to Response

This is the end-to-end path of one message through Pi.

## Sequence Diagram

```mermaid
sequenceDiagram
    participant U as User
    participant TUI as TUI Editor
    participant IM as InteractiveMode
    participant AS as AgentSession
    participant CTX as Context Builder
    participant AL as AgentLoop
    participant API as AI Provider (Anthropic)
    participant SSE as AssistantMessageEventStream
    participant TOOL as Tool Dispatcher
    participant UI as UI Renderer

    U->>TUI: keystroke / Enter
    TUI->>TUI: handleInput(data)
    TUI->>TUI: submitValue()
    TUI-->>IM: onSubmit(text)
    IM->>AS: prompt(text, options)
    AS->>AS: _expandSkillCommand() / expandPromptTemplate()
    AS->>AS: _extensionRunner.emitBeforeAgentStart()
    AS->>CTX: buildSystemPrompt(options)
    CTX->>CTX: assemble [system, tools, contextFiles, skills]
    AS->>AL: agent.prompt(messages)
    AL->>AL: runLoop() — outer + inner loop
    AL->>API: streamSimple(model, context, options)
    API->>SSE: push(start, text_delta, ..., done)
    SSE-->>IM: message_update events
    IM-->>U: rendered streaming output

    alt Tool call detected (stopReason = toolUse)
        SSE->>AL: toolcall_start / toolcall_delta events
        AL->>TOOL: prepareToolCall() + beforeToolCall hook
        TOOL->>TOOL: validateArgs + permission gate
        TOOL->>TOOL: tool.execute(id, args, signal)
        TOOL-->>AL: ToolResultMessage
        AL->>AL: append tool_result to context
        AL->>API: stream(model, updated context)
        Note over AL,API: inner loop continues until no tool calls
    end

    AL-->>AS: agent_end event (all messages)
    AS->>AS: _checkCompaction() + _handleRetryableError()
    AS-->>IM: message_end event
    IM-->>U: final rendered output
```

## 7 Stops Detail

### Stop 1: Keyboard Input to Message

**File:** `packages/tui/src/components/editor.ts:1188` (`submitValue`)
**Also:** `packages/tui/src/components/input.ts:47` (`Input.handleInput`) — single-line mode

Key mechanics:
- `handleInput(data: string)` receives raw terminal bytes including ANSI escape sequences
- Bracketed paste mode (`\x1b[200~` ... `\x1b[201~`) is buffered and handled as a unit, stripping newlines before inserting
- Keybinding dispatcher matches `data` against named actions (`tui.input.submit`, `tui.editor.deleteWordBackward`, etc.)
- `Enter` or the configured submit binding calls `submitValue()` which fires `onSubmit(text)`
- Kitty protocol CSI-u sequences (`\x1b[97u`) are decoded before the control-character guard
- The TUI dispatches input through `packages/tui/src/tui.ts:589` (`handleInput`) to the currently focused component

### Stop 2: Interactive Mode to AgentSession

**File:** `packages/coding-agent/src/modes/interactive/interactive-mode.ts`

Key mechanics:
- `InteractiveMode` registers the editor's `onSubmit` callback during setup
- On submit, it calls `agentSession.prompt(text, { streamingBehavior: ... })` — the single public entry point
- While streaming, new input is queued as either `steer` (interrupt after current tool batch) or `followUp` (wait for agent to finish) depending on the mode
- `AgentSession.prompt()` returns a `Promise<void>`; the UI subscribes to events rather than awaiting the result directly

### Stop 3: Context Build

**File:** `packages/coding-agent/src/core/system-prompt.ts:28` (`buildSystemPrompt`)

Key mechanics:
- `buildSystemPrompt(options: BuildSystemPromptOptions)` assembles the full system prompt string
- Inputs: `cwd`, `selectedTools`, `toolSnippets`, `promptGuidelines`, `contextFiles`, `skills`, `customPrompt`, `appendSystemPrompt`
- If `customPrompt` is provided (user-defined), it is used as-is with appended context sections
- Default prompt declares Pi as a coding assistant harness and lists available tools by one-line snippet
- Skills are formatted and appended via `formatSkillsForPrompt(skills)` (read tool must be active)
- Date (`YYYY-MM-DD`) and `cwd` are always appended last
- Called from `AgentSession._rebuildSystemPrompt()` which also gathers tool snippets and guidelines
- The prompt is rebuilt whenever active tools change (`setActiveToolsByName`) or extensions modify resources

### Stop 4: LLM Provider Call

**Registry:** `packages/ai/src/api-registry.ts:66` (`registerApiProvider`)
**Provider:** `packages/ai/src/providers/anthropic.ts:421` (`streamAnthropic`)

Key mechanics:
- `apiProviderRegistry` is a `Map<Api, RegisteredApiProvider>` keyed on the API string (e.g., `"anthropic-messages"`)
- `registerApiProvider(provider)` wraps `stream` and `streamSimple` with model-api mismatch guards
- `AgentSession` resolves the current model's API string and calls `getApiProvider(api).streamSimple(model, context, options)`
- `streamAnthropic` constructs `MessageCreateParamsStreaming`, sets beta headers (fine-grained tool streaming, interleaved thinking), and calls `client.messages.create({ stream: true })`
- Auth is resolved via `ModelRegistry.getApiKeyAndHeaders(model)` — API keys, OAuth tokens, or custom headers
- Tool names are normalized to Claude Code canonical casing (e.g., `read` → `Read`) via `toClaudeCodeName()`
- Cache control is applied to system prompt and initial context for Anthropic prompt caching

### Stop 5: Streaming Events

**File:** `packages/ai/src/utils/event-stream.ts:68` (`AssistantMessageEventStream`)

Key mechanics:
- `AssistantMessageEventStream` extends `EventStream<AssistantMessageEvent, AssistantMessage>`
- `EventStream` is a push-based async iterable: producers call `push(event)`, consumers use `for await`
- When `isComplete(event)` returns true (`type === "done"` or `type === "error"`), the stream closes and resolves `finalResultPromise`
- The Anthropic provider maps raw SSE events to typed `AssistantMessageEvent` variants:
  - `{ type: "start" }` — stream opened, initial partial message
  - `{ type: "text_start" }` — new text content block
  - `{ type: "text_delta" }` — incremental text token
  - `{ type: "thinking_start" }` / `{ type: "thinking_delta" }` — reasoning tokens (when thinking enabled)
  - `{ type: "toolcall_start" }` — tool use block begins
  - `{ type: "toolcall_delta" }` — partial tool input JSON (fine-grained streaming beta)
  - `{ type: "toolcall_end" }` — tool call complete with full JSON input
  - `{ type: "done", message }` — final `AssistantMessage` with full usage stats
  - `{ type: "error", error }` — error message (overloaded, rate limit, context overflow)
- `AgentLoop.streamAssistantResponse()` iterates the stream and emits `message_update` events for live UI rendering
- `AgentSession` re-emits `message_update` to all subscribed listeners (interactive mode renders immediately)

### Stop 6: Tool Execution

**Dispatcher:** `packages/agent/src/agent-loop.ts:529` (`prepareToolCall`) + `executeToolCalls`
**Permission gate:** `packages/agent/src/agent-loop.ts:548` (`beforeToolCall` hook)

Key mechanics:
- After `streamAssistantResponse` returns a message with `stopReason === "toolUse"`, `executeToolCalls` is called
- `prepareToolCall()` resolves the named tool from the active tool registry, validates arguments against the JSON schema, then fires the `beforeToolCall` hook
- The `beforeToolCall` hook (`AgentSession._installAgentToolHooks`) delegates to `ExtensionRunner.emitToolCall()` — this is where extension-provided permission gates run
- If the hook returns `{ block: true }`, the tool call receives an error result without executing
- `executePreparedToolCall()` calls `tool.execute(id, args, signal)` and emits `tool_execution_start`, `tool_execution_update`, `tool_execution_end` events
- Built-in tools: `read`, `bash`, `edit`, `write`, `grep`, `find`, `ls` — defined in `packages/coding-agent/src/core/tools/`
- Each `ToolResultMessage` is appended to `currentContext.messages` before the next LLM call
- `afterToolCall` hook runs post-execution, allowing extensions to intercept or transform tool results

### Stop 7: Multi-Turn Loop Exit

**File:** `packages/agent/src/agent-loop.ts:155` (`runLoop`)

Key mechanics:
- `runLoop` maintains an outer loop (follow-up messages) and inner loop (tool calls + steering)
- Inner loop continues while `hasMoreToolCalls === true` or `pendingMessages.length > 0`
- Exit from inner loop occurs when the LLM returns a message with no tool calls (`stopReason !== "toolUse"`)
- `StopReason` union (`packages/ai/src/types.ts:212`):
  - `"stop"` — natural end of response
  - `"length"` — max tokens reached
  - `"toolUse"` — tool calls present; loop continues
  - `"error"` — API or provider error
  - `"aborted"` — user aborted via `agent.abort()`
- On `"error"` or `"aborted"`, the loop emits `agent_end` immediately without processing tool calls
- After inner loop exits, `getFollowUpMessages()` is polled — if messages are waiting, the outer loop continues
- `shouldStopAfterTurn` callback is checked each turn, allowing extensions to force early termination
- `AgentSession` handles post-loop work: `_checkCompaction()` (threshold/overflow), `_handleRetryableError()` (exponential backoff retry for 429/500/503/overloaded)

## Key Architectural Insights

- **Streaming is first-class**: Pi never accumulates LLM responses in a buffer before rendering. `AssistantMessageEventStream` delivers tokens to the UI the moment they arrive from the provider. The `message_update` event chain runs synchronously within the agent event queue.

- **Tool result re-entry is append-only**: `ToolResultMessage` objects are appended to `currentContext.messages` and the loop calls `streamAssistantResponse` again. This is not a new session — the same `AgentContext` accumulates the full conversation history including tool calls and results.

- **Stateless loop, stateful session**: `runLoop()` and `streamAssistantResponse()` are pure functions operating on `AgentContext`. `AgentSession` wraps them with state: event subscription, session persistence, compaction, retry, streaming queues, and extension lifecycle.

- **Extension hooks at every boundary**: `beforeToolCall`, `afterToolCall`, `before_agent_start`, `message_end`, `input` — extensions can intercept or transform data at each major step. `ExtensionRunner` manages all registered handlers and emits events sequentially.

- **Permission gate is a hook, not a built-in**: Tool permission checking is not baked into the agent loop. It is an `ExtensionRunner` hook (`tool_call` event). The interactive mode registers permission prompts via this hook, keeping the core loop permission-agnostic.

- **Context compaction is transparent**: When context exceeds the threshold, `AgentSession._checkCompaction()` compacts the session and updates `agent.state.messages` in place. The agent loop continues without awareness of compaction — it always sees the current context window.

## Cross-References

- Entry points for different invocation modes (interactive, print, RPC): `entry-points.md`
- Tool dispatch detail and extension tool registration: `extension-points.md`
- Provider selection and model registry detail: `provider-routing.md`
