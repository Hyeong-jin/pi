# Pi Extension Points — How to Customize Pi

Pi의 핵심 차별점: 포크 없이 동작을 커스터마이징할 수 있는 깊은 확장 표면. 포크 결정의 핵심 참조.

**소스 공동체(Community):**
- Community 29 (`api_extension_api`, `api_extension_context`, `concept_custom_tool`, `concept_session_lifecycle`, etc.) — ExtensionAPI + 확장 예제 카탈로그
- Community 7 — auth-storage, model-registry, tree-selector 관련 테스트 (확장 시스템의 주변 인프라)

---

## Extension Types

`packages/coding-agent/docs/extensions.md`와 `types.ts`에서 확인된 8가지 확장 유형.

### 1. Lifecycle Hooks (이벤트 구독)

`pi.on(event, handler)` API로 에이전트 라이프사이클의 모든 단계에 개입한다.

```typescript
// types.ts:1089 — ExtensionAPI.on() 오버로드 목록
pi.on("before_agent_start", handler);  // 시스템 프롬프트 교체, 메시지 주입
pi.on("tool_call", handler);           // 툴 실행 차단/수정 (cancellable)
pi.on("tool_result", handler);         // 툴 결과 수정 (middleware chain)
pi.on("context", handler);             // LLM 호출 직전 메시지 편집
pi.on("session_start", handler);       // 세션 시작/리로드/재개 감지
pi.on("session_shutdown", handler);    // 정리 로직
pi.on("resources_discover", handler);  // 스킬/프롬프트/테마 경로 주입
pi.on("input", handler);               // 사용자 입력 변환 또는 가로채기
```

