# Stop 3 — Context Building: system prompt + tools + messages → LLM 요청 조립

> 학습 원칙: 모든 진술은 코드 직접 검증. `path:line` 인용 필수.

## Question

LLM 호출 직전, system prompt / tool catalog / message history 세 축이 어떻게 조립되어 하나의 `Context` 객체가 되는가?
- system prompt는 어디서 정의되고 어떤 조각들로 구성되나?
- tool 목록은 어떤 스키마 형식이고 어떻게 등록/필터링되나?
- messages는 `AgentMessage[]` → `Message[]` 변환 시 무엇이 바뀌나?
- turn 간에 안정적인 데이터 vs turn마다 재빌드되는 데이터의 경계는?

## Graph Exploration

- Command: `graphify query "system prompt tools context build messages LLM request"`
- Key nodes found:
  - `buildSystemPrompt()` — `packages/coding-agent/src/core/system-prompt.ts:L28`
  - `._rebuildSystemPrompt()` — `packages/coding-agent/src/core/agent-session.ts:L918`
  - `.systemPrompt()` — `packages/coding-agent/src/core/agent-session.ts:L784`
  - `.getAllTools()` — `packages/coding-agent/src/core/agent-session.ts:L804`
  - `tools-manager.ts` — `packages/coding-agent/src/utils/tools-manager.ts` (외부 바이너리 관리, 도구 카탈로그 아님)
  - `buildSessionContext()` — `packages/coding-agent/src/core/session-manager.ts:L315`
  - `transform-messages.ts` — `packages/ai/src/providers/transform-messages.ts`

## Files Read

- `packages/coding-agent/src/core/system-prompt.ts` — `buildSystemPrompt()`(:28-172) 전체
- `packages/coding-agent/src/core/agent-session.ts` — `systemPrompt`(:784), `getAllTools()`(:804), `_rebuildSystemPrompt()`(:918-952), `_refreshToolRegistry()`(:2238-2327), `_buildRuntime()`(:2329-2349)
- `packages/agent/src/agent-loop.ts` — `streamAssistantResponse()`(:252-294), Context 조립(:269-273)
- `packages/coding-agent/src/core/sdk.ts` — `convertToLlmWithBlockImages`(:282-316), Agent 생성(:320-374)
- `packages/coding-agent/src/core/messages.ts` — `convertToLlm()`(:148-195)
- `packages/ai/src/types.ts` — `Tool<TParameters>`(:249-253), `Context`(:255-259)
- `packages/agent/src/types.ts` — `AgentTool<TParameters>`(:332-355), `AgentContext`(:358-365)
- `packages/coding-agent/src/core/tools/index.ts` — `createAllToolDefinitions()`(:156-166)
- `packages/coding-agent/src/core/tools/read.ts` — `readSchema`(:20-23) TypeBox 스키마 예시
- `packages/coding-agent/src/core/tools/tool-definition-wrapper.ts` — `wrapToolDefinition()`(:5-19), `createToolDefinitionFromAgentTool()`(:35-45)
- `packages/coding-agent/src/core/resource-loader.ts` — `loadProjectContextFiles()`(:76-114), `getSkills()`(:258), `getAgentsFiles()`(:270), `getSystemPrompt()`(:274), `getAppendSystemPrompt()`(:278)

## Findings — 1. Mechanism

### 전체 흐름 다이어그램

```
                    ┌─────────────────────────────────────────────┐
                    │         _rebuildSystemPrompt()              │
                    │         agent-session.ts:918                │
                    │                                             │
                    │  ┌──────────────┐  ┌───────────────────┐   │
                    │  │ ResourceLoader│  │ _toolPromptSnippets│  │
                    │  │  .getSystem  │  │ .get(name)         │  │
                    │  │  Prompt()    │  │                     │  │
                    │  │  .getAppend  │  │ _toolPromptGuidelines│ │
                    │  │  SystemPrompt│  │ .get(name)         │  │
                    │  │  .getSkills()│  └───────────────────┘   │
                    │  │  .getAgents  │                           │
                    │  │   Files()   │                           │
                    │  └──────────────┘                           │
                    │           ↓                                 │
                    │  buildSystemPrompt(options)                 │
                    │  system-prompt.ts:28                        │
                    │           ↓                                 │
                    │  _baseSystemPrompt (string)                │
                    └─────────────────┬───────────────────────────┘
                                      │
    ┌─────────────────────────────────┼──────────────────────────────┐
    │         streamAssistantResponse │  agent-loop.ts:252           │
    │                                 │                              │
    │  context.messages ──→ transformContext() ──→ convertToLlm()   │
    │  (AgentMessage[])      sdk.ts:366             messages.ts:148 │
    │                        (extension 가로채기)    (→ Message[])   │
    │                                 │                              │
    │  ┌──────────────────────────────▼──────────────────────┐      │
    │  │  Context (ai/types.ts:255)                          │      │
    │  │  {                                                  │      │
    │  │    systemPrompt: string         ← _baseSystemPrompt │      │
    │  │    messages: Message[]          ← convertToLlm 결과  │      │
    │  │    tools: Tool[]                ← context.tools      │      │
    │  │  }                                                  │      │
    │  └──────────────────────────────┬──────────────────────┘      │
    │                                 │                              │
    │                    streamFunction(model, llmContext, opts)     │
    │                    agent-loop.ts:281                           │
    └───────────────────────────────────────────────────────────────┘
```

