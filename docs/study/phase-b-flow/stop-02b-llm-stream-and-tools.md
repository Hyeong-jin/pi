# Stop 2b — LLM Streaming + Tool Dispatch

> 학습 원칙: 모든 진술은 코드 직접 검증. `path:line` 인용 필수.

## Question

한 turn 안에서:
- LLM 스트림은 어떤 이벤트를 발화하고 어떻게 누적되나?
- Tool call은 sequential vs parallel 어떻게 분기되나?
- 도구 실행은 몇 단계로 분해되고 각 단계 책임은?
- 에러는 어떻게 격리되고 batch가 살아남나?
- `terminate` 신호는 어떻게 흐르나?

## Files Read

- `packages/agent/src/agent-loop.ts` — `streamAssistantResponse`(252-345), `executeToolCalls`(350-365), `executeToolCallsSequential`(372-422), `executeToolCallsParallel`(424-483), `prepareToolCall`(529-579), `executePreparedToolCall`(581-616), `finalizeExecutedToolCall`(618-661), `shouldTerminateToolBatch`(511-513), `prepareToolCallArguments`(515-527), `createErrorToolResult`(663-668), `createToolResultMessage`(680-690), emit helpers(670, 692)
- `packages/ai/src/types.ts` — `AssistantMessageEvent`(269-281)
- `packages/agent/src/types.ts` — `AgentLoopConfig`(115, 225, 233, 247), `BeforeToolCallContext`(75), `AfterToolCallContext`(87), `executionMode`(354)

## Findings — 1. Mechanism

### LLM 스트리밍 — `streamAssistantResponse` (`:252-345`)

```
:260-263  context.messages → (선택) transformContext 적용
:266      AgentMessage[] → Message[] 변환 (config.convertToLlm)
:269-273  Context 빌드 { systemPrompt, messages, tools }
:281      streamFunction(model, llmContext, opts) → response 스트림
:290      for await event of response → type별 분기
:336      response.result() → 최종 메시지 반환
```

**`convertToLlm` (`:266`) 이 Pi 내부 vs LLM API 의 단일 경계**. 다른 코드는 모두 `AgentMessage[]` 사용.

### 스트림 이벤트 12종 (`pi-ai/types.ts:269-281`)

| 이벤트 | 의미 |
|---|---|
| `start` | 메시지 시작, partial 시드 |
| `text_start/delta/end` | 일반 텍스트 토큰 (3개) |
| `thinking_start/delta/end` | reasoning/thinking 블록 토큰 (3개) — Claude/GPT-4 reasoning 모드 |
| `toolcall_start/delta/end` | tool call JSON 스트리밍 토큰 (3개) |
| `done` | 정상 완료, `reason: "stop" \| "length" \| "toolUse"` |
| `error` | 에러/취소, `reason: "aborted" \| "error"` |

### `partialMessage` in-place 갱신 (`:287-317`)

```ts
let partialMessage: AssistantMessage | null = null;
case "start":
  partialMessage = event.partial;
  context.messages.push(partialMessage);          // 첫 push
case "text_delta" / "thinking_delta" / "toolcall_delta":
  partialMessage = event.partial;
  context.messages[length-1] = partialMessage;    // 같은 슬롯 덮어쓰기
case "done" / "error":
  context.messages[length-1] = finalMessage;      // 최종 교체
```

→ 스트리밍 중 **메모리에 추가 push 안 함**. 같은 슬롯 reference 갱신 + `message_update` 이벤트 emit으로 UI 토큰 단위 업데이트.

### Tool Call 추출 (`runLoop:201`)

```ts
const toolCalls = message.content.filter((c) => c.type === "toolCall");
```

→ assistant 메시지 content 배열에서 type 필터. **Pi는 결정 안 함. LLM 응답이 결정**.

### Sequential vs Parallel 분기 (`executeToolCalls:357-365`)

```ts
const hasSequentialToolCall = toolCalls.some(
  (tc) => currentContext.tools?.find((t) => t.name === tc.name)?.executionMode === "sequential",
);
if (config.toolExecution === "sequential" || hasSequentialToolCall) {
  return executeToolCallsSequential(...);
}
return executeToolCallsParallel(...);
```

분기 기준 (검증):
- `config.toolExecution === "sequential"` → 전역 sequential 강제
- `tool.executionMode === "sequential"` → 도구 1개라도 있으면 batch 전체 sequential
- 둘 다 아니면 parallel

→ **한 도구 sequential이면 batch 전체 sequential로 fallback** (안전 우선).

### Sequential 실행 (`:372-422`)

```
for (const toolCall of toolCalls) {
  emit tool_execution_start
  prepareToolCall (검증/before hook)
    if immediate → 결과 바로 사용 (에러)
    else → executePreparedToolCall → finalizeExecutedToolCall (after hook)
  emit tool_execution_end
  createToolResultMessage → emit message_start/end
  finalizedCalls.push, messages.push
}
return { messages, terminate: shouldTerminateToolBatch(finalizedCalls) }
```

