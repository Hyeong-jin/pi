# Pi Customization Study Roadmap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build architectural fluency with the Pi monorepo over ~10-12 weeks of guided study so the learner can confidently propose major fork-level changes that match their personal taste and workflow.

**Architecture:** Three-phase blended curriculum — Phase B (Flow-driven, Week 1-4) → Phase A (Layered, Week 5-8) → Phase C (Concept-driven, Week 9-12). Each task produces a markdown study note plus small experiment artifacts under `docs/study/`. Every task follows the same per-topic cycle: define question → graphify exploration → focused file reading → small experiment → note → graph save.

**Tech Stack:** TypeScript / Node.js (Pi monorepo), graphify (1023-node knowledge graph at `graphify-out/graph.json`), markdown notes, mermaid for diagrams, vitest for experiments.

**Note format deviation from standard plan:** This is a *study plan*, not a feature implementation. Tasks produce markdown notes and small experiment scripts rather than production code. "Verify" steps check that the note exists with required sections and that an experiment artifact is captured. TDD red-green-refactor does not apply here — instead each task has a "Question / Read / Experiment / Note / Save" cycle.

---

## File Structure

```
docs/study/
├── README.md                       # Living progress index
├── _template.md                    # Per-note template
├── phase-b-flow/                   # 7 stop notes + flow diagram
│   ├── stop-01-cli-input.md
│   ├── stop-02-agent-loop.md
│   ├── stop-03-context-building.md
│   ├── stop-04-llm-call.md
│   ├── stop-05-streaming.md
│   ├── stop-06-tool-execution.md
│   ├── stop-07-multiturn-exit.md
│   └── full-flow-diagram.mmd
├── phase-a-layers/                 # 4 package summary notes + dep graph
│   ├── package-ai-extras.md
│   ├── package-agent.md
│   ├── package-coding-agent.md
│   ├── package-tui-and-web-ui.md
│   └── dependency-graph.mmd
├── phase-c-concepts/               # 4 concept comparison notes (week 12 = synthesis)
│   ├── tool-design.md
│   ├── skill-system.md
│   ├── context-memory.md
│   └── fork-decisions.md           # Final synthesis document
└── experiments/                    # date-stamped experiment scripts/output
    └── (free-form, one subdirectory per task that has a code experiment)
```

Each `phase-*-*.md` file uses the shared `_template.md` structure (Question / Graph Exploration / Files Read / Experiment / Findings / Open Questions).

---

## Per-Topic Cycle (apply to every task)

Every Phase B/A/C task follows this 6-step cycle:

1. **Question (1 line):** What single thing do I want to understand?
2. **Graph exploration:** Run `/graphify query "<keywords>"` or `/graphify path "X" "Y"` to find entry-point nodes and their source_locations.
3. **Files read (1-3):** Open the files identified by graphify; read with focus.
4. **Experiment (~1-2 hours):** Inject a `console.log`, modify a test, run a small script, or write a tiny patch — observe behavior.
5. **Note (markdown):** Fill in the 6 sections of `_template.md` based on what you learned.
6. **Graph save:** `graphify save-result --question "..." --answer "..." --type query --nodes ...` so the next `--update` can absorb the finding.

The "Steps" in each task below assume this cycle; only deviations are spelled out.

---

### Task 0: Study scaffold and progress index

**Goal:** Create the `docs/study/` directory tree, the per-note template, and the README progress index so subsequent tasks have a place to write.

**Files:**
- Create: `docs/study/README.md`
- Create: `docs/study/_template.md`
- Create: `docs/study/phase-b-flow/.gitkeep`
- Create: `docs/study/phase-a-layers/.gitkeep`
- Create: `docs/study/phase-c-concepts/.gitkeep`
- Create: `docs/study/experiments/.gitkeep`

**Acceptance Criteria:**
- [ ] `docs/study/README.md` lists all 16 tasks (Tasks 0-15) with checkbox status `- [ ]`
- [ ] `docs/study/_template.md` contains 6 sections: Question, Graph Exploration, Files Read, Experiment, Findings, Open Questions
- [ ] All four subdirectories exist and are tracked in git (via `.gitkeep`)

**Verify:** `ls docs/study/ && head docs/study/README.md docs/study/_template.md`

**Steps:**

- [ ] **Step 1: Write `docs/study/_template.md`**

```markdown
# {{Topic title}}

## Question
> What single thing am I trying to understand here?

## Graph Exploration
- Command: `graphify query "..."`
- Key nodes found:
  - `node_id` — `path/to/file.ts:LINE`
  - ...

## Files Read
- `packages/.../file1.ts` — focus on `functionName()` (~lines X-Y)
- `packages/.../file2.ts` — read the whole module (~Z lines)

## Experiment
What I changed / ran:
```bash
# command
```

What I observed:
- ...

Patch / log output saved to: `docs/study/experiments/<task-id>/...`

## Findings
1. **Mechanism:** How it actually works
2. **Why this design:** What problem this solves vs alternatives
3. **Surprising:** Something I expected to be different

## Open Questions
- [ ] Question 1 to revisit
- [ ] Question 2 — could be a future fork decision

## Graph Save
```bash
graphify save-result \
  --question "..." \
  --answer "..." \
  --type query \
  --nodes nodeA nodeB
```
```

- [ ] **Step 2: Write `docs/study/README.md`**