### 축 1: System Prompt 조립 — `buildSystemPrompt()` (:28-172)

입력 `BuildSystemPromptOptions`(:8-25)의 6개 필드로 system prompt 문자열을 조립:

| 필드 | 출처 | 역할 |
|---|---|---|
| `customPrompt` | `resourceLoader.getSystemPrompt()` | CLAUDE.md의 system prompt 설정. 있으면 기본 프롬프트 **대체** |
| `appendSystemPrompt` | `resourceLoader.getAppendSystemPrompt()` | 기본/커스텀 프롬프트 뒤에 **추가** |
| `selectedTools` | `_rebuildSystemPrompt`에서 유효 도구 이름 | 프롬프트에 표시할 도구 목록 |
| `toolSnippets` | `_toolPromptSnippets` Map | 도구별 한 줄 설명 (없으면 Available tools에서 제외) |
| `contextFiles` | `resourceLoader.getAgentsFiles()` | CLAUDE.md 등 프로젝트 컨텍스트 파일 |
| `skills` | `resourceLoader.getSkills().skills` | 스킬 메타데이터 (Read 도구 있을 때만 포함) |

**기본 프롬프트 구조** (customPrompt 없을 때, :131-171):
```
You are an expert coding assistant...

Available tools:
- read: [snippet]
- bash: [snippet]
...

Guidelines:
- Be concise...
- Show file paths clearly...
- [tool-specific guidelines]
- [custom promptGuidelines]

Pi documentation:
- Main documentation: [readmePath]
...

# Project Context
## [CLAUDE.md path]
[content]
...

[Skills section — formatSkillsForPrompt()]

Current date: 2026-05-09
Current working directory: /Users/.../pi
```

**핵심 제약**: `customPrompt`가 있으면 기본 프롬프트 전체를 **대체**하되, `appendSystemPrompt`, `contextFiles`, `skills`, `date`, `cwd`는 여전히 추가됨 (:53-79).

### 축 2: Tool Catalog 조립 — `_refreshToolRegistry()` (:2238-2327)

**3단계 등록 파이프라인**:

1. **Base tools 생성** — `createAllToolDefinitions()` (tools/index.ts:156)
   - 7개 내장 도구: `read`, `bash`, `edit`, `write`, `grep`, `find`, `ls`
   - 각 도구는 `ToolDefinition` 형태로 생성

2. **Extension tools 병합** — `extensionRunner.getAllRegisteredTools()` + `_customTools` (SDK)
   - extension이 등록한 커스텀 도구 + SDK로 직접 전달된 도구
   - `_allowedToolNames` 필터 적용 (허용 목록 있으면 그 안의 도구만)

3. **레지스트리 구성** (:2252-2302)
   - `_toolDefinitions`: `Map<name, {definition, sourceInfo}>` — 프롬프트 메타데이터 포함
   - `_toolRegistry`: `Map<name, AgentTool>` — 실행 가능한 래핑된 도구
   - `_toolPromptSnippets`: 도구 → 프롬프트 한 줄 설명
   - `_toolPromptGuidelines`: 도구 → 프롬프트 가이드라인 배열

**스키마 형식: TypeBox** (`@sinclair/typebox`)
- `TSchema` = TypeBox 스키마 (ai/types.ts:247 `import type { TSchema } from "typebox"`)
- 도구 파라미터 정의 예시 (read.ts:20-23):
  ```ts
  const readSchema = Type.Object({
    path: Type.String({ description: "..." }),
    offset: Type.Optional(Type.Number({ description: "..." })),
    limit: Type.Optional(Type.Number({ description: "..." })),
  });
  ```
- TypeBox는 런타임 JSON Schema 호환 객체를 생성하므로, LLM 프로바이더에 JSON Schema 형태로 전달 가능

**`setActiveToolsByName()` (:823-838)**: 도구를 활성/비활성 전환하면 `_rebuildSystemPrompt`도 호출 → 시스템 프롬프트의 Available tools 섹션 자동 갱신.

### 축 3: Messages 변환 — `convertToLlm()` (messages.ts:148-195)

`AgentMessage[]` → `Message[]` 변환 시 role 매핑:

