# Stop 2c — AgentSession: 사용자 입력 어댑터 + 컴팩션 + 재시도

> 학습 원칙: 모든 진술은 코드 직접 검증. `path:line` 인용 필수.

## Question

`AgentSession`(3110 LOC)이 `Agent`와 사용자 사이에서:
- `session.prompt()`는 어떤 단계로 사용자 입력을 변환하나?
- steer/followUp 큐잉과 배달은 어떻게 작동하나?
- 컴팩션은 어떤 조건에서 트리거되고 extension은 어떻게 개입하나?
- auto-retry는 어떤 에러를 잡고 어떻게 복구하나?
- Stop 2b의 9 hook은 AgentSession에서 어떻게 extension event로 매핑되나?

## Files Read

- `packages/coding-agent/src/core/agent-session.ts` — `prompt()`(:967-1111), `_installAgentToolHooks`(:378-428), `steer`(:1181-1192), `followUp`(:1201-1212), `_queueSteer`(:1217-1229), `_queueFollowUp`(:1234-1246), `_processAgentEvent`(:500-595), `_emitExtensionEvent`(:634-706), `compact`(:1610-1737), `_checkCompaction`(:1766-1844), `_runAutoCompaction`(:1849), `_isRetryableError`(:2414-2426), `_handleRetryableError`(:2432-2506), `_createRetryPromiseForAgentEnd`(:470-488), `waitForRetry`(:521-528)
- `packages/coding-agent/src/core/sdk.ts` — `convertToLlmWithBlockImages`(:282-316), Agent 생성 시 `convertToLlm`(:327), `transformContext`(:366-370), `streamFn`(:328-346), `onPayload`(:347-353), `onResponse`(:354-363)
- `packages/agent/src/agent.ts` — `getSteeringMessages`(:427), `getFollowUpMessages`(:434)

## Findings — 1. Mechanism

### session.prompt() 7단계 파이프라인 (:967-1111)

```
사용자 텍스트
 ↓ ① extension command 체크 (:975) — "/"로 시작하면 extension 명령인지 확인, handled면 return
 ↓ ② extension input 이벤트 (:987) — emitInput으로 입력 가로채기(handled)/변환(transform) 가능
 ↓ ③ skill/template 확장 (:1003-1007) — _expandSkillCommand + expandPromptTemplate
 ↓ ④ streaming 분기 (:1011) — isStreaming이면 steer/followUp 큐잉으로 우회
 ↓ ⑤ model/auth 검증 (:1030-1044) — 모델 없으면/인증 없으면 throw
 ↓ ⑥ pre-prompt 컴팩션 체크 (:1046-1049) — 이전 응답이 aborted여도 체크
 ↓ ⑦ extension before_agent_start (:1073) — systemPrompt 수정 + custom message 주입
 ↓
 agent.prompt(messages) (:1109) → runLoop → waitForRetry() (:1110)
```

Extension이 3곳에서 개입: ② 입력 가로채기, ② 입력 변환, ⑦ systemPrompt 수정.

단계 ④의 streaming 분기 코드:
```ts
// :1011-1024
if (this.isStreaming) {
    if (!options?.streamingBehavior) {
        throw new Error(
            "Agent is already processing. Specify streamingBehavior ('steer' or 'followUp') ...",
        );
    }
    if (options.streamingBehavior === "followUp") {
        await this._queueFollowUp(expandedText, currentImages);
    } else {
        await this._queueSteer(expandedText, currentImages);
    }
    preflightResult?.(true);
    return;
}
```

→ 이미 streaming 중이면 새 프롬프트가 agent까지 도달하지 않음. 큐에 추가하고 즉시 return.

### steer/followUp 큐잉과 배달

| 메서드 | 배달 시점 | agent-loop 위치 |
|---|---|---|
| `steer()` (:1181) | 현재 tool batch 끝나고, 다음 LLM 호출 전 | `getSteeringMessages` (agent.ts:427) |
| `followUp()` (:1201) | tool call도 없고 steering도 없을 때 | `getFollowUpMessages` (agent.ts:434) |

등록 과정 — `_queueSteer` (:1217-1229):
1. `_steeringMessages` 배열에 텍스트 push (UI 추적용)
2. `_emitQueueUpdate()` 호출 → UI "대기 중" 상태 즉시 업데이트
3. `agent.steer({ role: "user", content, timestamp })` 호출 → Agent 내부 큐에 메시지 추가