```markdown
# Pi Customization Study — Progress Index

Roadmap: 3-phase blended curriculum (B → A → C), ~10-12 weeks.
Spec: [docs/superpowers/specs/2026-05-09-pi-customization-study-roadmap-design.md](../superpowers/specs/2026-05-09-pi-customization-study-roadmap-design.md)
Plan: [docs/superpowers/plans/2026-05-09-pi-customization-study-roadmap.md](../superpowers/plans/2026-05-09-pi-customization-study-roadmap.md)

## Status

### Phase B — Flow-Driven (Week 1-4)
- [ ] Task 1: Stop 1 — CLI Input → `phase-b-flow/stop-01-cli-input.md`
- [ ] Task 2: Stop 2 — Agent Loop → `phase-b-flow/stop-02-agent-loop.md`
- [ ] Task 3: Stop 3 — Context Building → `phase-b-flow/stop-03-context-building.md`
- [ ] Task 4: Stop 4 — LLM Call → `phase-b-flow/stop-04-llm-call.md`
- [ ] Task 5: Stop 5 — Streaming → `phase-b-flow/stop-05-streaming.md`
- [ ] Task 6: Stop 6 — Tool Execution → `phase-b-flow/stop-06-tool-execution.md`
- [ ] Task 7: Stop 7 — Multi-turn Exit → `phase-b-flow/stop-07-multiturn-exit.md`
- [ ] Task 8: Phase B Synthesis — Full Flow Diagram → `phase-b-flow/full-flow-diagram.mmd`

### Phase A — Layered (Week 5-8)
- [ ] Task 9: ai package extras → `phase-a-layers/package-ai-extras.md`
- [ ] Task 10: agent package → `phase-a-layers/package-agent.md`
- [ ] Task 11: coding-agent package → `phase-a-layers/package-coding-agent.md`
- [ ] Task 12: tui + web-ui packages → `phase-a-layers/package-tui-and-web-ui.md`
- [ ] Task 13: Phase A Synthesis — Hand-drawn Dependency Graph → `phase-a-layers/dependency-graph.mmd`

### Phase C — Concept-Driven (Week 9-12)
- [ ] Task 14: Tool design comparison → `phase-c-concepts/tool-design.md`
- [ ] Task 15: Skill / Subagent comparison → `phase-c-concepts/skill-system.md`
- [ ] Task 16: Context / Memory comparison → `phase-c-concepts/context-memory.md`
- [ ] Task 17: Fork decisions synthesis → `phase-c-concepts/fork-decisions.md`

## Cycle reminder
Question → Graph exploration → Files read → Experiment → Note → Graph save
```

- [ ] **Step 3: Create `.gitkeep` files**

```bash
mkdir -p docs/study/phase-b-flow docs/study/phase-a-layers docs/study/phase-c-concepts docs/study/experiments
touch docs/study/phase-b-flow/.gitkeep docs/study/phase-a-layers/.gitkeep docs/study/phase-c-concepts/.gitkeep docs/study/experiments/.gitkeep
```

- [ ] **Step 4: Commit**

```bash
git add docs/study/
git commit -m "docs(study): scaffold Pi 커스터마이징 학습 디렉토리 구조"
```

---

### Task 1: Stop 1 — CLI Input

**Goal:** Understand how a key press in the terminal becomes the message string the agent receives.

**Question:** Where does keyboard input get captured, and through which data structure does it travel before reaching the agent loop?

**Files (read-only exploration):**
- `packages/tui/src/index.ts` (or whichever file `package.json#main` points to)
- `packages/coding-agent/src/cli.ts`
- One TUI rendering file (find via graphify)

**Files created:**
- `docs/study/phase-b-flow/stop-01-cli-input.md`
- `docs/study/experiments/task-01/log-injection.diff` (the experimental patch)

**Acceptance Criteria:**
- [ ] Note answers: (a) where is keyboard input captured, (b) what TS type carries the message into the agent layer, (c) is there a difference between TUI mode and direct CLI invocation
- [ ] Note cites at least 3 specific `path:line` source locations
- [ ] Experiment patch saved under `docs/study/experiments/task-01/` with observed log output
- [ ] README.md Task 1 checkbox marked `[x]`

**Verify:** `test -f docs/study/phase-b-flow/stop-01-cli-input.md && grep -c '^##' docs/study/phase-b-flow/stop-01-cli-input.md` returns at least 6

**Steps:**

- [ ] **Step 1: Graph exploration**

```bash
/graphify query "tui input keyboard message" --budget 1500
/graphify path "cli" "tui"
```

Record the 3-5 most relevant nodes and their source_locations.

- [ ] **Step 2: Read the entry files**

Open `packages/tui/package.json` to find the `main` entry, then open that file plus `packages/coding-agent/src/cli.ts`. Skim the entire CLI bootstrap (~100-300 LOC).

- [ ] **Step 3: Run the experiment — log injection**

In one of the input handler functions, temporarily add `console.error("[STUDY] input:", JSON.stringify(input));`. Run `node packages/coding-agent/dist/cli.js` (or the dev command), type 1-2 messages, observe stderr.

Save the diff:
```bash
git diff > docs/study/experiments/task-01/log-injection.diff
```

Revert the change:
```bash
git checkout -- packages/tui/ packages/coding-agent/
```

- [ ] **Step 4: Write the note**

Copy `docs/study/_template.md` to `docs/study/phase-b-flow/stop-01-cli-input.md` and fill in all 6 sections. Specifically include:
- Findings: the TS type chain (e.g., `string` → `UserMessage` → `Message[]`)
- Findings: difference between TUI mode (interactive loop) and CLI mode (one-shot)
- Open Questions: anything that surprised you about the layering

- [ ] **Step 5: Save to graph**

```bash
graphify save-result \
  --question "How does CLI input become an agent message?" \
  --answer "<2-3 sentence summary>" \
  --type query \
  --nodes <node1> <node2> <node3>
```

- [ ] **Step 6: Update README progress**

Mark Task 1 as `[x]` in `docs/study/README.md`.