| AgentMessage role | 변환 결과 | 비고 |
|---|---|---|
| `user` | 그대로 통과 | |
| `assistant` | 그대로 통과 | |
| `toolResult` | 그대로 통과 | |
| `bashExecution` | `role: "user"`, text 변환 | `excludeFromContext`면 제거 |
| `custom` | `role: "user"` | extension이 주입한 커스텀 메시지 |
| `branchSummary` | `role: "user"`, 접두/접미 래핑 | 브랜치 요약 |
| `compactionSummary` | `role: "user"`, 접두/접미 래핑 | 컴팩션 요약 |

**변환 전 `transformContext` 단계** (sdk.ts:366-370):
- extension runner의 `emitContext(messages)` 호출
- extension이 메시지 배열을 가로채거나 변환 가능 (예: 컴팩션, 컨텍스트 주입)
- `convertToLlm`과 분리된 이유: `transformContext`는 `AgentMessage[]` → `AgentMessage[]` (같은 타입), `convertToLlm`은 `AgentMessage[]` → `Message[]` (타입 변환)

**이미지 차단** (sdk.ts:282-316): `convertToLlmWithBlockImages`가 `convertToLlm` 래핑. `blockImages` 설정 활성 시 이미지 콘텐츠를 텍스트 플레이스홀더로 교체.

### 최종 Context 조립 — `streamAssistantResponse()` (agent-loop.ts:269-273)

```ts
const llmContext: Context = {
  systemPrompt: context.systemPrompt,   // AgentContext에서 직접
  messages: llmMessages,                // convertToLlm 결과
  tools: context.tools,                 // AgentContext에서 직접
};
```

`Context` (ai/types.ts:255-259)는 단 3개 필드:
- `systemPrompt?: string`
- `messages: Message[]`
- `tools?: Tool[]`

## Findings — 2. Why this design

### 3계층 분리: ResourceLoader → AgentSession → AgentLoop

| 계층 | 책임 | 변경 빈도 |
|---|---|---|
| ResourceLoader | 파일 시스템에서 원재료 로딩 (CLAUDE.md, skills, prompts) | 세션 시작 시 + 파일 변경 시 |
| AgentSession (`_rebuildSystemPrompt`) | 원재료 + 도구 메타데이터 → 완성된 system prompt 문자열 | 도구 활성화 변경 시 |
| AgentLoop (`streamAssistantResponse`) | 3축 조립 → Context → LLM 호출 | **매 turn** |

이 분리의 효과:
- system prompt는 도구가 바뀔 때만 재빌드 (비용 절약)
- messages는 매 turn `transformContext` → `convertToLlm` 파이프라인 통과 (extension 개입 가능)
- tools 배열은 `_toolRegistry`에서 `agent.state.tools`로 세팅되면 turn 간 안정

### TypeBox 선택 이유

JSON Schema를 직접 작성하지 않고 TypeBox로 정의하는 이유:
- **타입 안전성**: `Static<typeof readSchema>` → TypeScript 타입 자동 추론
- **런타임 검증**: TypeBox 객체가 곧 JSON Schema — 별도 컴파일 불필요
- **프로바이더 호환**: LLM API가 요구하는 JSON Schema 형태를 직접 생성

### `AgentMessage` vs `Message` 이원 체계

Pi는 내부적으로 `AgentMessage` (6 role: user/assistant/toolResult/bashExecution/custom/compactionSummary/branchSummary)를 사용하고, LLM 전송 직전에 `Message` (3 role: user/assistant/toolResult)로 축소한다. 이를 통해:
- `bashExecution`: 별도 role로 UI 렌더링 분기 가능, LLM에게는 user 메시지로 전달
- `custom`: extension이 임의 컨텍스트 주입, LLM에게는 user 메시지
- `compactionSummary`/`branchSummary`: 특수 래핑 텍스트로 LLM에게 컨텍스트 전달

## Findings — 3. Surprising

1. **system prompt에 Available tools가 텍스트로 중복**: `Context.tools`에 이미 JSON Schema 도구 정의가 있는데, system prompt 텍스트에도 `Available tools:` 섹션이 별도로 들어간다. `toolSnippets`이 없는 도구는 이 텍스트 목록에서 제외되므로, LLM이 도구를 인식하는 경로가 두 개(텍스트 + schema)이고 불일치 가능성이 있다.

2. **`tools-manager.ts`는 도구 카탈로그가 아님**: 그래프에서 높은 관련도로 나왔지만, 실제로는 `fd`/`rg` 같은 외부 바이너리의 다운로드/설치를 관리하는 유틸리티. 도구 등록/스키마와는 무관.

3. **`_rebuildSystemPrompt`가 도구 변경에 연쇄 호출**: `setActiveToolsByName()` → `_rebuildSystemPrompt()` 체인이 있어서, 도구 하나를 켜고 끌 때마다 전체 system prompt 문자열이 재조립된다. 이는 prompt caching에 불리할 수 있으나, 도구별 snippet/guidelines가 프롬프트에 직접 반영되어야 하기 때문에 불가피.

