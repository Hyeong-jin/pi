# Stop 2a — Agent Loop Skeleton

> 학습 원칙: 모든 진술은 코드 직접 검증. `path:line` 인용 필수.

## Question

`session.prompt(text)` 호출 후 Pi의 agent 루프는 어떻게 작동하는가?
- `agentLoop()` / `runLoop()` 의 정확한 while/recursion 구조는?
- "한 turn"의 시작과 끝은 코드상 어디에서 정의되나?
- 종료 조건은 무엇이며, 누가 그 신호를 보내나?
- turn 사이에 누적되는 데이터 vs turn별 휘발 데이터의 경계는?

## Files Read

- `packages/agent/src/agent-loop.ts` — `agentLoop`(31), `agentLoopContinue`(64), `runAgentLoop`(95), `runAgentLoopContinue`(120), `runLoop`(155-246), `streamAssistantResponse`(252-345)
- `packages/agent/src/types.ts` — `AgentContext`(358-365), `AgentEvent`(374-389), `AgentLoopConfig`(115)

## Findings — 1. Mechanism

### 진입점 4개 (검증)

| 함수 | 위치 | 역할 |
|---|---|---|
| `agentLoop(prompts, ...)` | `:31` | 신규 prompt로 시작, EventStream 반환 (UI 친화적) |
| `agentLoopContinue(context, ...)` | `:64` | 기존 context 이어서, 새 메시지 추가 안 함 (retry용) |
| `runAgentLoop(prompts, ..., emit)` | `:95` | callback 기반 (내부 호출용) |
| `runAgentLoopContinue(context, ..., emit)` | `:120` | continue + callback (내부 호출용) |

핵심 제약 (`:74-76`, `:131-133`):
```ts
if (context.messages[length-1].role === "assistant") {
  throw new Error("Cannot continue from message role: assistant");
}
```
→ continue는 마지막이 user/toolResult여야만 가능. assistant로 끝나면 LLM 호출할 게 없음.

### 핵심 — `runLoop()` 이중 while (`:155-246`)

```
바깥쪽 while (true):                          ← follow-up 메시지 도착 시 재시작
  안쪽 while (hasMoreToolCalls || pending):  ← tool call 또 있거나 pending 있으면 계속
    [pending 메시지 주입]
    streamAssistantResponse → assistant message
    if stopReason === "error" || "aborted" → 즉시 종료
    if tool calls 있음 → executeToolCalls → tool results push
    turn_end emit
    if shouldStopAfterTurn → 종료
    pending 메시지 폴링 (다음 iteration용)
  안쪽 종료
  follow-up 폴링
  있으면 pendingMessages = followUp; continue
  없으면 break
agent_end emit
```

### "한 turn"의 정의 (검증)

`types.ts:378-380` 주석 직접 인용:
> "Turn lifecycle - **a turn is one assistant response + any tool calls/results**"

이벤트 시퀀스:
```
turn_start
  → message_start (assistant)
  → message_update * N (스트리밍 토큰)
  → message_end (assistant)
  → tool_execution_start/update/end * N
  → message_start/end * N (toolResult 메시지)
turn_end
```

### 종료 조건 4가지 (검증)

| # | 조건 | 코드 위치 |
|---|---|---|
| 1 | `message.stopReason === "error"` | `:194` |
| 2 | `message.stopReason === "aborted"` | `:194` |
| 3 | `config.shouldStopAfterTurn(...)` 가 true 반환 | `:218-228` |
| 4 | 안쪽 while 자연 종료 + follow-up 없음 | `:233-243` |

`executeToolCalls`가 `{terminate: true}` 반환 시 `hasMoreToolCalls = false` (`:208`) → tool 결과 받고도 자연 종료 유도. (`structured-output.ts` 확장 예제 패턴)

### Steering vs Follow-up (검증)

| 큐 | 폴링 시점 | 의미 |
|---|---|---|
| `getSteeringMessages` | 안쪽 while iteration 시작 직전 (`:165, 230`) | "지금 즉시 끼어들기" |
| `getFollowUpMessages` | 안쪽 종료 후 바깥 while에서 (`:234`) | "에이전트 멈출 뻔한 곳에서 새 질문" |