- [ ] **Step 7: Commit**

```bash
git add docs/study/
git commit -m "study(stop-01): CLI 입력 → agent 메시지 변환 흐름"
```

---

### Task 2: Stop 2 — Agent Loop

**Goal:** Understand what one "turn" of the agent loop is and how tool calls and responses cycle within it.

**Question:** Inside `packages/coding-agent`, where is the main loop, what defines a "turn", and how do tool calls re-enter the loop?

**Files:**
- Find via graphify: the agent loop file in `packages/coding-agent/src/` (likely `agent.ts` or `loop.ts`)
- `packages/agent/src/*` (the base abstraction)

**Files created:**
- `docs/study/phase-b-flow/stop-02-agent-loop.md`
- `docs/study/experiments/task-02/turn-trace.txt` (logged trace of one turn)

**Acceptance Criteria:**
- [ ] Note describes the loop's exit conditions (when does it stop calling LLM)
- [ ] Note has a numbered sequence: "user input → LLM call → maybe tool calls → LLM call again → final assistant message"
- [ ] Note answers: what data accumulates across turns vs what is per-turn ephemeral
- [ ] Experiment captures one full turn's worth of trace output
- [ ] README updated

**Verify:** `grep -c '^##' docs/study/phase-b-flow/stop-02-agent-loop.md` >= 6

**Steps:**

- [ ] **Step 1: Graph exploration**

```bash
/graphify query "agent loop turn iteration" --budget 1500
/graphify explain "complete()"   # this was a god node — likely the main entry
```

- [ ] **Step 2: Read the loop file end-to-end**

Find the loop. Pay attention to:
- The `while` or recursion structure
- How messages are appended
- Where `stream()` from `packages/ai` gets invoked
- The exit condition (likely a `stop_reason`)

- [ ] **Step 3: Experiment — trace one turn**

Add a single `console.error("[turn]", { stopReason, toolCalls: msg.toolCalls?.length })` at the top of the loop body. Run a query that triggers exactly one tool call (e.g., "list files in current dir"). Save stderr to `docs/study/experiments/task-02/turn-trace.txt`.

- [ ] **Step 4: Write the note**

In Findings, draw a small ASCII or mermaid sequence:
```
User
  ↓ input
Loop iteration 1: build context → stream(LLM) → assistant msg with toolCalls
  ↓ execute tools, append toolResult messages
Loop iteration 2: stream(LLM) → assistant msg, no tool calls, stop_reason="stop"
  ↓
Output to user, await next input
```

- [ ] **Step 5-7: graph save / README / commit**

```bash
git commit -m "study(stop-02): agent 루프 한 turn 추적"
```

---

### Task 3: Stop 3 — Context Building

**Goal:** Understand how the system prompt, tool catalog, and message history get assembled into the request that goes to the LLM.

**Question:** Where is the system prompt defined, where are tools enumerated, and how is the final `messages` array constructed before each LLM call?

**Files:**
- The context builder in `packages/coding-agent/src/`
- `packages/coding-agent/src/tools/` (or wherever the tool catalog lives)
- `packages/ai/src/types.ts` (review `Message`, `Context`, `Tool` types)

**Files created:**
- `docs/study/phase-b-flow/stop-03-context-building.md`
- `docs/study/experiments/task-03/captured-context.json` (one captured Context object)

**Acceptance Criteria:**
- [ ] Note answers: how is the tool list shaped (JSON Schema? TypeBox? other?), and how is it sent to the provider
- [ ] Note answers: what fields are stable across turns vs rebuilt each turn
- [ ] Experiment captures one full Context object before LLM call (JSON dump)
- [ ] README updated

**Verify:** `jq . docs/study/experiments/task-03/captured-context.json | head -20` shows valid JSON with `messages`, `system`, `tools` keys

**Steps:**

- [ ] **Step 1: Graph exploration**

```bash
/graphify query "system prompt tools context build messages"
/graphify explain "transformMessages"
```

- [ ] **Step 2: Read context-build code**

Identify the function that builds the request right before `stream()` is called. Read it carefully. Note tool schema generation logic.

- [ ] **Step 3: Experiment — capture one Context**

Inject `fs.writeFileSync('/tmp/context-dump.json', JSON.stringify(context, null, 2))` just before the LLM call. Run a simple query. Move:
```bash
mv /tmp/context-dump.json docs/study/experiments/task-03/captured-context.json
```

Revert your patch.

- [ ] **Step 4-7: write note / graph save / README / commit**

Findings should explicitly cover the tool schema format (JSON Schema vs TypeBox) — refer to `packages/ai/src/utils/typebox-helpers.ts` if relevant.

```bash
git commit -m "study(stop-03): system prompt + tools + history → LLM 요청 조립"
```

---

### Task 4: Stop 4 — LLM Call

**Goal:** Understand provider selection, message transformation, and request construction inside `packages/ai`. Leverage Copilot upgrade work from May 8.

**Question:** Given a `Model` object, how does Pi pick the right provider stream function, and how does the user-facing `Message[]` become the provider's wire format (e.g., Anthropic Messages, OpenAI Completions)?

**Files:**
- `packages/ai/src/api-registry.ts`
- `packages/ai/src/providers/anthropic.ts` OR `packages/ai/src/providers/openai-completions.ts` (pick the API family that matches the active Copilot model — the Copilot upgrade routes Claude models to anthropic-messages, GPT to openai-completions)
- `packages/ai/src/providers/transform-messages.ts`

**Files created:**
- `docs/study/phase-b-flow/stop-04-llm-call.md`
- `docs/study/experiments/task-04/captured-request.json` (the wire-format request body)