## Turn 간 안정성 분석

| 데이터 | 안정/재빌드 | 트리거 |
|---|---|---|
| `_baseSystemPrompt` (string) | **안정** | 도구 활성화 변경 시만 재빌드 |
| `_toolRegistry` (Map) | **안정** | extension 등록/해제 시만 재빌드 |
| `agent.state.tools` (AgentTool[]) | **안정** | `setActiveToolsByName()` 시만 변경 |
| `agent.state.messages` (AgentMessage[]) | **매 turn 누적** | 어시스턴트 응답 + 도구 결과 push |
| `transformContext` 결과 | **매 turn 재계산** | extension이 매번 개입 가능 |
| `convertToLlm` 결과 (Message[]) | **매 turn 재계산** | AgentMessage → Message 변환 |
| `Context` 객체 | **매 turn 새로 생성** | streamAssistantResponse 내부 |

## B1 심화 — 3축 분리의 갱신 주기와 캐시 친화성

### Context 타입의 좁음
LLM이 보는 입력은 단 3 필드 — `systemPrompt`, `messages`, `tools` (`packages/ai/src/types.ts:255-259`). fork 시 정보 추가는 반드시 이 셋 중 하나에 담아야 한다.

### 조립 지점은 한 곳
`Context` 객체는 `streamAssistantResponse` 단 한 곳에서만 생성된다 (`packages/agent/src/agent-loop.ts:269-273`). 매 turn 호출되지만 세 필드의 출처는 다르다.

### 갱신 주기 표

| 축 | 출처 | 주기 | 트리거 |
|---|---|---|---|
| `systemPrompt` | `agent.state.systemPrompt` ← `_baseSystemPrompt` (`agent-session.ts:837`) | 세션 안정 | `setActiveToolsByName()` / extension 리소스 갱신 |
| `tools` | `agent.state.tools` (`agent-session.ts:833`) | 세션 안정 | `setActiveToolsByName()` |
| `messages` | `transformContext → convertToLlm` (`agent-loop.ts:260-266`) | **매 turn** | 모든 turn |

### 안정의 실체
`_rebuildSystemPrompt()` (`agent-session.ts:918`)는 도구 토글 / 리소스 변경 시에만 호출된다. 그 외 turn에서는 `agent.state.systemPrompt` 문자열·`agent.state.tools` 배열이 같은 참조로 재사용된다.

### 매-turn 재계산의 실체
`context.messages`(AgentMessage[])는 turn마다 어시스턴트 응답·도구 결과가 push되어 누적되고, `transformContext`(extension hook, AgentMessage→AgentMessage) → `convertToLlm`(AgentMessage→Message) 2단 변환을 매 turn 통과한다.

### 왜 이렇게 분리했는가
1. **Prompt caching 레이아웃**: 안정 prefix가 앞, 휘발성 suffix가 뒤 — Stop 4 Anthropic `cache_control` 위치 결정의 전제.
2. **비용**: system prompt 합성은 파일 I/O + 문자열 조립이라 매 turn 수행하면 비싸다.
3. **Extension 개입 layer 분리**: 시스템 차원은 `_rebuildSystemPrompt` 트리거, 대화 차원은 `transformContext`.

### 함정: 객체 vs 내용물
`Context` 객체는 매 turn 새로 생성되지만, 그 안의 `systemPrompt` 문자열·`tools` 배열은 같은 참조 → 문자열 동등성이 유지되어 prompt cache가 살아남는다.

## B2 심화 — System Prompt 합성 (ResourceLoader → _rebuildSystemPrompt → buildSystemPrompt)

### 3계층 책임 분리
- L1 `ResourceLoader`: 파일시스템에서 원재료 로딩 (CLAUDE.md, agents 파일, skills, 사용자 systemPrompt 설정).
- L2 `AgentSession._rebuildSystemPrompt` (`agent-session.ts:918`): 원재료 + 도구 메타데이터(`_toolPromptSnippets`/`_toolPromptGuidelines`) → `BuildSystemPromptOptions`.
- L3 `buildSystemPrompt` (`system-prompt.ts:28`): 옵션 → 최종 문자열. 결과는 `_baseSystemPrompt` → `agent.state.systemPrompt`.

### BuildSystemPromptOptions 9개 입력
`customPrompt`, `appendSystemPrompt`, `selectedTools`, `toolSnippets`, `promptGuidelines`, `contextFiles`, `skills`, `cwd`, (내부 생성) `date`. 각 필드 출처는 `_rebuildSystemPrompt`의 `_baseSystemPromptOptions` 구성(`agent-session.ts:941-950`)에 명시.