배달 확인 — `_processAgentEvent` (:503-519):
```ts
if (event.type === "message_start" && event.message.role === "user") {
    const messageText = this._getUserMessageText(event.message);
    if (messageText) {
        const steeringIndex = this._steeringMessages.indexOf(messageText);
        if (steeringIndex !== -1) {
            this._steeringMessages.splice(steeringIndex, 1);
            this._emitQueueUpdate();
        } else {
            const followUpIndex = this._followUpMessages.indexOf(messageText);
            if (followUpIndex !== -1) {
                this._followUpMessages.splice(followUpIndex, 1);
                this._emitQueueUpdate();
            }
        }
    }
}
```

→ user message_start 이벤트에서 텍스트 비교로 배열에서 제거 → UI "대기 중" 상태 즉시 해제.

Agent 측 drain — `agent.ts:427-434`:
```ts
getSteeringMessages: async () => {
    if (skipInitialSteeringPoll) {
        skipInitialSteeringPoll = false;
        return [];
    }
    return this.steeringQueue.drain();
},
getFollowUpMessages: async () => this.followUpQueue.drain(),
```

→ Agent 내부 큐(`steeringQueue`, `followUpQueue`)를 drain()으로 비우며 배달.

### 컴팩션 두 가지 트리거 (:1766-1844)

| Case | 트리거 | 동작 |
|---|---|---|
| Overflow (:1793) | LLM이 context overflow 에러 반환 | 에러 메시지 제거 → compact → 자동 retry |
| Threshold (:1841) | context 토큰 > 설정 임계값 | compact → retry 안 함 (사용자가 계속) |

방어 로직 5개 (:1766-1844):
1. `settings.enabled` 체크 (:1768) — 컴팩션 비활성화 시 즉시 return
2. aborted 메시지 건너뛰기 (:1771) — pre-prompt 체크 시 예외 (`skipAbortedCheck=false`)
3. 모델 변경 감지 (:1779) — 이전 작은 모델의 overflow가 새 큰 모델에 전파 방지
4. 컴팩션 이후 메시지만 검사 (:1785-1790) — stale usage로 재트리거 방지
5. overflow 복구 1회 제한 (:1794) — `_overflowRecoveryAttempted`로 무한 루프 방지

모델 변경 감지 코드:
```ts
// :1779-1780
const sameModel =
    this.model && assistantMessage.provider === this.model.provider && assistantMessage.model === this.model.id;
```

overflow 케이스에서 에러 메시지 제거 (:1810-1813):
```ts
const messages = this.agent.state.messages;
if (messages.length > 0 && messages[messages.length - 1].role === "assistant") {
    this.agent.state.messages = messages.slice(0, -1);
}
```

Extension 개입 — `compact()` (:1639-1656):
- `session_before_compact` 이벤트: extension이 자체 컴팩션 결과 제공 가능, `cancel: true` 반환으로 취소도 가능
- 컴팩션 완료 후 `session_compact` 이벤트 emit (:1700-1706)

### auto-retry 상세 (:2414-2506)

전체 흐름:
```
agent_end 이벤트 발생
  ↓
_handleAgentEvent (:455-468)
  ├── _createRetryPromiseForAgentEnd (:470-488) ← 동기적으로 Promise 생성 (race condition 방지)
  └── _processAgentEvent 큐잉
        ↓
_processAgentEvent → agent_end (:572-585)
  ├── _isRetryableError (:578) — 정규식 매칭
  ├── _handleRetryableError (:579) → true면 return (컴팩션 건너뜀)
  └── (retry 안 하면) _resolveRetry → _checkCompaction
```

`_isRetryableError` (:2414-2426) — 단일 정규식으로 판별:
```ts
return /overloaded|provider.?returned.?error|rate.?limit|too many requests|429|500|502|503|504|
    service.?unavailable|server.?error|internal.?error|network.?error|connection.?error|
    connection.?refused|connection.?lost|websocket.?closed|websocket.?error|other side closed|
    fetch failed|upstream.?connect|reset before headers|socket hang up|ended without|
    http2 request did not get a response|timed? out|timeout|terminated|retry delay/i.test(err);
```

→ context overflow는 명시적 제외 (:2417-2419) — 컴팩션이 처리.

exponential backoff (:2462):
```ts
const delayMs = settings.baseDelayMs * 2 ** (this._retryAttempt - 1);
```

retry 시 에러 메시지 state에서 제거 (:2473-2476):
```ts
const messages = this.agent.state.messages;
if (messages.length > 0 && messages[messages.length - 1].role === "assistant") {
    this.agent.state.messages = messages.slice(0, -1);
}
```