**Acceptance Criteria:**
- [ ] Note traces: `Model.api` → `apiProviderRegistry` → provider `stream` function (cite the registry pattern)
- [ ] Note explains transformation: what changes between `Message[]` and provider wire format (e.g., role merging, image encoding, tool_result handling)
- [ ] Experiment captures one wire-format request body sent to the LLM
- [ ] README updated

**Verify:** `jq '.model' docs/study/experiments/task-04/captured-request.json` returns a non-null model id

**Steps:**

- [ ] **Step 1: Graph exploration**

```bash
/graphify explain "registerApiProvider"
/graphify path "Model" "stream"
```

- [ ] **Step 2: Read api-registry.ts and one provider**

Pick the provider matching the active Copilot model (likely `anthropic.ts` for Claude). Read its `stream` function end-to-end. Cross-reference `transform-messages.ts`.

- [ ] **Step 3: Experiment — capture wire request**

Use a `fetch` interceptor or inject `console.error(JSON.stringify(params, null, 2))` right before the SDK call. Trigger one Copilot conversation. Save stdout/stderr.

```bash
node ... 2> docs/study/experiments/task-04/captured-request.json
```

(May need to extract the JSON object from surrounding logs.)

- [ ] **Step 4-7: write note / graph save / README / commit**

```bash
git commit -m "study(stop-04): provider 선택 + 메시지 변환 + LLM 호출"
```

---

### Task 5: Stop 5 — Streaming

**Goal:** Understand SSE parsing, the `AssistantMessageEvent` type hierarchy, and how stream events propagate from the provider all the way to the UI.

**Question:** From the moment the LLM provider returns its first chunk, what events are emitted, in what order, and how does the UI render them incrementally?

**Files:**
- `packages/ai/src/utils/event-stream.ts`
- The provider's SSE parsing logic (e.g., `anthropic-sse-parsing` test file points to it)
- The TUI rendering loop that consumes events