### 두 갈래 출력 — customPrompt 유무
- 있으면(`system-prompt.ts:53-80`): 기본 본문(coding assistant 안내·Available tools·Guidelines·Pi documentation) **전체 대체**, append/contextFiles/skills/date/cwd는 그대로 부착.
- 없으면(`system-prompt.ts:131-171`): 기본 본문 + Available tools + Guidelines + Pi documentation + append + contextFiles + skills + date + cwd.

### 도구 노출의 두 게이트 (의도적 비대칭)
프롬프트 텍스트에 도구가 등장하려면 (1) `selectedTools` 포함 + (2) `toolSnippets[name]` 존재 둘 다 만족해야 한다(`system-prompt.ts:90`). snippet 없는 도구는 활성 상태라도 텍스트 카탈로그에서는 빠지지만 `Context.tools` 배열의 JSON Schema에는 들어간다 → LLM 인식 경로가 텍스트/스키마로 이중화되며 불일치 위험.

### 자동 가이드라인 휴리스틱 (`system-prompt.ts:105-116`)
- bash만 있고 grep/find/ls 없음 → "Use bash for file operations like ls, rg, find"
- bash + (grep|find|ls 중 하나) → "Prefer grep/find/ls tools over bash..."
이후 `promptGuidelines`(도구별 + extension 등록분) dedup 합산 + 항상 `Be concise` / `Show file paths`.

### Skills 섹션의 read 게이트
`read` 도구가 활성일 때만 `formatSkillsForPrompt(skills)`를 부착(`system-prompt.ts:70-73, 163`). read 없으면 LLM이 skill 본문을 못 읽으므로 메타도 노출하지 않는다.

### `_baseSystemPromptOptions` 보존 이유
`_rebuildSystemPrompt`가 결과 문자열뿐 아니라 옵션 객체도 `this._baseSystemPromptOptions`로 저장(`agent-session.ts:941`). 컴팩션·모델 변경 등 부분 갱신 시 동일 base 위에서 재구성하기 위함.

### Fork 의사결정 가이드

| 추가하려는 것 | 자리 | 방법 |
|---|---|---|
| 사용자 정의 본문 | `customPrompt` | `.pi/config.yaml` system prompt 설정 |
| 본문 뒤 지침 | `appendSystemPrompt` | append 설정 / extension |
| 프로젝트 컨텍스트 | `contextFiles` | agents 파일 위치 추가 |
| 도구별 사용 규칙 | `promptGuidelines` | ToolDefinition.guidelines |
| 도구 한 줄 설명 | `toolSnippets` | ToolDefinition.promptSnippet |
| 스킬 카탈로그 | `skills` | `~/.pi/skills/` 또는 `.pi/skills/` |
| 본문 자체 변경 | 기본 템플릿(`system-prompt.ts:131`) | 코드 fork |

## B3 심화 — Messages 변환 (transformContext → convertToLlm)

### 두 단계인 이유
매 turn `streamAssistantResponse` (`agent-loop.ts:260-266`)에서 messages는 두 번 변환:
- ① `transformContext`: `AgentMessage[] → AgentMessage[]` (extension hook, 비동기). 의미적 개입.
- ② `convertToLlm`: `AgentMessage[] → Message[]` (동기). 프로토콜 축소.
②가 ①보다 뒤 — extension이 풍부한 role을 그대로 다루도록.

### transformContext = ExtensionRunner.emitContext (`sdk.ts:366-370`)
모든 extension의 `context` 핸들러를 파이프라인으로 호출. 활용: 컴팩션 요약 주입, 조건부 메시지 검열, 리라이팅. LLM에 가는 메시지를 마지막에 가로챌 수 있는 단일 지점.

### convertToLlm role 매핑 (`messages.ts:148-195`)

| AgentMessage role | → Message role | 처리 |
|---|---|---|
| `user`/`assistant`/`toolResult` | 동일 | passthrough (`return m`, :187) |
| `bashExecution` | `user` | `bashExecutionToText(m)`. `excludeFromContext`면 제거 |
| `custom` | `user` | string이면 text content 래핑 |
| `branchSummary` | `user` | `BRANCH_SUMMARY_PREFIX + summary + SUFFIX` |
| `compactionSummary` | `user` | `COMPACTION_SUMMARY_PREFIX + summary + SUFFIX` |

마지막 `.filter(m !== undefined)`로 제거.

**관찰 1**: 4개 특수 role(bashExecution/custom/branchSummary/compactionSummary)이 모두 `user`로 흡수 → prefix/suffix 텍스트가 LLM에게 메타 정보를 알리는 유일한 수단.

**관찰 2**: `excludeFromContext`는 bashExecution에만 존재. UI에 보이지만 LLM 토큰 안 쓰는 메시지(`!!` 접두사 명령) 지원.

### convertToLlmWithBlockImages 래퍼 (`sdk.ts:282-316`)
Agent에 등록되는 실제 함수는 raw `convertToLlm`이 아니라 이미지 차단 래퍼(`sdk.ts:327`). `settingsManager.getBlockImages()`를 **동적 조회**(mid-session 변경 반영), `user`/`toolResult`의 ImageContent를 `"Image reading is disabled."` 텍스트로 교체 + 연속 중복 dedupe. defense-in-depth.