→ 도구 1개씩 순서대로. 한 도구 끝나야 다음 시작.

### Parallel 실행 (`:424-483`)

```
for (const toolCall of toolCalls) {
  emit tool_execution_start             ← 모두 즉시 emit
  prepareToolCall                        ← 순차로 (validation/hook)
  if immediate → finalize push
  else → finalizedCalls.push(async () => ...)   ← 함수로 큐잉
}
const orderedFinalizedCalls = await Promise.all(
  finalizedCalls.map(entry => typeof entry === "function" ? entry() : Promise.resolve(entry))
);
for (const finalized of orderedFinalizedCalls) {
  createToolResultMessage → emit message_start/end
}
```

→ prepare는 순차, **execute만 `Promise.all` 병렬**. 결과는 원래 순서 유지. ToolResult 메시지는 모든 실행 끝난 후 일괄 emit.

### 도구 실행 5단계 함수 분리

| 단계 | 함수 | 위치 | 책임 |
|---|---|---|---|
| 1 | `prepareToolCall` | `:529` | 도구 찾기 + 인자 변환 + schema 검증 + beforeToolCall hook |
| 2 | `executePreparedToolCall` | `:581` | 실제 `tool.execute` 호출 + onUpdate 진행 emit |
| 3 | `finalizeExecutedToolCall` | `:618` | afterToolCall hook + 결과 override |
| 4 | `createToolResultMessage` | `:680` | 결과를 LLM-friendly 메시지로 변환 |
| 5 | `emitToolExecutionEnd` / `emitToolResultMessage` | `:670, 692` | 이벤트 emit (UI/로깅) |

#### `prepareToolCall` 5단계 (`:529-579`)

```
1. tool 찾기 (name으로 currentContext.tools 검색)
   못 찾으면 → kind:"immediate" + 에러
2. prepareArguments (선택, 호환성 shim)
3. validateToolArguments (TypeBox schema 검증)
   실패시 catch → kind:"immediate" + 에러
4. config.beforeToolCall hook 호출
   { block: true } 반환하면 → kind:"immediate" + 차단
5. 모두 통과 → kind:"prepared" 반환
```

#### `executePreparedToolCall` (`:581-616`)

```ts
const result = await prepared.tool.execute(
  toolCallId, args, signal,
  (partialResult) => {                 // onUpdate 콜백
    updateEvents.push(emit({ type: "tool_execution_update", ..., partialResult }));
  },
);
await Promise.all(updateEvents);       // 모든 update emit 완료 보장
return { result, isError: false };
```

- `onUpdate` 콜백으로 도구가 진행 상황 push (예: bash stdout 스트리밍)
- catch 시: `createErrorToolResult(error.message)` + `isError:true` (`:611-614`)

#### `finalizeExecutedToolCall` (`:618-661`)

```
if (config.afterToolCall) {
  const afterResult = await config.afterToolCall({...});
  if (afterResult) {
    result = { content, details, terminate } 일부 override
    isError = afterResult.isError 일부 override
  }
}
return { toolCall, result, isError };
```

→ afterToolCall hook이 결과를 부분 override. 4개 필드 (content/details/terminate/isError) 선택 override 가능.

### `terminate` 신호 (`shouldTerminateToolBatch:511-513`)

```ts
function shouldTerminateToolBatch(finalizedCalls: FinalizedToolCallOutcome[]): boolean {
  return finalizedCalls.length > 0
    && finalizedCalls.every((finalized) => finalized.result.terminate === true);
}
```

→ **모든 도구가 `terminate: true` 반환해야** batch terminate. 1개라도 false면 다음 iteration.

→ `runLoop:208`의 `hasMoreToolCalls = !executedToolBatch.terminate;` 가 받음. terminate 시 자연 종료 유도.

→ `afterToolCall` hook으로 주입 가능 (`:646`).

### Hook 진입점 9개 (전체 매핑)

| Hook | 위치 | 시점 | 반환 |
|---|---|---|---|
| `transformContext` | `:261` | LLM 호출 직전 | 수정된 messages |
| `convertToLlm` | `:266` | provider 변환 | LLM Message[] |
| `getApiKey` | `:278` | LLM 호출 직전 | string \| undefined |
| `beforeToolCall` | `:548` | 검증 후, 실행 전 | `{block:true}` 또는 undefined |
| `tool.execute(onUpdate)` | `:593` | 도구 실행 중 | (emit) |
| `afterToolCall` | `:629` | 실행 후 | 부분 override |
| `shouldStopAfterTurn` | (`runLoop:218`) | turn 끝 | boolean |
| `getSteeringMessages` | (`runLoop:165, 230`) | 매 iter 시작 | AgentMessage[] |
| `getFollowUpMessages` | (`runLoop:234`) | 안쪽 종료 후 | AgentMessage[] |

→ 자체 에이전트 구축 패턴 → `phase-c-concepts/agent-orchestration-pattern.md`