macrotask로 continue() 호출 (:2499-2503):
```ts
setTimeout(() => {
    this.agent.continue().catch(() => {
        // Retry failed - will be caught by next agent_end
    });
}, 0);
```

retry 카운터 리셋 (:561-567) — 성공 응답 시:
```ts
if (assistantMsg.stopReason !== "error" && this._retryAttempt > 0) {
    this._emit({ type: "auto_retry_end", success: true, attempt: this._retryAttempt });
    this._retryAttempt = 0;
}
```

### Stop 2b Hook → Extension Event 매핑 (:378-428, :634-706)

`_installAgentToolHooks` (:378)가 agent.beforeToolCall/afterToolCall 등록:

| agent-loop hook | AgentSession 등록 위치 | extension 이벤트 |
|---|---|---|
| `beforeToolCall` | `_installAgentToolHooks` (:379) | `tool_call` (runner.emitToolCall) |
| `afterToolCall` | `_installAgentToolHooks` (:402) | `tool_result` (runner.emitToolResult) |
| `transformContext` | `sdk.ts:366` (Agent 생성 시) | `runner.emitContext()` |
| `convertToLlm` | `sdk.ts:327` (Agent 생성 시) | 없음 (내부 변환, blockImages 처리 포함) |
| `onPayload` | `sdk.ts:347` (Agent 생성 시) | `before_provider_request` |
| `onResponse` | `sdk.ts:354` (Agent 생성 시) | `after_provider_response` |
| `getSteeringMessages` | `agent.ts:427` (Agent 내부 큐 drain) | — |
| `getFollowUpMessages` | `agent.ts:434` (Agent 내부 큐 drain) | — |

`_emitExtensionEvent` (:634-706) — agent event → extension event 완전 매핑:

| agent event | extension event | 특이사항 |
|---|---|---|
| `agent_start` | `agent_start` | `_turnIndex = 0` 초기화 |
| `agent_end` | `agent_end` | messages 전달 |
| `turn_start` | `turn_start` | turnIndex 추가 |
| `turn_end` | `turn_end` | turnIndex++ (emit 후) |
| `message_start` | `message_start` | — |
| `message_update` | `message_update` | assistantMessageEvent 포함 |
| `message_end` | `message_end` | replacement 가능 (:675-678) |
| `tool_execution_start` | `tool_execution_start` | — |
| `tool_execution_update` | `tool_execution_update` | — |
| `tool_execution_end` | `tool_execution_end` | isError 포함 |

`convertToLlmWithBlockImages` (:282-316) — sdk.ts에서 wrapper 생성:
- 설정에서 `blockImages`가 true면 이미지를 `"Image reading is disabled."` 텍스트로 교체
- 연속된 동일 플레이스홀더 dedupe 처리 포함
- 핵심 변환 로직은 내부 `convertToLlm` 호출 (messages.ts)

`beforeToolCall` 훅 내부 — `_agentEventQueue` await (:385):
```ts
this.agent.beforeToolCall = async ({ toolCall, args }) => {
    const runner = this._extensionRunner;
    if (!runner.hasHandlers("tool_call")) {
        return undefined;
    }
    await this._agentEventQueue;  // ← 핵심
    ...
};
```

## Findings — 2. Why this design

- **prompt() 7단계 파이프라인**: 각 단계가 early return 가능 → extension이 입력을 가로채면 agent까지 안 감. 관심사 분리 극대화. extension command 체크를 skill 확장보다 먼저 하는 이유: extension command는 `/` prefix를 공유하며, LLM에게 보낼 필요가 없는 자체 처리 명령.

- **동기적 retry Promise 생성** (:470-488): `_handleAgentEvent`에서 `_processAgentEvent` 전에 Promise 만듦. `prompt()`의 `waitForRetry()` (:1110)가 retry 완료를 기다리려면 Promise가 이미 존재해야. 비동기로 만들면 race condition.

- **에러 메시지 agent state에서 제거**: retry 시 LLM에게 "에러났었다"는 컨텍스트를 숨김. 세션 히스토리에는 보존 (디버깅용). LLM이 자기 에러 메시지를 보고 혼란스러워하는 것 방지.

- **`setTimeout`으로 continue() 호출**: agent_end 이벤트 핸들러 안에서 `agent.continue()` 직접 호출하면 새 agent_end 이벤트가 동기 재귀 유발. macrotask로 끊어서 현재 이벤트 핸들러 체인 완료 후 실행.

