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