### 에러 격리 — 3곳 try/catch

- `prepareToolCall:572` — schema 검증 실패 → `createErrorToolResult` + `isError:true`, immediate
- `executePreparedToolCall:609` — 도구 throw → `createErrorToolResult` + `isError:true`
- `finalizeExecutedToolCall:650` — afterToolCall hook throw → `createErrorToolResult` + `isError:true`

→ 도구 1개 실패해도 다른 도구는 계속, batch 전체 정상 반환, isError가 LLM에게 전달.

## Findings — 2. Why this design

- **단일 경계 변환** (`convertToLlm`): provider별 wire format은 한 곳에서만 처리. 다른 코드는 `AgentMessage[]`만 알면 됨 → 새 provider 추가 비용 최소.
- **in-place partial 갱신**: 스트리밍 중 메시지 슬롯을 매 토큰마다 덮어씀 → 메모리 절약 + 마지막 final 한 번에 교체 → 외부에서 보면 atomic.
- **5단계 함수 분리**: 각 단계가 별도 함수 = 테스트/모킹/교체 가능. 책임 명확.
- **Sequential 우선 fallback**: parallel이 default지만 한 도구라도 sequential 표시면 안전하게 batch 전체 sequential. race condition 위험 도구 보호.
- **9 hook의 명시적 위치**: 우연히 들어간 게 아니라 의도된 진입점. 각 hook 반환 타입이 행동 결정 (block/terminate/override).
- **에러 = isError 메시지**: throw가 batch 죽이지 않고 isError로 LLM에게 전달 → LLM이 retry/대안. 자율적 에이전트 동작 가능.
- **terminate 신호의 합의 모델**: 단일 도구가 terminate 강제 못함 (모든 도구 합의 필요). 의도치 않은 종료 방지.

## Findings — 3. Surprising

- **thinking 블록이 별도 이벤트군**: text와 분리되어 `thinking_start/delta/end` 가 따로 있음. Claude/GPT-4의 reasoning 모드가 wire 레벨로 분리되어 흐름.
- **Parallel 실행에서도 prepare는 순차**: validation/hook 통과 후 execute만 병렬. before/after hook 안에서 race 걱정 안 해도 됨.
- **도구 이름으로 검색** (`:536` `currentContext.tools?.find`): O(N) 매번. 도구 많으면 비효율 — 작은 캐시 추가 비용 낮을 듯.
- **`onUpdate` 콜백을 `updateEvents` 배열로 모은 후 `Promise.all`** (`:586, 607, 610`): emit 순서 보장하면서 throughput 안 잃기 위함.
- **에러 처리에서 `Promise.all(updateEvents)` 호출** (`:610`): catch 분기에서도 update 이벤트 누락 방지. 작은 디테일이지만 observability 일관성.
- **`prepareToolCallArguments`의 reference 비교** (`:520`): `if (preparedArguments === toolCall.arguments) return toolCall;` — 변환 안 일어났으면 객체 새로 안 만듦. 메모리 절약.

## Open Questions

Stop 2c로 미룸:
- [ ] `transformContext`/`convertToLlm`/`beforeToolCall`/`afterToolCall` 콜백을 누가 등록하나? `agent-session.ts` 어디?
- [ ] Pi extension API의 `tool_call` 이벤트 (`extension-points.md:288`)와 `beforeToolCall` 의 정확한 매핑
- [ ] Pi extension API의 `tool_result` 이벤트와 `afterToolCall` 의 정확한 매핑
- [ ] `tool_execution_*` 이벤트가 extension hook으로 어떻게 노출되나
- [ ] `convertToLlm` 의 정확한 매핑 (예: AgentMessage role → OpenAI role 변환)

검증 안 한 인접 영역:
- [ ] `validateToolArguments` (pi-ai) 구현 — TypeBox schema 검증 정확도
- [ ] `tool.execute` 시그니처 (`:589`) — execute 함수 정확한 타입
- [ ] `EventStream` 구현 (pi-ai/utils/event-stream.ts) — backpressure 처리
- [ ] `streamFunction` 종류 (`streamSimple` 외) — provider별 스트림 구현

## Cross-References

- 흐름의 ⑤ runLoop 안 어디서 streamAssistantResponse가 호출되나 → `phase-b-flow/stop-02a-agent-loop-skeleton.md` §runLoop
- LLM 도구 결정의 외부 의존성 → `phase-c-concepts/model-selection-matrix.md`
- 9 hook 활용 카탈로그 + 자체 에이전트 템플릿 → `phase-c-concepts/agent-orchestration-pattern.md`
- 확장 측 hook 등록 메커니즘 (Pi 코드) → `phase-c-concepts/extension-vs-fork-boundary.md` §2 #1
- 에러/메모리 누적 위험 → `phase-c-concepts/performance-risks.md` §1, §2
- 한글 사용자 영향 (모델 측 tool use 의존) → `phase-c-concepts/korean-ime-friction.md` (간접 연결)