- **steer/followUp 이중 추적**: Agent 내부 큐 (`steeringQueue`, `followUpQueue`) — 실제 배달용. AgentSession 배열 (`_steeringMessages`, `_followUpMessages`) — UI 표시용. `_processAgentEvent`에서 텍스트 비교로 동기화.

- **컴팩션 5중 방어**: 각 방어가 실제 발생한 edge case 대응. 특히 모델 변경 감지 (:1779)와 stale usage 방지 (:1785)는 사용자가 세션 중간에 모델을 바꾸는 시나리오. overflow 복구 1회 제한은 컴팩션 자체가 실패하는 경우 무한 루프 방지.

- **tool hook lazy binding** (:380): `const runner = this._extensionRunner;`를 훅 실행 시점에 읽음 → extension reload 시 hook 재설치 불필요. closure가 runner 자체를 캡처하지 않고 매번 참조.

- **retry vs compaction 우선순위**: retry가 먼저 (:578-580). retry 성공 시 컴팩션 건너뜀. 이유: 일시적 서버 오류로 overflow가 아닌 에러가 반환된 경우 컴팩션이 불필요.

## Findings — 3. Surprising

- **beforeToolCall에서 `_agentEventQueue` await** (:385): tool 실행 전에 pending 이벤트 처리 완료를 보장. agent-loop에서 tool 실행 시작 전 이미 emit된 이벤트들(turn_start, message_end 등)이 extension에 순서대로 도달한 후 tool_call 이벤트가 발화됨.

- **message_end에서 replacement** (:675-678): `emitMessageEnd`가 대체 메시지를 반환하면 `_replaceMessageInPlace`로 원본 객체를 in-place 교체. reference를 유지하면서 내용만 바꿈 → 이미 다른 곳에서 해당 객체를 참조하는 코드가 자동으로 교체된 내용을 봄.

- **에러 판별이 정규식 1개** (:2423): 20개+ 에러 패턴을 단일 regex에 OR로 나열. 구조적으로 우아하진 않지만 유지보수는 용이 (패턴 추가/삭제가 한 줄 수정).

- **overflow 복구 시 에러 메시지 제거 vs threshold 시 유지**: overflow는 에러 응답이라 agent state에서 제거 (:1810-1813), threshold는 정상 응답이라 유지. 두 케이스가 같아 보이지만 동작이 다름.

- **pre-prompt 컴팩션 체크** (:1046-1049): `prompt()` 안에서 이전 aborted 응답에 대해 컴팩션 체크. `skipAbortedCheck=false`로 호출해서 aborted 메시지도 검사. agent_end 시점에서 못 잡은 케이스(사용자가 abort 후 새 프롬프트 입력) 보완.

- **`onPayload`와 `onResponse`가 extension event로 매핑됨** (sdk.ts:347-363): Stop 2b의 9 hook 목록에 없던 2개 hook이 실제로 존재. `before_provider_request`와 `after_provider_response`로 LLM API 요청/응답 자체를 extension이 관찰/수정 가능.

## Open Questions

Stop 3으로 미룸:
- [ ] `session_before_compact` extension handler가 반환하는 CompactionResult의 구조와 실제 사용 사례
- [ ] `compact()` 내부의 `prepareCompaction` → `compact()` 호출 상세 (compaction/ 디렉토리)
- [ ] `navigateTree()` — branch 간 이동 시 extension hook 처리
- [ ] `_buildRuntime()` — tool 등록과 시스템 프롬프트 빌드 전체 과정

검증 안 한 인접 영역:
- [ ] `ExtensionRunner.emitInput/emitContext/emitBeforeAgentStart` 구현 상세
- [ ] `messages.ts` `convertToLlm`의 AgentMessage role → LLM Message role 변환 규칙
- [ ] `agent.continue()` 구현 — retry 시 실제로 어떻게 runLoop 재진입하나
- [ ] `estimateContextTokens` (:1824) — 에러 응답 시 토큰 추정 로직
- [ ] `steeringQueue.drain()` 구현 — 큐가 비어있을 때 blocking vs non-blocking

## Cross-References

- prompt() 호출 후 진입하는 runLoop → `phase-b-flow/stop-02a-agent-loop-skeleton.md`
- runLoop 안 streamAssistantResponse, executeToolCalls 상세 → `phase-b-flow/stop-02b-llm-stream-and-tools.md`
- 9 hook의 agent-loop 위치와 동작 → `stop-02b` §Hook 진입점 9개
- extension vs fork 경계 분석 → `phase-c-concepts/extension-vs-fork-boundary.md`
- 에러/메모리 누적 위험 → `phase-c-concepts/performance-risks.md`