### Role 이원 체계의 효과
- UI 분기: bashExecution을 명령/결과 박스로 별도 렌더링.
- 세션 영속화: SessionManager는 `AgentMessage[]`를 JSONL로 그대로 보존 → 재로드 시 UI 복원 가능.
- 토큰 제어: `excludeFromContext`로 UI에만 남기는 메시지.

### 순수 함수성
`convertToLlm`은 map+filter로 새 배열 반환, 원본 `context.messages` 불변. 다음 turn 재변환·SessionManager 영속화·컴팩션 별도 호출 모두 안전.

### Stop 4와의 연결
변환은 총 3단:
```
transformContext  →  convertToLlm  →  provider.convertMessages
(AgentMessage[])     (Message[])      (provider payload)
   Stop 3 ①            Stop 3 ②         Stop 4
```

## C1 심화 — Tool 카탈로그 등록 파이프라인 (`_refreshToolRegistry`, `agent-session.ts:2238-2326`)

### 4개 입력 → 1개 통합 레지스트리
- [A] Built-in 7개 (`tools/index.ts:156` `createAllToolDefinitions`): read/bash/edit/write/grep/find/ls.
- [B] Extension 등록 (`extensionRunner.getAllRegisteredTools()`).
- [C] SDK custom (`this._customTools`).
- [D] 화이트리스트 필터 (`_allowedToolNames`).

### 단계
1. **권한 게이트** (:2241-2242): `isAllowedTool` 클로저로 화이트리스트 단일 진입점.
2. **Custom 합치기** (:2244-2251): extension 도구 + SDK 도구. SDK는 `<sdk:${name}>` 합성 sourceInfo 부착, 필터 적용.
3. **definitionRegistry 구축** (:2252-2268): built-in을 먼저 넣고 custom으로 **덮어쓰기**(이름 충돌 시 custom 승). `_toolDefinitions`로 저장.
4. **Prompt 메타 추출** (:2270-2285): `promptSnippet` / `promptGuidelines`가 비어있지 않은 도구만 `_toolPromptSnippets` / `_toolPromptGuidelines`에 등록 → B2 노출 게이트의 한 축.
5. **AgentTool 래핑** (:2287-2302): `wrapRegisteredTools`로 실행 컨트랙트 + extension hook(`runner`) 적용. built-in 후 extension으로 또 한 번 덮어쓰기. `_toolRegistry` 저장.
6. **활성 목록 결정** (:2304-2324): `options.activeToolNames` 우선 → 이전 활성 유지 → 화이트리스트 강제 확장 → `includeAllExtensionTools` → 신규 도구 자동 추가.
7. **활성화 + 프롬프트 재빌드** (:2326): `setActiveToolsByName(...)` 한 호출로 `agent.state.tools` + `_baseSystemPrompt` + `agent.state.systemPrompt` 동시 갱신.

### 자료구조 역할 분담

| 자료구조 | 용도 | 갱신 시점 |
|---|---|---|
| `_baseToolDefinitions` | built-in 원본 7개 | 세션 생성 시 1회 |
| `_toolDefinitions` | 메타 + sourceInfo 추적 | `_refreshToolRegistry` |
| `_toolRegistry` | 실행 가능 (wrapped AgentTool) | `_refreshToolRegistry` |
| `_toolPromptSnippets` / `_toolPromptGuidelines` | system prompt 입력 | `_refreshToolRegistry` |
| `agent.state.tools` | LLM 노출 활성 부분집합 | `setActiveToolsByName` |

메타(`_toolDefinitions`)와 실행(`_toolRegistry`) 분리 이유: 프롬프트 조립은 메타만으로 충분, 실행은 hook이 묶인 wrapped 객체 필요.

### 등록 vs 활성 비대칭
- 등록 = "존재하는가" (extension 로드 시 결정).
- 활성 = "지금 turn에 노출되는가" (`setActiveToolsByName` 토글).
plan mode 등에서 write 계열을 등록은 둔 채 비활성으로 토글 가능 → 비용은 system prompt 재빌드만.

### 라이프사이클 정리
- 세션 시작: `_baseToolDefinitions` → extension 로드 → `_refreshToolRegistry` 1회.
- 런타임 변경: extension 등록/해제 / SDK 추가 / 모드 전환(`_allowedToolNames` 변경) → `_refreshToolRegistry` 재호출.
- 도구 토글: `setActiveToolsByName` 직접 (registry는 불변, 활성만 변경).
- turn 시작: `agent.state.tools` → `Context.tools` 무변환 전달.

### Fork 진입점