전체 이벤트 목록은 하단 [라이프사이클 훅 카탈로그](#lifecycle-hooks-catalog) 참조.

### 2. Tool Override (내장 툴 재등록)

기존 내장 툴을 같은 이름으로 재등록하면 오버라이드된다.

```typescript
// types.ts:1133 — registerTool 시그니처
pi.registerTool({
  name: "bash",   // 내장 툴 이름과 동일하면 override
  ...
});
```

오버라이드 가능한 내장 툴: `read`, `bash`, `edit`, `write`, `grep`, `find`, `ls`.
렌더링은 독립적으로 상속: `renderCall`/`renderResult` 생략 시 내장 렌더러 사용.

참조: `examples/extensions/tool-override.ts` (read에 로깅/접근 제어 추가)

### 3. Custom Tools (신규 툴 등록)

LLM이 호출 가능한 새로운 툴을 등록한다.

```typescript
// types.ts:1133
pi.registerTool<TParams, TDetails, TState>({
  name: "my_tool",
  label: "My Tool",
  description: "LLM에 보이는 설명",
  promptSnippet: "Available tools 섹션에 표시할 한 줄 설명",
  promptGuidelines: ["my_tool 사용 가이드라인 (도구 이름 반드시 명시)"],
  parameters: Type.Object({ ... }),   // TypeBox 스키마
  prepareArguments(args) { ... },     // 선택적 호환성 shim (스키마 검증 전 실행)
  executionMode: "sequential" | "parallel",
  async execute(toolCallId, params, signal, onUpdate, ctx) {
    return { content: [...], details: {...}, terminate?: true };
  },
  renderCall(args, theme, context) { ... },
  renderResult(result, options, theme, context) { ... },
});
```

파일 변이 툴은 `withFileMutationQueue(absolutePath, fn)` 사용 필수 (병렬 실행 시 충돌 방지).

### 4. Custom Providers (새 LLM 공급자 등록)

새 LLM 엔드포인트 또는 프록시를 등록한다.

```typescript
// types.ts:1292 — registerProvider 시그니처
pi.registerProvider("my-proxy", {
  name: "My Proxy",
  baseUrl: "https://proxy.example.com",
  apiKey: "PROXY_API_KEY",            // 환경 변수명 또는 리터럴
  api: "anthropic-messages",          // or "openai-completions" | "openai-responses"
  models: [{ id, name, reasoning, input, cost, contextWindow, maxTokens }],
  oauth: {                            // /login 지원 시 선택적
    name, login, refreshToken, getApiKey, modifyModels?
  },
  streamSimple: (model, context, options) => stream,  // 비표준 API용 커스텀 스트리밍
  headers: { "X-Custom": "value" },
  authHeader: true,                   // Authorization: Bearer 자동 추가
});
```

팩토리 함수 실행 중 호출은 큐잉되어 runner 초기화 후 적용.
이후(커맨드 핸들러 등)의 호출은 즉시 적용 (`/reload` 불필요).

### 5. UI Replacement (UI 교체)

TUI 헤더, 푸터, 에디터 컴포넌트를 교체하거나 위젯을 추가한다.

```typescript
// types.ts:183 — ExtensionUIContext 메서드들
ctx.ui.setHeader(factory);         // 헤더 교체 (시작 화면 위)
ctx.ui.setFooter(factory);         // 푸터 교체 (완전 대체)
ctx.ui.setEditorComponent(factory); // 에디터 교체 (vim 모드 등)
ctx.ui.setWidget("key", content, { placement: "aboveEditor" | "belowEditor" });
ctx.ui.setStatus("key", "text");   // 상태바 텍스트
ctx.ui.setWorkingIndicator({ frames, intervalMs }); // 스트리밍 인디케이터
ctx.ui.setWorkingMessage("msg");   // 스트리밍 작업 메시지
ctx.ui.addAutocompleteProvider(factory); // 자동완성 스택 추가
ctx.ui.custom<T>(factory, { overlay?, overlayOptions?, onHandle? }); // 커스텀 컴포넌트
```

에디터 커스텀은 `CustomEditor` 클래스를 상속하고 `super.handleInput(data)` 위임 필요.

### 6. Resource Discovery (런타임 스킬/프롬프트/테마 주입)

```typescript
// types.ts:494-506
pi.on("resources_discover", async (event, _ctx) => {
  // event.cwd, event.reason: "startup" | "reload"
  return {
    skillPaths: ["/path/to/skills"],
    promptPaths: ["/path/to/prompts"],
    themePaths: ["/path/to/themes"],
  };
});
```

session_start 이후, 확장이 추가 스킬/프롬프트/테마 경로를 제공할 수 있다.
참조: `examples/extensions/dynamic-resources/`

### 7. Custom Messages (커스텀 메시지 렌더러)

```typescript
// types.ts:1051-1055 — MessageRenderer 타입
pi.registerMessageRenderer("my-type", (message, options, theme) => {
  return new Text(theme.fg("accent", message.content), 0, 0);
});

// 메시지 전송
pi.sendMessage({
  customType: "my-type",
  content: "텍스트",
  display: true,
  details: { ... },
});
```

TypeScript 선언 병합으로 `CustomMessage<T>` 타입 확장 가능.

### 8. Subagent (Pi 서브프로세스 에이전트)

Pi 프로세스를 스폰하여 격리된 컨텍스트 윈도우로 작업을 위임한다.

```typescript
// examples/extensions/subagent/index.ts
pi.registerTool({
  name: "subagent",
  async execute(toolCallId, params, signal, onUpdate, ctx) {
    // pi exec을 통해 별도 pi 프로세스 실행
    const result = await pi.exec("pi", ["-p", "--agent", agentFile, task], { signal });
    return { content: [{ type: "text", text: result.stdout }], details: {} };
  }
});
```

에이전트 정의: YAML 프론트매터가 있는 마크다운 파일 (`name`, `description`, `tools`, `model`).
위치: `~/.pi/agent/agents/*.md` (사용자), `.pi/agents/*.md` (프로젝트).

---

## ExtensionAPI Surface

`packages/coding-agent/src/core/extensions/types.ts:1084` — `ExtensionAPI` 인터페이스 전체.

```typescript
interface ExtensionAPI {
  // 이벤트 구독
  on(event: EventName, handler: ExtensionHandler<Event, Result>): void;

  // 툴 등록
  registerTool<TParams, TDetails, TState>(tool: ToolDefinition<TParams, TDetails, TState>): void;

  // 커맨드/단축키/플래그 등록
  registerCommand(name: string, options: CommandOptions): void;
  registerShortcut(shortcut: KeyId, options: ShortcutOptions): void;
  registerFlag(name: string, options: FlagOptions): void;
  getFlag(name: string): boolean | string | undefined;

  // 메시지 렌더러
  registerMessageRenderer<T>(customType: string, renderer: MessageRenderer<T>): void;

  // 액션
  sendMessage<T>(message: CustomMessageSpec<T>, options?: DeliveryOptions): void;
  sendUserMessage(content: string | Content[], options?: DeliveryOptions): void;
  appendEntry<T>(customType: string, data?: T): void;

  // 세션 메타데이터
  setSessionName(name: string): void;
  getSessionName(): string | undefined;
  setLabel(entryId: string, label: string | undefined): void;

  // 실행
  exec(command: string, args: string[], options?: ExecOptions): Promise<ExecResult>;

  // 툴 관리
  getActiveTools(): string[];
  getAllTools(): ToolInfo[];
  setActiveTools(toolNames: string[]): void;
  getCommands(): SlashCommandInfo[];

  // 모델/씽킹
  setModel(model: Model<any>): Promise<boolean>;
  getThinkingLevel(): ThinkingLevel;
  setThinkingLevel(level: ThinkingLevel): void;

  // 공급자 등록
  registerProvider(name: string, config: ProviderConfig): void;
  unregisterProvider(name: string): void;

  // 확장간 통신
  events: EventBus;
}
```

---

## ExtensionContext (핸들러에 전달)

`packages/coding-agent/src/core/extensions/types.ts:298` — `ExtensionContext` 인터페이스.

```typescript
interface ExtensionContext {
  ui: ExtensionUIContext;           // UI 메서드 (select, confirm, notify, setHeader, ...)
  hasUI: boolean;                   // print/RPC 모드에서 false
  cwd: string;                      // 현재 작업 디렉토리
  sessionManager: ReadonlySessionManager;
  modelRegistry: ModelRegistry;
  model: Model<any> | undefined;
  isIdle(): boolean;
  signal: AbortSignal | undefined;  // 스트리밍 중에만 정의
  abort(): void;
  hasPendingMessages(): boolean;
  shutdown(): void;
  getContextUsage(): ContextUsage | undefined;
  compact(options?: CompactOptions): void;
  getSystemPrompt(): string;
}
```

커맨드 핸들러는 `ExtensionCommandContext`를 받으며 추가 세션 제어 메서드 포함:
`waitForIdle()`, `newSession()`, `fork()`, `navigateTree()`, `switchSession()`, `reload()`.

---

## Lifecycle Hooks Catalog

`packages/coding-agent/src/core/extensions/types.ts:600-972` — 이벤트 유니온 타입.

| 이벤트 | 발화 시점 | 취소 가능 | 결과 타입 | 일반적 용도 |
|--------|-----------|-----------|-----------|------------|
| `resources_discover` | session_start 이후 | — | `ResourcesDiscoverResult` | 스킬/프롬프트/테마 경로 주입 |
| `session_start` | 세션 시작/리로드/재개 | — | void | 상태 초기화, UI 설정 |
| `session_before_switch` | /new, /resume 전 | Yes (`cancel: true`) | `SessionBeforeSwitchResult` | 전환 확인 |
| `session_before_fork` | /fork, /clone 전 | Yes | `SessionBeforeForkResult` | 포크 확인 |
| `session_before_compact` | 컴팩션 전 | Yes | `SessionBeforeCompactResult` | 커스텀 컴팩션 |
| `session_compact` | 컴팩션 완료 후 | — | void | 알림 |
| `session_before_tree` | /tree 탐색 전 | Yes | `SessionBeforeTreeResult` | 트리 탐색 제어 |
| `session_tree` | /tree 탐색 후 | — | void | 상태 업데이트 |
| `session_shutdown` | 런타임 종료 전 | — | void | 정리, 저장 |
| `before_agent_start` | 사용자 프롬프트 제출 후, 에이전트 루프 전 | — | `BeforeAgentStartEventResult` | 시스템 프롬프트 수정, 메시지 주입 |
| `agent_start` | 에이전트 루프 시작 | — | void | 메트릭 시작 |
| `agent_end` | 에이전트 루프 종료 | — | void | 메트릭 수집 |
| `turn_start` | 각 턴 시작 | — | void | 턴 카운터, 체크포인트 |
| `turn_end` | 각 턴 종료 | — | void | 요약 |
| `context` | 각 LLM 호출 전 | — | `ContextEventResult` | 메시지 필터링/수정 |
| `before_provider_request` | HTTP 요청 직전 | — | `unknown` (페이로드 교체) | 페이로드 디버깅, 온도 수정 |
| `after_provider_response` | HTTP 응답 수신 후, 스트림 소비 전 | — | void | 헤더 검사 (429 감지 등) |
| `message_start` | 메시지 시작 | — | void | 타이밍 |
| `message_update` | 어시스턴트 스트리밍 토큰 | — | void | 실시간 처리 |
| `message_end` | 메시지 완료 | — | `MessageEndEventResult` | 메시지 교체 (같은 role 유지) |
| `tool_execution_start` | 툴 실행 시작 | — | void | 감사 로깅 |
| `tool_execution_update` | 툴 실행 중 업데이트 | — | void | 진행 상황 표시 |
| `tool_execution_end` | 툴 실행 완료 | — | void | 완료 통보 |
| `tool_call` | 툴 실행 전 | Yes (`block: true`) | `ToolCallEventResult` | 권한 게이트, 인수 변이 |
| `tool_result` | 툴 실행 후 | — | `ToolResultEventResult` | 결과 수정 (middleware 체인) |
| `model_select` | 모델 변경 | — | void | UI 업데이트 |
| `thinking_level_select` | 씽킹 레벨 변경 | — | void | 상태 표시 |
| `user_bash` | 사용자 !명령 실행 | — | `UserBashEventResult` | SSH 리다이렉트, 래핑 |
| `input` | 사용자 입력 수신 (확장 커맨드 확인 후) | Yes (`handled`) | `InputEventResult` | 입력 변환, 가로채기 |

**취소 가능 이벤트 상세:**
- `session_before_*`: `{ cancel: true }` 반환
- `tool_call`: `{ block: true, reason?: string }` 반환
- `input`: `{ action: "handled" }` 반환 (에이전트 완전 우회)

**`tool_call` 특수 동작:**
- `event.input`은 뮤터블 — 인플레이스 변이로 실행 전 인수 패치
- 후속 `tool_call` 핸들러는 이전 핸들러의 변이를 반영
- 검증 없이 통과 (책임은 확장 작성자)

---

## Extension Discovery & Loading

`packages/coding-agent/src/core/extensions/loader.ts:575-621` — `discoverAndLoadExtensions()`.

### 자동 탐색 경로

| 경로 | 범위 |
|------|------|
| `~/.pi/agent/extensions/*.ts` | 전역 (모든 프로젝트) |
| `~/.pi/agent/extensions/*/index.ts` | 전역 (서브디렉토리) |
| `.pi/extensions/*.ts` | 프로젝트 로컬 |
| `.pi/extensions/*/index.ts` | 프로젝트 로컬 (서브디렉토리) |

### package.json 매니페스트

`loader.ts:463-481` — `PiManifest` 인터페이스.

```json
{
  "pi": {
    "extensions": ["./src/index.ts"],
    "themes": [...],
    "skills": [...],
    "prompts": [...]
  }
}
```

### 로딩 메커니즘

`loader.ts:356-368` — `loadExtensionModule()`.

- **jiti** 사용: TypeScript 컴파일 없이 로드
- **Bun 바이너리**: `virtualModules`로 번들 패키지 제공
- **Node.js/개발 모드**: `alias`로 node_modules 해석

### 번들 제공 패키지 (확장에서 import 가능)

`loader.ts:44-61` — `VIRTUAL_MODULES`.

```
@earendil-works/pi-coding-agent  (또는 @mariozechner/pi-coding-agent)
@earendil-works/pi-agent-core
@earendil-works/pi-tui
@earendil-works/pi-ai
@earendil-works/pi-ai/oauth
typebox / @sinclair/typebox
typebox/compile
typebox/value
```

npm 의존성도 사용 가능 — 확장 디렉토리에 `package.json` + `npm install`.

---

## Example Extensions Catalog

`packages/coding-agent/examples/extensions/` — 전체 목록.

### UI 커스터마이징

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `custom-header.ts` | TUI 헤더 교체 (시작 화면) | `ctx.ui.setHeader()` |
| `custom-footer.ts` | 풋터 완전 교체 (git 브랜치 + 토큰 통계) | `ctx.ui.setFooter()` |
| `border-status-editor.ts` | 에디터 테두리 스타일 변경 | `setEditorComponent` |
| `minimal-mode.ts` | TUI를 최소한으로 제거 (접힌 상태에서 출력 숨김) | `registerTool`, `renderResult` |
| `modal-editor.ts` | Vim 스타일 모달 에디터 | `ctx.ui.setEditorComponent()`, `CustomEditor` |
| `rainbow-editor.ts` | 무지개 텍스트 애니메이션 에디터 | `setEditorComponent` |
| `widget-placement.ts` | 에디터 위/아래 위젯 표시 | `ctx.ui.setWidget()` |
| `status-line.ts` | 풋터 상태 표시기 (턴 진행 상황) | `ctx.ui.setStatus()` |
| `working-indicator.ts` | 스트리밍 중 작업 인디케이터 커스터마이징 | `ctx.ui.setWorkingIndicator()` |
| `hidden-thinking-label.ts` | 숨겨진 씽킹 블록 레이블 커스터마이징 | `ctx.ui.setHiddenThinkingLabel()` |
| `overlay-test.ts` | 오버레이 컴포지팅 테스트 | `ctx.ui.custom()` with overlay |
| `overlay-qa-tests.ts` | 오버레이 QA 테스트 (앵커, 마진, 스태킹) | `ctx.ui.custom()`, 전체 overlay 옵션 |
| `doom-overlay/` | DOOM 게임을 35FPS 오버레이로 실행 | `ctx.ui.custom()` with overlay |

### 툴 확장

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `tool-override.ts` | 내장 `read` 툴 교체 (로깅/접근 제어 추가) | `registerTool` (동일 이름) |
| `truncated-tool.ts` | ripgrep 래핑 + 출력 트런케이션 (50KB/2000줄) | `registerTool`, `truncateHead` |
| `inline-bash.ts` | 프롬프트의 `!{command}` 패턴 확장 | `on("input")` |
| `dynamic-tools.ts` | 런타임 툴 등록, promptSnippet + promptGuidelines | `registerTool`, `registerCommand` |
| `structured-output.ts` | `terminate: true`로 에이전트 루프 종료 | `registerTool` |
| `built-in-tool-renderer.ts` | 내장 툴 렌더링 커스터마이징 (동작은 유지) | `renderCall`, `renderResult` |
| `tools.ts` | `/tools` 커맨드로 툴 활성화/비활성화 UI | `registerCommand`, `setActiveTools` |
| `bash-spawn-hook.ts` | 실행 전 bash 명령, cwd, env 조정 | `createBashTool`, `spawnHook` |
| `ssh.ts` | 원격 머신에 모든 툴 위임 (SSH) | `registerFlag`, `on("user_bash")`, tool operations |
| `interactive-shell.ts` | 지속적인 쉘 세션 (vim, htop 등) | `on("user_bash")` |

### 라이프사이클 / 안전

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `permission-gate.ts` | 위험한 bash 명령 전 확인 요청 | `on("tool_call")`, `ctx.ui.confirm()` |
| `confirm-destructive.ts` | 세션 변경 전 확인 (clear, switch, fork) | `on("session_before_switch")`, `on("session_before_fork")` |
| `dirty-repo-guard.ts` | 커밋되지 않은 변경 시 세션 변경 차단 | `on("session_before_*")`, `exec` |
| `protected-paths.ts` | 특정 경로 쓰기 차단 (.env, .git/, node_modules/) | `on("tool_call")` |
| `sandbox/` | OS 레벨 샌드박스 (macOS sandbox-exec, Linux bubblewrap) | 툴 오퍼레이션 교체 |
| `git-checkpoint.ts` | 각 턴에 git stash 체크포인트 생성 | `on("turn_start")`, `exec` |
| `auto-commit-on-exit.ts` | 종료 시 자동 커밋 | `on("session_shutdown")`, `exec` |

### 공급자 (Provider)

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `custom-provider-anthropic/` | OAuth + 커스텀 스트리밍이 있는 Anthropic 프록시 | `registerProvider` |
| `custom-provider-gitlab-duo/` | GitLab Duo 통합 (pi-ai 내장 스트리밍 활용) | `registerProvider` with OAuth |

### 서브에이전트

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `subagent/` | 전문화된 서브에이전트로 작업 위임 (격리된 컨텍스트) | `registerTool`, `exec` |

에이전트 역할: `scout` (빠른 정찰, Haiku), `planner` (구현 계획), `reviewer` (코드 리뷰), `worker` (범용).

워크플로우 프리셋: `/implement`, `/scout-and-plan`, `/implement-and-review`.

### 게임/재미

| 예제 | 설명 |
|------|------|
| `snake.ts` | Snake 게임 (커스텀 UI + 세션 지속성) |
| `space-invaders.ts` | Space Invaders 게임 |
| `doom-overlay/` | DOOM 오버레이 (실시간 게임 렌더링의 개념 증명) |
| `tic-tac-toe.ts` | 에이전트 vs 플레이어 틱택토 |

### 시스템 통합

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `mac-system-theme.ts` | macOS 다크/라이트 모드에 pi 테마 동기화 | `setTheme`, `exec` |
| `notify.ts` | 에이전트 완료 시 데스크탑 알림 (OSC 777) | `ui.notify` |
| `titlebar-spinner.ts` | 에이전트 작업 중 터미널 타이틀 스피너 | 터미널 타이틀 제어 |
| `file-trigger.ts` | 트리거 파일 감시, 내용을 대화에 주입 | `sendMessage` |
| `github-issue-autocomplete.ts` | `#1234` 이슈 자동완성 (gh issue list 사전 로드) | `addAutocompleteProvider` |

### 세션/컴팩션

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `custom-compaction.ts` | 커스텀 컴팩션 요약 | `on("session_before_compact")` |
| `trigger-compact.ts` | 컨텍스트 사용량 초과 시 수동 컴팩션 | `compact()` |
| `session-name.ts` | 세션 이름 지정 (세션 선택기에 표시) | `setSessionName` |
| `bookmark.ts` | /tree 탐색용 항목 북마크 | `setLabel` |
| `handoff.ts` | 컨텍스트를 새 포커스 세션으로 전달 | `registerCommand`, `ctx.newSession()` |
| `plan-mode/` | 읽기 전용 탐색 모드 (단계 추적 포함) | 모든 이벤트 유형 |

### 시스템 프롬프트 / 메시지

| 예제 | 설명 | 핵심 API |
|------|------|----------|
| `pirate.ts` | `before_agent_start`로 시스템 프롬프트 동적 수정 | `on("before_agent_start")` |
| `claude-rules.ts` | `.claude/rules/` 폴더 스캔 후 시스템 프롬프트에 규칙 나열 | `on("session_start")`, `on("before_agent_start")` |
| `prompt-customizer.ts` | `systemPromptOptions`로 컨텍스트 인식 툴 가이던스 추가 | `on("before_agent_start")`, `BuildSystemPromptOptions` |
| `message-renderer.ts` | `registerMessageRenderer`로 커스텀 메시지 렌더링 | `registerMessageRenderer`, `sendMessage` |
| `event-bus.ts` | `pi.events`로 확장간 통신 | `pi.events` |

---

## Skill System (확장과 별개)

Skills는 YAML 프론트매터가 있는 `SKILL.md` 파일로, 검증 및 로드된다.

### 스킬 로케이션

```
~/.pi/agent/skills/          # 전역
.pi/skills/                  # 프로젝트 로컬
resources_discover 이벤트    # 확장이 런타임에 주입
```

### 스킬 프론트매터 스키마

```yaml
---
name: my-skill               # 소문자 하이픈, 최대 64자 (필수)
description: "기능 설명"      # 항상 컨텍스트에 로드 (필수)
disable-model-invocation: true  # true시 커맨드 전용 (Claude 자동 호출 없음)
---
```

스킬은 이름으로 호출; 설명은 항상 컨텍스트에 있음 (progressive disclosure).
`disable-model-invocation: true` 설정 시 `/skill-name`으로만 호출 가능.

---

## Fork-Decision Implications

Pi의 확장 표면을 기반으로 포크 여부를 결정할 때 고려할 영역:

### 확장으로 충분한 것 (포크 불필요)
- 툴 오버라이드: 내장 툴을 동일 이름으로 재등록
- 공급자 추가: `registerProvider`로 새 LLM 엔드포인트
- UI 교체: `setHeader`, `setFooter`, `setEditorComponent`
- 시스템 프롬프트 수정: `before_agent_start` 핸들러
- 커스텀 툴: `registerTool`로 새 LLM 호출 가능 기능
- 권한 게이트: `tool_call` 핸들러로 차단
- 서브에이전트: `exec`으로 pi 프로세스 스폰
- 리소스 주입: `resources_discover`로 스킬/프롬프트/테마

### 포크가 필요할 수 있는 것
- **기본 샌드박스 강화**: `sandbox/` 예제는 OS 레벨이지만, 기본값 변경은 코어 수정 필요
- **세션 저장 형식 변경**: SessionManager API는 읽기 전용; 스토리지 형식 변경은 포크 필요
- **내장 툴 UI 완전 재설계**: 렌더링은 오버라이드 가능하지만 일부 세부 동작은 코어에 연결
- **LLM 호출 흐름 근본 변경**: `context`, `before_provider_request`로 조정 가능하지만 완전 교체는 포크 필요
- **새 운영 모드 추가**: interactive/rpc/print/json 이외의 모드

### 이미 확장 가능한 것 (Claude Code 비교)
- Pi는 이미 `resources_discover`로 런타임 스킬 주입 지원 → agentskills.io 스펙과 유사
- Pi의 `subagent/` 예제는 서브에이전트 시스템을 구현 → 코어로 승격 고려 가능
- 확장으로 더 타이트한 샌드박스 기본값 설정 가능

---

## Cross-References

- 아키텍처 개요: `overview.md`
- 스킬 시스템 상세: `skill-system.md`
- 공급자 확장: `provider-routing.md`
- 소스: `packages/coding-agent/src/core/extensions/types.ts` (1568줄)
- 소스: `packages/coding-agent/src/core/extensions/loader.ts` (622줄)
- 소스: `packages/coding-agent/src/core/extensions/runner.ts` (1069줄)
- 공식 문서: `packages/coding-agent/docs/extensions.md`
- 예제: `packages/coding-agent/examples/extensions/`