**Files created:**
- `docs/study/phase-b-flow/stop-05-streaming.md`
- `docs/study/experiments/task-05/event-trace.txt` (chronological dump of one turn's events)

**Acceptance Criteria:**
- [ ] Note enumerates all `AssistantMessageEvent` discriminator types (e.g., `text-delta`, `tool-call-delta`, `done`, `error`)
- [ ] Note explains where backpressure or buffering happens (if anywhere)
- [ ] Experiment captures the full event sequence for one short response
- [ ] README updated

**Verify:** `wc -l docs/study/experiments/task-05/event-trace.txt` >= 5

**Steps:**

- [ ] **Step 1: Graph exploration**

```bash
/graphify query "event stream AssistantMessageEvent SSE delta"
```

- [ ] **Step 2: Read event-stream.ts and provider stream parsing**

Identify all event types in the discriminated union. Map each to where it's produced.

- [ ] **Step 3: Experiment — log every event**

In the consumer (the UI layer that does `for await (const event of stream)`), log each event type. Run a short query.

```bash
... 2> docs/study/experiments/task-05/event-trace.txt
```

- [ ] **Step 4-7: write note / graph save / README / commit**

```bash
git commit -m "study(stop-05): SSE → AssistantMessageEvent → UI 스트리밍"
```

---

### Task 6: Stop 6 — Tool Execution + Safety

**Goal:** Understand how tool calls are dispatched, how their results are routed back to the LLM, and what safety mechanisms (permission prompts, sandboxing) are in place.

**Question:** When the LLM emits a tool call, what code executes it, how is the result formatted as a `toolResult` message, and where does the safety / permission gate live?

**Files:**
- The tool dispatcher in `packages/coding-agent/src/`
- The tool implementations directory (likely `packages/coding-agent/src/tools/` — find via graphify)
- Any sandbox / permission file

**Files created:**
- `docs/study/phase-b-flow/stop-06-tool-execution.md`
- `docs/study/experiments/task-06/tool-call-trace.json`

**Acceptance Criteria:**
- [ ] Note lists the tool catalog (top-level tool names) with one-line descriptions
- [ ] Note explains the safety / permission model — what triggers a user prompt
- [ ] Experiment shows a tool call request, the dispatched function, and the resulting tool_result message
- [ ] README updated

**Verify:** `grep -c '^- ' docs/study/phase-b-flow/stop-06-tool-execution.md` >= 5 (at least 5 tools listed)

**Steps:**

- [ ] **Step 1: Graph exploration**

```bash
/graphify query "tool execution dispatch toolResult permission"
```

- [ ] **Step 2: Read the dispatcher + 1-2 representative tools**

Pick a "safe" tool (e.g., `read_file`) and a "dangerous" tool (e.g., `bash` or `write_file`). Compare their permission handling.

- [ ] **Step 3: Experiment — trace one tool call end-to-end**

Inject log lines at: (a) tool call received from LLM, (b) before permission check, (c) after permission grant, (d) tool result formatted. Run a query that triggers one tool call. Save trace to `docs/study/experiments/task-06/tool-call-trace.json`.

- [ ] **Step 4-7: write note / graph save / README / commit**

In Findings, draw the safety model as a decision tree (which tools auto-allow, which require user approval, which are blocked).

```bash
git commit -m "study(stop-06): 도구 실행 디스패치 + 권한 모델"
```

---

### Task 7: Stop 7 — Multi-turn Exit

**Goal:** Understand the loop's termination conditions and how control returns to the user input prompt.

**Question:** When does the agent stop calling the LLM and return control to the user? What `stop_reason` values exist, and how does each affect post-loop UX?

**Files:**
- The agent loop (Stop 2 file)
- `packages/ai/src/types.ts` — find the `StopReason` union
- The post-loop handler that re-prompts the user

**Files created:**
- `docs/study/phase-b-flow/stop-07-multiturn-exit.md`
- `docs/study/experiments/task-07/stop-reason-matrix.md` (table mapping each stop_reason to observed UX)

**Acceptance Criteria:**
- [ ] Note enumerates all `StopReason` union members from `types.ts`
- [ ] Note describes UX for each: stop / max_tokens / tool_use / refusal / etc.
- [ ] Experiment triggers at least 3 different stop_reasons and captures the UX
- [ ] README updated

**Verify:** Note includes a markdown table with at least 4 rows mapping stop_reason → UX

**Steps:**

- [ ] **Step 1-2: Read `packages/ai/src/types.ts` `StopReason` and the post-loop handler**

```bash
grep -n "StopReason" packages/ai/src/types.ts
```

- [ ] **Step 3: Experiment — trigger different stop reasons**

Try 3 prompts:
1. Short Q (expect `stop`)
2. Q that needs tool calls (expect `tool_use`)
3. Q with `maxTokens: 50` (expect `max_tokens` or `length`)

Observe each. Capture in `docs/study/experiments/task-07/stop-reason-matrix.md`.

- [ ] **Step 4-7: write note / graph save / README / commit**

```bash
git commit -m "study(stop-07): 멀티턴 종료 조건 + stop_reason"
```

---

### Task 8: Phase B Synthesis — Full Flow Diagram

**Goal:** Draw the complete end-to-end sequence diagram from CLI input to user-visible output, integrating all 7 Stops into one picture.

**Question:** What does the entire system look like when zoomed out — can I draw the whole flow on one page from memory?

**Files created:**
- `docs/study/phase-b-flow/full-flow-diagram.mmd` (mermaid sequence diagram)
- `docs/study/phase-b-flow/full-flow-diagram.md` (a 1-page narrative with the diagram embedded)

**Acceptance Criteria:**
- [ ] Mermaid sequenceDiagram has at least 5 participants (User, TUI, AgentLoop, ContextBuilder, AIProvider, ToolDispatcher)
- [ ] Diagram covers: input → context build → LLM call → stream → tool call → tool result → second LLM call → final output
- [ ] Narrative document references each Stop note (1-7) by file path
- [ ] README marks Task 8 done

**Verify:** `mmdc -i docs/study/phase-b-flow/full-flow-diagram.mmd -o /tmp/test.svg` succeeds (if mmdc installed) OR mermaid syntax validates online

**Steps:**

- [ ] **Step 1: Re-read all 7 Stop notes**

This is a *synthesis* step — no new code reading. Identify cross-Stop relationships (e.g., what Stop 2's loop hands to Stop 3's context builder).

- [ ] **Step 2: Draft the diagram in mermaid**

Write to `docs/study/phase-b-flow/full-flow-diagram.mmd`. Use `sequenceDiagram` syntax. Include both the happy path (1 turn, no tool) and the tool path (2+ turns).

- [ ] **Step 3: Write the 1-page narrative**

`docs/study/phase-b-flow/full-flow-diagram.md` — embed the mermaid block, then below it write 5-10 paragraphs walking through the diagram, citing each Stop note.

- [ ] **Step 4: Self-review against Stop notes**

Are there any cross-Stop facts that contradict each other? If so, fix them now (in the offending Stop note + this synthesis).

- [ ] **Step 5: Update README, commit**

```bash
git add docs/study/phase-b-flow/
git commit -m "study(phase-b-synthesis): 종단 데이터 플로우 다이어그램"
```

---

### Task 9: Phase A — `packages/ai` extras

**Goal:** Cover the `packages/ai` areas that Phase B did not visit: `transform-messages.ts` patterns beyond Copilot, `oauth/*` for non-Copilot providers, and the model registry generation.

**Question:** What does the `ai` package do *besides* the Copilot path I already know — and what reusable patterns does it expose for fork-time additions (new provider, new auth method, new model)?

**Files:**
- `packages/ai/src/providers/transform-messages.ts` (entirety)
- `packages/ai/src/utils/oauth/anthropic.ts`, `openai-codex.ts`, `pkce.ts`, `types.ts`, `index.ts`
- `packages/ai/src/models.ts` and `packages/ai/scripts/generate-models.ts`
- `packages/ai/src/api-registry.ts` (re-read with fresh eyes)

**Files created:**
- `docs/study/phase-a-layers/package-ai-extras.md`
- `docs/study/experiments/task-09/add-fake-provider.diff` (a thrown-away patch that adds a fake provider, just to feel the registry surface)

**Acceptance Criteria:**
- [ ] Note describes the `OAuthProviderInterface` contract (`login`, `refreshToken`, `getApiKey`, `modifyModels`)
- [ ] Note answers: how does `transform-messages` decide what conversion to apply (e.g., image downgrade, tool_id normalization)
- [ ] Note answers: how is `models.generated.ts` produced — what's the source of truth
- [ ] Experiment patch shows what minimal surface a new provider must implement
- [ ] README updated

**Verify:** `git diff main -- docs/study/phase-a-layers/package-ai-extras.md` shows the file added

**Steps:**

- [ ] **Step 1-2: Graph + read**

```bash
/graphify query "OAuthProviderInterface registerApiProvider models.generated"
```

Read all listed files in order: types → patterns → registry → generation script.

- [ ] **Step 3: Experiment — add a fake provider**

Add a tiny "echo" provider that returns hardcoded text without calling any real LLM. Wire it into `register-builtins.ts`. Make sure `getModel("echo", "test")` returns a Model object. Save the diff, then revert.

```bash
git diff > docs/study/experiments/task-09/add-fake-provider.diff
git checkout -- packages/ai/
```

- [ ] **Step 4-7: write note / graph save / README / commit**

```bash
git commit -m "study(phase-a-ai-extras): transform/oauth/registry 확장 표면"
```

---

### Task 10: Phase A — `packages/agent`

**Goal:** Read the entire `packages/agent` package end-to-end (it's the smallest — likely <2000 LOC). This is the abstraction that `packages/coding-agent` builds on.

**Question:** What does the *base* agent abstraction provide, and what does each specialization (coding-agent and any other downstream consumers) add on top?

**Files:**
- All `.ts` files in `packages/agent/src/` (read entire directory)
- `packages/agent/package.json` (note exports)

**Files created:**
- `docs/study/phase-a-layers/package-agent.md`

**Acceptance Criteria:**
- [ ] Note lists every public export of `packages/agent` with one-line description
- [ ] Note describes the abstract interface vs the concrete extension points
- [ ] Note answers: could I use `packages/agent` directly to build a NON-coding agent (e.g., a research agent)?
- [ ] README updated

**Verify:** Note includes a list of exports with at least 5 entries

**Steps:**

- [ ] **Step 1: List exports**

```bash
cat packages/agent/package.json | jq .exports
ls packages/agent/src/
```

- [ ] **Step 2: Read each source file**

In order, smallest to largest. For each, summarize in one sentence what role it plays.

- [ ] **Step 3: Trace one cross-package call**

Find one call from `packages/coding-agent` into `packages/agent`. Use `/graphify path "coding-agent" "agent"`.

- [ ] **Step 4-7: write note / graph save / README / commit**

```bash
git commit -m "study(phase-a-agent): base agent 추상화 surface"
```

---

### Task 11: Phase A — `packages/coding-agent`

**Goal:** Deep dive into the largest package (~426 files): tool catalog, slash commands, session persistence, prompt structure.

**Question:** What architectural decisions does `coding-agent` make on top of `packages/agent`, and which of those decisions would a fork most likely need to change for personal taste?

**Files:**
- `packages/coding-agent/src/tools/` (every tool file — there will be ~10-30)
- `packages/coding-agent/src/commands/` or wherever slash commands live (find via graphify)
- `packages/coding-agent/src/prompts/` or system prompt source
- The session / state persistence file

**Files created:**
- `docs/study/phase-a-layers/package-coding-agent.md`
- `docs/study/experiments/task-11/tool-catalog.md` (a generated-by-hand table of all tools)

**Acceptance Criteria:**
- [ ] Tool catalog table has all built-in tools with: name, file, purpose, danger level, MCP-equivalent (if any)
- [ ] Note describes the slash-command architecture
- [ ] Note describes session persistence: what is saved, where, when
- [ ] Note has a section "What I would change in a fork" with at least 3 candidate changes
- [ ] README updated

**Verify:** `grep -c '^|' docs/study/experiments/task-11/tool-catalog.md` >= 8 (at least 5 rows + header + separator)

**Steps:**

- [ ] **Step 1: Inventory tools**

```bash
ls packages/coding-agent/src/tools/
/graphify query "tool catalog dispatcher"
```

- [ ] **Step 2: Read each tool file (skim allowed for similar tools)**

Build the catalog table as you go.

- [ ] **Step 3: Read slash command + session files**

- [ ] **Step 4-7: write note / graph save / README / commit**

In the "What I would change in a fork" section, draft 3-5 specific candidates (e.g., "merge `read_file` and `read_many_files` into one tool with array param", "add native Confluence search tool", "split system prompt into role/skills/policies"). These are seed ideas for Phase C.

```bash
git commit -m "study(phase-a-coding-agent): 도구 카탈로그 + 슬래시 커맨드 + 세션"
```

---

### Task 12: Phase A — `packages/tui` and `packages/web-ui`

**Goal:** Compare the two UI layers. Understand which one would be the primary target if forking for a personal harness.

**Question:** How do TUI and web-ui differ in architecture, and which one is more amenable to deep customization for personal taste?

**Files:**
- `packages/tui/src/` (entirety — likely ink-style React)
- `packages/web-ui/src/` (sample — pick the entry + 2 representative components)

**Files created:**
- `docs/study/phase-a-layers/package-tui-and-web-ui.md`

**Acceptance Criteria:**
- [ ] Note compares: rendering library, state management, event sources, build tooling
- [ ] Note answers: which UI receives the AssistantMessageEvent stream and how
- [ ] Note has a section "Recommended fork target" with explicit reasoning
- [ ] README updated

**Verify:** Note has a comparison table with at least 4 rows (rendering / state / events / build)

**Steps:**

- [ ] **Step 1-2: Read TUI entry + 1 component, then web-ui entry + 1 component**

- [ ] **Step 3: Compare**

Build the comparison table in the note.

- [ ] **Step 4-7: write note / graph save / README / commit**

```bash
git commit -m "study(phase-a-ui): TUI vs web-ui 비교"
```

---

### Task 13: Phase A Synthesis — Hand-drawn Dependency Graph

**Goal:** Without looking at the graphify output, draw your own mermaid graph of the package and key-module dependencies. Then compare to graphify and identify gaps in your mental model.

**Question:** Where does my mental model of the dependency graph differ from reality?

**Files created:**
- `docs/study/phase-a-layers/dependency-graph.mmd` (hand-drawn, FROM MEMORY first)
- `docs/study/phase-a-layers/dependency-graph.md` (narrative + diff against graphify)

**Acceptance Criteria:**
- [ ] Hand-drawn graph has at least 8 nodes (5 packages + 3+ shared modules)
- [ ] Diff document lists at least 2 things you got wrong or missed when comparing to graphify
- [ ] README updated, marking Phase A complete

**Verify:** `wc -l docs/study/phase-a-layers/dependency-graph.mmd` >= 10

**Steps:**

- [ ] **Step 1: Draw FROM MEMORY**

Don't open graphify. Just from notes 9-12, draw what you think the graph looks like. mermaid `graph TD`.

- [ ] **Step 2: Compare to graphify**

```bash
$(cat graphify-out/.graphify_python) -c "
import json
data = json.loads(open('graphify-out/graph.json').read())
print('top god nodes:', [n['label'] for n in data['nodes'][:10]])
"
```

Or just open `graphify-out/graph.html` and inspect the package boundaries.

- [ ] **Step 3: Write diff narrative**

Sections: "What I drew", "What graphify shows", "Where I was wrong", "Why I was wrong" (the last one is the most valuable — it identifies gaps in your understanding).

- [ ] **Step 4: Update README — mark Phase A complete**

- [ ] **Step 5: Commit**

```bash
git commit -m "study(phase-a-synthesis): 의존도 그래프 + 멘탈 모델 갭 분석"
```

---

### Task 14: Phase C — Tool Design Comparison

**Goal:** Compare Pi's tool catalog and design conventions to Claude Code (built-in tools + skills) and opencode. Identify what design choices Pi made that you would keep, change, or reverse.

**Question:** Across Pi, Claude Code, and opencode, what are the recurring tool-design decisions, and where does Pi's choice match my intuition vs not?

**Files:**
- `docs/study/experiments/task-11/tool-catalog.md` (your Pi catalog from Task 11)
- Claude Code's tool list (from session memory or `claude --help`)
- opencode tools (from `../opencode/packages/opencode/src/tools/` if accessible)

**Files created:**
- `docs/study/phase-c-concepts/tool-design.md`

**Acceptance Criteria:**
- [ ] Note has a 3-column table: Pi tool / Claude Code equivalent / opencode equivalent
- [ ] Note has a section "Design axes" listing decisions like: granularity (one big tool vs many small), parameter style, error reporting, cancellation
- [ ] Note has a "My preference" section where you commit to a position on each axis
- [ ] README updated

**Verify:** Comparison table has at least 8 rows

**Steps:**

- [ ] **Step 1: Build the comparison table**

Pull your Pi catalog. Manually map to Claude Code (`Bash`, `Read`, `Edit`, `Write`, `Glob`, `Grep`, `WebFetch`, `WebSearch`, etc.). Then to opencode (browse `../opencode/packages/opencode/src/tools/`).

- [ ] **Step 2: Identify design axes**

Granularity, parameters, side-effect tracking, cancellation, output format, etc. Each axis is a column in a smaller table.

- [ ] **Step 3: Pick your preferred position on each axis**

This is the start of the fork-decisions document.

- [ ] **Step 4-5: graph save, README, commit**

```bash
git commit -m "study(phase-c-tool-design): Pi vs Claude Code vs opencode 도구 비교"
```

---

### Task 15: Phase C — Skill / Subagent System Comparison

**Goal:** Pi does not have a Skill / Subagent system; Claude Code does. Decide whether your fork should adopt one and, if so, what shape.

**Question:** What problem does Claude Code's Skill system solve, does Pi suffer from that problem, and what would the minimal Pi-fitting design look like?

**Files:**
- (No Pi files — this is research)
- Claude Code Skill docs (this session's `.claude/skills/` for examples)
- Claude Code Subagent / Agent definitions

**Files created:**
- `docs/study/phase-c-concepts/skill-system.md`

**Acceptance Criteria:**
- [ ] Note explains the Skill system in 2 paragraphs (what it is, what problem)
- [ ] Note explains the Subagent system in 2 paragraphs
- [ ] Note has 4 design options for Pi: A) skip both, B) Skills only, C) Subagents only, D) both
- [ ] Note picks one option with explicit reasoning
- [ ] README updated