| 목표 | 위치 |
|---|---|
| 새 built-in 도구 | `tools/index.ts` + 정의 파일 |
| extension 도구 | `~/.pi/extensions/*` 등록 API |
| SDK 임시 도구 | `Agent` 생성 시 `customTools` |
| 정책 제한 | `_allowedToolNames` |
| 기존 도구 교체 | 같은 name으로 extension 재등록 (자동 override) |
| 프롬프트 한 줄 설명 | ToolDefinition.promptSnippet |
| 도구별 가이드라인 | ToolDefinition.promptGuidelines |

## C2 심화 — TypeBox 스키마 (도구 파라미터 정의)

### 한 정의 = 두 산출물
`@sinclair/typebox` (`import { Static, Type } from "typebox"`)는 런타임 객체와 정적 타입을 한 선언에서 동시에 얻게 한다.

예 (`packages/coding-agent/src/core/tools/read.ts:20-26`):
```ts
const readSchema = Type.Object({
  path: Type.String({ description: "..." }),
  offset: Type.Optional(Type.Number({ description: "..." })),
  limit: Type.Optional(Type.Number({ description: "..." })),
});
export type ReadToolInput = Static<typeof readSchema>;
```
- 런타임 `readSchema` ≈ JSON Schema 객체.
- 정적 `ReadToolInput` = `{ path: string; offset?: number; limit?: number }`.

### 시스템 전반 추상 단위 `TSchema`
`Tool<TParameters extends TSchema = TSchema>` (`packages/ai/src/types.ts:247-253`), `AgentTool extends Tool` (`packages/agent/src/types.ts:332`). 도구 파라미터는 모두 TypeBox `TSchema`로 표현된다.

### 변환 없이 provider까지 전달
TypeBox 객체가 즉시 JSON Schema 호환이라, Stop 4의 `provider.convertTools`에서 별도 직렬화 없이 Anthropic `input_schema` / OpenAI `function.parameters`로 사용. **변환 비용 0회**가 결정 요소.

### 옵션 비교

| 옵션 | 정적 타입 | LLM 호환 | 변환 비용 |
|---|---|---|---|
| 손작성 JSON Schema | ✗ | ✅ | 0 |
| Zod | ✅ | 변환 필요 | 매 호출 |
| **TypeBox** | ✅ | ✅ | **0** |

### 검증은 도구별 책임
`AgentTool.prepareArguments?` (`packages/agent/src/types.ts:339`)가 옵션. 강제 검증 없음 — LLM tool_use 인자가 대부분 일치한다는 가정 + 불일치 시 execute가 에러 → LLM 정정.

### description이 곧 LLM 프롬프트
각 `Type.X({ description })`가 그대로 LLM에 전달 → 도구 파라미터 자연어 설명이 LLM 행동을 좌우.

### Fork 진입점
- 새 필드: 해당 `*Schema = Type.Object({...})` 수정
- description 튜닝: `Type.X({ description: "..." })`
- 입력 정규화: ToolDefinition.`prepareArguments`
- 엄격 검증: execute 진입부 `Value.Check(schema, params)`

## C3 심화 — System Prompt 재빌드 트리거

### 함수 책임 구분

| 함수 | 위치 | 책임 |
|---|---|---|
| `_rebuildSystemPrompt(toolNames)` | `agent-session.ts:918` | 옵션 조립 + `buildSystemPrompt` → 문자열. `_baseSystemPromptOptions` 저장만 |
| `setActiveToolsByName(toolNames)` | `agent-session.ts:823` | `agent.state.tools` 설정 + `_rebuildSystemPrompt` + `agent.state.systemPrompt` 설정 |
| `_refreshToolRegistry(opts?)` | `agent-session.ts:2238` | 4 입력 → registries 재구성 + `setActiveToolsByName` 호출 |

트리거 깊이: `_refreshToolRegistry` ⊃ `setActiveToolsByName` ⊃ `_rebuildSystemPrompt`.

### 호출 시점 4종
- **T1** `setActiveToolsByName(toolNames)` (`:836`): 외부 `setActiveTools` API(`:2191`), 모드 변경, `_refreshToolRegistry` 끝(`:2326`).
- **T2** extension 리소스 갱신 직후 (`:2074-2076`): 활성 도구는 그대로, 리소스만 늘어 prompt만 재빌드. `setActiveToolsByName`를 거치지 않는 유일한 비대칭 경로.
- **T3** 세션 초기화/`_buildRuntime` (`:2377`): 기본 활성 = `["read","bash","edit","write"]` (또는 `_baseToolsOverride` 키).
- **T4** extension/SDK 도구 변경 (`runner.refreshTools` = `_refreshToolRegistry`, `:2192`).

### `_rebuildSystemPrompt`의 데이터 의존성
`toolNames`, `_toolRegistry` 키, `_toolPromptSnippets`/`_toolPromptGuidelines`, `ResourceLoader.getSystemPrompt/getAppendSystemPrompt/getSkills/getAgentsFiles`, `_cwd`, 내부 `new Date()`.