→ Stop 1의 `interactive-mode.ts:2599` `streamingBehavior:"steer"` 와 `:3350` `"followUp"` 이 정확히 이 두 큐에 1:1 매핑.

### Scope별 변수 — 누적 vs 휘발 (검증)

| Scope | 수명 |
|---|---|
| Process | Pi 프로세스 시작~종료 |
| `session.prompt() = runLoop 1회` | 한 입력 → 최종 응답까지 |
| Turn (안쪽 while iteration 1회) | 한 assistant 응답 + tool 결과 |
| Tool execution / streaming chunk | 도구 1회 / 토큰 1개 |

| 변수 | Scope | 코드 위치 | 역할 |
|---|---|---|---|
| `currentContext.messages` | runLoop 1회 + 호출자가 다음 호출에 재사용 | `:104-107, 184, 211, 294, 310, 323` | LLM 컨텍스트 본체. 세션 이력 누적지점 |
| `newMessages` | runLoop 1회 | `:103, 185, 192, 212, 117 return` | 호출자에게 반환 |
| `firstTurn` | runLoop 1회 | `:163, 173-176` | 첫 turn 이벤트 중복 회피 |
| `pendingMessages` | turn 1회 | `:165, 187, 230` | iteration마다 폴링 |
| `hasMoreToolCalls` | turn 1회 | `:169, 204, 208` | 다음 iteration 진입 신호 |
| `toolResults` | turn 1회 | `:203, 207, 211, 216` | iteration마다 새 배열 |
| `message` | turn 1회 | `:191` | 결과는 누적, 변수는 휘발 |
| `partialMessage` | streamAssistantResponse 1회 | `:287, 293, 309, 322` | 스트리밍 중에만 |
| `response` 스트림 | streamAssistantResponse 1회 | `:281` | 한 LLM 호출 |

`currentContext.messages` 와 `newMessages` 동시 push 이유 (`:184-185, 192, 211-212`):
- `currentContext.messages`는 LLM 컨텍스트로 이번/다음 turn에 사용
- `newMessages`는 `:117 return newMessages;` 호출자 반환값
- 호출자가 "이번 호출 결과만" 알기 위함

### LLM 호출 경계 (`streamAssistantResponse`, `:252-345`)

```
:260-263  context.messages → (선택) transformContext 적용
:266      AgentMessage[] → Message[] 변환 (config.convertToLlm)
:269-273  Context 빌드 { systemPrompt, messages, tools }
:281      streamFunction(model, llmContext, opts) 호출 → response 스트림
:290-334  for await 스트림 이벤트 처리
            - start: partialMessage 시드 + push
            - text/thinking/toolcall delta: partialMessage 갱신 + 같은 슬롯 in-place
            - done/error: 최종 메시지로 교체
:331/343  message_end emit + return finalMessage
```

→ Pi → LLM 데이터 흐름의 **단일 경계**. AgentMessage[]가 LLM-호환 Message[]로 변환되는 유일한 지점.

### LLM의 도구 결정 (검증)

`:201`:
```ts
const toolCalls = message.content.filter((c) => c.type === "toolCall");
```
→ Pi는 결정에 개입 안 함. **LLM 응답에 toolCall이 있으면 실행, 없으면 답으로 끝**.

`:269-273` Pi가 LLM에게 주는 정보:
```ts
const llmContext: Context = {
  systemPrompt: context.systemPrompt,
  messages: llmMessages,
  tools: context.tools,        // 도구 카탈로그를 그대로 LLM에 전달
};
```
→ Pi는 도구 메뉴 + 시스템 프롬프트 + 대화 이력을 LLM에 건넴. **선택은 전적으로 LLM**.

→ 모델 선택의 중요성 → `phase-c-concepts/model-selection-matrix.md`

## Findings — 2. Why this design

- **이중 while로 두 종류 큐(steer/followUp)를 깨끗히 분리**:
  - Steer = "지금 끼어들기" → 안쪽 루프에서 매 iteration 폴링 → assistant 응답 직전 주입
  - Follow-up = "멈출 뻔한 시점에 다시 시작" → 바깥 while에서만 폴링