**Verify:** Note has section headers: `## Claude Code Skill`, `## Claude Code Subagent`, `## Design options for Pi`, `## My choice`

**Steps:**

- [ ] **Step 1: Study Claude Code skill examples**

```bash
ls ~/.claude/skills/
ls ~/.claude/agents/    # in this repo's .claude/agents/ if available
```

Read 2-3 representative skill SKILL.md files. Read 2-3 agent definitions.

- [ ] **Step 2: Identify the problem they solve**

What was the engineer's pain that motivated Skills? (Hint: progressive disclosure, context budget, expert routing.)

- [ ] **Step 3: Decide if Pi has that pain**

Be honest — for a personal harness, do YOU need this? Skills make most sense at organizational scale; Subagents make sense for context isolation.

- [ ] **Step 4: Write the note with the 4-option matrix and your pick**

- [ ] **Step 5-6: graph save, README, commit**

```bash
git commit -m "study(phase-c-skills): Skill/Subagent 도입 의사결정"
```

---

### Task 16: Phase C — Context / Memory Comparison

**Goal:** Compare how Pi, Claude Code, and opencode handle long-running context: project memory, session continuation, auto-compaction, knowledge graphs.

**Question:** What's the gap between Pi's current context handling and what I'd want for a "remembers what I worked on yesterday" personal harness?