### Stale 케이스
- ResourceLoader 파일이 디스크에서 수정 → 트리거 없음 (별도 핫리로드 필요).
- 세션 중 `cwd` 변경 → 자동 재빌드 없음.
- 자정 경과 → 날짜 줄 stale. 도구 토글이 한 번 일어나면 자연스럽게 갱신.

### Prompt caching 영향

| 트리거 | 문자열 변화 | cache |
|---|---|---|
| 같은 도구로 turn 반복 | 동일 | ✅ hit |
| 도구 토글 (`setActiveToolsByName`) | 변경 (Available tools/Guidelines 휴리스틱 줄) | ❌ miss |
| extension 리소스 추가 | contextFiles/skills 변경 | ❌ miss |
| 동일 활성 셋 `_refreshToolRegistry` 재호출 | 동일 (새 객체지만 내용 같음) | ✅ hit (문자열 동등성 기준) |

→ 캐시 적중은 **객체 동일성이 아니라 문자열 토큰 동등성** 기준. 동일 결과 보장되면 새 객체여도 hit.

### 트리거 호출 그래프
```
외부 API/모드 전환/초기화
        │
        ↓
_refreshToolRegistry (T3, T4)
        │
        ↓
setActiveToolsByName (T1, 외부 직접 호출)
        │
        ↓
_rebuildSystemPrompt
        ↑
ResourceLoader.extendResources (T2: short-circuit)
```

### Fork / 디버깅 진입점
- 캐시 안 깨고 가이드라인 갱신: `_toolPromptGuidelines` 변경 후 `setActiveToolsByName(currentActive)` — 결과 동일 시 hit.
- 날짜 stale 해결: turn 시작 시 날짜 비교 → 다르면 `_rebuildSystemPrompt(getActiveToolNames())` 강제.
- ResourceLoader 핫리로드: watcher → `_resourceLoader.reload()` → T2 패턴(`_baseSystemPrompt = _rebuildSystemPrompt(...)`) 재사용.
- 캐시 적중률 검증: Anthropic 응답 `usage.cache_read_input_tokens` (Stop 4 영역).

## 이 단계에서 이해할 수 있는 항목 (요약)

- `Context = { systemPrompt, messages, tools }` 3축 구성과 각 축의 갱신 주기 (안정 vs 매-turn).
- `buildSystemPrompt`의 6개 입력과 `customPrompt` 대체/`appendSystemPrompt` 추가의 경계.
- `ResourceLoader → _rebuildSystemPrompt → buildSystemPrompt`의 3계층 합성 책임 분리.
- `AgentMessage` (다수 role) → `Message` (3 role) 축소 매핑과 `transformContext` extension hook 위치.
- 도구 카탈로그 3-Map 구조(`_toolDefinitions` / `_toolRegistry` / `agent.state.tools`)와 TypeBox 스키마의 역할.
- system prompt 재빌드 트리거(`setActiveToolsByName` 등)와 prompt caching 영향.
- Stop 3과 Stop 4의 경계: `Context` 조립까지가 Stop 3, provider별 변환·HTTP 호출은 Stop 4.

## Open Questions

- [ ] `formatSkillsForPrompt(skills)`는 스킬을 system prompt에 어떻게 포매팅하나? 전체 스킬 본문 vs 메타데이터만?
- [ ] `transformContext`를 활용하는 실제 extension 예시는? 컴팩션 외에 어떤 변환이 일어나나?
- [ ] provider별 `convertMessages()` (anthropic.ts:978, openai-completions.ts:722)는 `Message[]`를 또 한번 변환하는데, 이 과정에서 tool schema는 어떻게 직렬화되나? → Stop 4에서 추적 예정
- [ ] `promptGuidelines`과 `promptSnippet`은 extension이 도구 등록 시 지정할 수 있나? ToolDefinition 인터페이스 확인 필요

## Graph Save

```bash
graphify save-result \
  --question "How is the LLM request context (system prompt + tools + messages) assembled before each call?" \
  --answer "Three-axis assembly in streamAssistantResponse (agent-loop.ts:269): (1) systemPrompt from _rebuildSystemPrompt which composes ResourceLoader outputs (CLAUDE.md, skills, contextFiles) with tool snippets/guidelines via buildSystemPrompt(); (2) messages from transformContext (extension hook) then convertToLlm (AgentMessage→Message role mapping); (3) tools from agent.state.tools (AgentTool[] set by _refreshToolRegistry). Tool schemas use TypeBox (TSchema), which produces JSON Schema-compatible objects at runtime. System prompt is stable across turns; messages are rebuilt each turn." \
  --type query \
  --nodes buildSystemPrompt _rebuildSystemPrompt streamAssistantResponse convertToLlm _refreshToolRegistry
```