- **단일 `runLoop` 함수로 두 진입점(loop / continue)이 같은 코드 공유**: `agentLoop`은 새 prompt 추가 후 `runLoop`, `agentLoopContinue`는 추가 없이 바로 `runLoop` (`:116, 141`)
- **종료 조건이 4개로 분리**: error/abort (즉시), shouldStopAfterTurn (사용자 정의), 자연 종료 (조건 만족), executeToolCalls.terminate (확장에서 강제). 각각 책임 분명.
- **`currentContext.messages` 와 `newMessages` 분리**: LLM 컨텍스트 운용과 호출자 반환을 분리해 호출자가 "이번 호출에서 발생한 것"만 깔끔히 받음.
- **`streamAssistantResponse`만 LLM 호환 변환**: 다른 코드는 모두 `AgentMessage[]` 사용. 변환 책임 한 곳에 집중.

## Findings — 3. Surprising

- **두 큐(steer/followUp)의 폴링 시점이 다른 것이 의도**: 단순한 단일 큐 디자인을 피한 이유 — Stop 1의 InteractiveMode가 사용자 입력 종류에 따라 다르게 보내야 함을 코드가 직접 받음
- **`partialMessage` in-place 갱신**: 스트리밍 중 `currentContext.messages` 마지막 슬롯을 매 토큰마다 덮어씀 (`:310, 323`). 추가 push 안 함. 메모리 절약 + 마지막에 final 한 번에 교체.
- **`firstTurn` 플래그가 1회만 false 됨**: 단순한 boolean이지만 `runAgentLoop`이 `:110`에서 이미 `turn_start` emit 한 것과 중복 회피용 — 작은 디테일이지만 이벤트 일관성 보장
- **continue 진입점의 강한 invariant**: 마지막 메시지가 assistant면 throw (`:74-76, 131-133`). LLM 호출 의미를 코드 레벨에서 보장.

## Open Questions

Stop 2b로 미룸:
- [ ] `streamAssistantResponse` 스트림 이벤트 모든 종류와 partial 갱신 패턴
- [ ] `executeToolCalls` sequential vs parallel 분기 (`:372 executeToolCallsSequential`, `:424 executeToolCallsParallel`)
- [ ] `executeToolCalls.terminate` 가 true 되는 정확한 조건 (`structured-output.ts` 패턴 분석)
- [ ] `prepareToolCallArguments`/`prepareToolCall` (`:515, 529`) — 인자 전처리

Stop 2c로 미룸:
- [ ] `getSteeringMessages`/`getFollowUpMessages` 콜백을 누가 등록하나? `interactive-mode.ts`가? 어떤 코드?
- [ ] `currentContext.messages` 가 다음 `session.prompt()` 호출에 어떻게 전달되나? AgentSession 안 어디?
- [ ] 컴팩션이 `currentContext.messages` 를 어떻게 잘라내나? (#4313 화면 vs LLM 영역)
- [ ] `transformContext` 콜백 누가 등록? Hook 메커니즘?
- [ ] `convertToLlm` 변환 정확한 매핑

검증 안 한 인접 영역:
- [ ] `packages/agent/src/agent.ts` (`Agent` 클래스, 543 LOC) — `runLoop`보다 상위 추상화
- [ ] `packages/agent/src/proxy.ts` — 어떤 proxy 역할?
- [ ] EventStream 구현 (`pi-ai`) — `agent_end` 이벤트 종료 신호 처리

## Cross-References

- 흐름의 ⑤ TUI↔Agent 경계가 어떻게 `runLoop`로 진입 → `phase-b-flow/stop-01-cli-input.md` §4
- LLM 도구 결정의 외부 의존성 → `phase-c-concepts/model-selection-matrix.md`
- 누적되는 `currentContext.messages` 의 메모리 결함 → `phase-c-concepts/performance-risks.md` §1, §2 (#2644, #1996, #4313)
- 확장이 `tool_call` hook으로 가로채는 메커니즘 → `phase-c-concepts/extension-vs-fork-boundary.md` §2 #1
- `executeToolCalls.terminate` 같은 확장 영향 → `phase-c-concepts/extension-vs-fork-boundary.md` §6