**Files:**
- Pi's session persistence (Task 11 finding)
- Pi's project doc handling (`docs/study/` itself, `.moai/project/` if used)
- Claude Code's CLAUDE.md / auto-memory (`~/.claude/projects/<hash>/memory/`)
- The graphify graph (this session's output)

**Files created:**
- `docs/study/phase-c-concepts/context-memory.md`

**Acceptance Criteria:**
- [ ] Note has comparison table: Pi / Claude Code / opencode for: project memory, session continuation, compaction strategy, structured knowledge
- [ ] Note enumerates 3-5 desired behaviors for a personal harness
- [ ] Note maps each desired behavior to: implement in fork / use existing tool (graphify, MoAI auto-memory) / skip
- [ ] README updated

**Verify:** Note has a comparison table with at least 4 rows and 3 columns

**Steps:**

- [ ] **Step 1: Inventory current state**

For Pi, Claude Code, and opencode, write down what each does for: memory, continuation, compaction, structured knowledge.

- [ ] **Step 2: List desired behaviors**

E.g., "remember which files I last touched in each project", "auto-summarize multi-day work into a journal", "graphify-style auto-graph after each session".

- [ ] **Step 3: Decide implementation source for each**

Some via fork, some via existing tools (graphify update on commit, MoAI auto-memory).

- [ ] **Step 4-5: graph save, README, commit**

```bash
git commit -m "study(phase-c-context): 컨텍스트/메모리 전략 비교"
```

---

### Task 17: Phase C — Fork Decisions Synthesis

**Goal:** Distill all 16 prior tasks into a single "Fork Decisions" document that lists 4-5 specific architectural changes you will make in the fork, with reasoning.

**Question:** What are the concrete fork commitments, and what is the order to implement them?

**Files created:**
- `docs/study/phase-c-concepts/fork-decisions.md` (the headline output of the entire roadmap)
- `docs/study/README.md` (final update — mark all tasks complete + write retrospective)

**Acceptance Criteria:**
- [ ] Document has 4-5 named decisions, each with: title, motivation (citing prior notes), proposed shape, estimated effort (S/M/L), risks
- [ ] Document has an ordering rationale (why decision X before Y)
- [ ] Document has a "out of scope for now" section (what tempting changes you'll resist)
- [ ] README has a retrospective section at the bottom: what worked, what didn't, what I'd do differently

**Verify:** `grep -c '^### Decision' docs/study/phase-c-concepts/fork-decisions.md` >= 4

**Steps:**

- [ ] **Step 1: Re-read your own notes 1-16**

This is the most important reading session of the roadmap — your own work over 11 weeks.

- [ ] **Step 2: List all the "what I would change" candidates**

From every Phase A note's seed ideas plus every Phase C "my preference" section. There may be 10-20 candidates.

- [ ] **Step 3: Cluster and prioritize**

Group similar candidates. Pick 4-5 that:
- Have high personal-taste payoff
- Are independently shippable (one decision = one PR series)
- Together form a coherent "first version" of your fork

- [ ] **Step 4: Write the document**

For each decision, write:
```markdown
### Decision N: [Name]

**Motivation:** [cite specific notes — e.g., "stop-06 showed that the bash tool's permission model conflicts with my preference for ..."]

**Proposed shape:** [2-3 paragraphs of design]

**Effort:** S | M | L

**Risks:** [what could go wrong]

**Validation plan:** [how I'll know it works]
```

- [ ] **Step 5: Order the decisions**

Add an ordering rationale section. Typically: easiest-first to build momentum, foundational changes before dependent ones.

- [ ] **Step 6: Write README retrospective**

In `docs/study/README.md`, add a `## Retrospective (Week 12)` section with:
- What worked (which tasks taught me the most)
- What didn't (where I got stuck or wasted time)
- What I'd change (process improvements for the actual fork phase)

- [ ] **Step 7: Mark everything complete and commit**

```bash
git add docs/study/
git commit -m "study(phase-c-synthesis): 포크 의사결정서 + 학습 회고"
```

This commit closes the study phase. The next phase is the actual fork work, planned via separate SPECs (one per decision).

---

## Self-Review

**1. Spec coverage:**
- "Three-phase blended (B → A → C)" → Tasks 1-7 (B), 9-12 (A), 14-16 (C). ✓
- "Synthesis at end of each phase" → Tasks 8 (B synth), 13 (A synth), 17 (C synth). ✓
- "Per-topic cycle (Question → Graph → Read → Experiment → Note → Save)" → encoded in every task's Steps. ✓
- "Final fork-decisions document" → Task 17. ✓
- "Hand-drawn dependency graph" → Task 13. ✓
- "Full flow diagram" → Task 8. ✓
- "graphify as companion" → cited in every task. ✓
- "Success criteria: 14-21 notes + 1 flow diagram + 1 dep graph + 1 fork-decisions" → matches deliverables. ✓

**2. Placeholder scan:** No "TBD", "fill in later", or vague "appropriate handling". File paths use `(find via graphify)` only when honestly the path is unknown — and graphify is a concrete tool, not a placeholder.

**3. Type consistency:** `AssistantMessageEvent`, `Message`, `Context`, `Tool`, `Model`, `OAuthProviderInterface`, `StopReason` — used consistently across Tasks 3, 4, 5, 7, 9 with the same names.

**4. Task ordering:** Task 8 depends on Tasks 1-7. Task 13 depends on Tasks 9-12. Task 14-16 can run in parallel after Phase A. Task 17 depends on all of 14-16. Encoded in `.tasks.json` `blockedBy`.

---

## Notes for the Implementer (the learner)

- **Pace:** Aim for 1 task per 3-5 days during Phase B (faster ramp), 1 task per ~1 week during Phase A (deeper reading), 1 task per ~1 week during Phase C (more reflection).
- **Don't skip the experiments.** A read-only study at this depth will not get you to fork-ready. The experiments are where intuition forms.
- **Update graphify weekly.** Run `/graphify --update .` once a week so your graph absorbs new files (your study notes also become nodes that link to the code they describe).
- **It's OK to revise earlier notes.** When Task 14 reveals you misunderstood something in Task 6, go back and add a "Revised in Task 14" section to Task 6's note.
