# 확장 vs 포크 경계 — Pi 변형 가능성 평가

> 학습 원칙: 모든 진술은 코드/이슈 직접 검증. `path:line` 인용 필수.

## Question

Pi의 어떤 동작은 확장(`~/.pi/agent/extensions/`)으로 바꿀 수 있고, 어떤 동작은 포크가 필요한가?
"self extensible"이라는 마케팅 문구는 어느 의미에서 정확한가?

## 검증된 사실

### 1. 마케팅 문구 정확도

원문: `README.md:21` "This is the home of the pi agent harness project including our **self extensible** coding agent."
정의 문장: `packages/coding-agent/README.md:20` "Adapt pi to your workflows... **without having to fork and modify pi internals**. Extend it with TypeScript Extensions, Skills, Prompt Templates, and Themes."

| 해석 | 평가 |
|---|---|
| (A) "포크 없이 확장 가능" | **정확** — 코드가 받쳐줌 (아래 §2) |
| (B) "에이전트가 자기 자신을 확장/진화" | **과장** — 자율 학습 루프 코어에 없음 (`grep "lesson\|learning"` 0건) |

저자 의도는 (A). `:20` 문맥("without having to fork")이 disambiguate.

### 2. 확장 가능 표면 (검증, 8유형)

`.moai/project/codemaps/extension-points.md` 와 `packages/coding-agent/src/core/extensions/types.ts` 검증:

| # | 유형 | 핵심 API | 위치 |
|---|---|---|---|
| 1 | Lifecycle Hooks | `pi.on(event, handler)` (30+ 이벤트) | `types.ts:600-972, :1126` |
| 2 | Tool Override | `pi.registerTool({ name: "bash", ... })` | `types.ts:1133` |
| 3 | Custom Tools | `pi.registerTool<P, D, S>({ ... })` | `types.ts:1133` |
| 4 | Custom Providers | `pi.registerProvider("name", { ... })` | `types.ts:1292` |
| 5 | UI Replacement | `ctx.ui.setHeader/Footer/setEditorComponent/setWidget` | `types.ts:163-220` |
| 6 | Resource Discovery | `pi.on("resources_discover", ...)` → skill/prompt/theme paths | `types.ts:494-506` |
| 7 | Custom Messages | `registerMessageRenderer` + `sendMessage({customType})` | `types.ts:1051-1055, 194-197` |
| 8 | Subagent | `pi.exec("pi", ["-p", "--agent", file, task])` 으로 별도 프로세스 | `examples/extensions/subagent/index.ts` |

`packages/coding-agent/examples/extensions/` 50+ 예제로 패턴 증명.

### 3. 자체 수정 메커니즘 (verified)

| 항목 | 가능 여부 | 근거 |
|---|---|---|
| 에이전트가 자기 확장 파일을 `write` 툴로 작성 | YES (기본값) | `tools/edit.ts`, `write.ts`에 경로 차단 grep 0건. 차단은 확장(`examples/extensions/protected-paths.ts:11`)으로만 |
| 수정 후 즉시 반영 | YES | `types.ts:363` `ctx.reload(): Promise<void>`, runner.ts:664 wiring |
| 런타임 스킬/프롬프트/테마 주입 | YES | `examples/extensions/dynamic-resources/index.ts:7-13` `resources_discover` reason: `"startup"` 또는 `"reload"` |
| Provider 즉시 적용 | YES | `types.ts:1251` "registerProvider 호출은 /reload 없이도 즉시 적용" 주석 |

### 4. 자율 학습 루프 부재 (검증)

- `grep -rn "lesson\|learning" packages/coding-agent/src/` → 매치 0건 (`memory` 매치는 모두 "in-memory" RAM 의미)
- 50+ examples 중 자기 진화 패턴 예제 0건
- 모든 예제는 수동 정의 (`pirate.ts` 시스템 프롬프트 변형, `git-checkpoint.ts` turn 마다 stash 등)

→ 코어는 **메커니즘만 풍부, 정책(언제·무엇을 학습할지)은 사용자/확장 작성자에게 위임**.

### 5. 단일 진입점이 확장을 깨끗하게 함

`session.prompt(text: string, opts?)` 가 모든 입력의 수렴점:
- 일반 입력: `interactive-mode.ts:2587/3338`
- 스트리밍 중: `:2599` `streamingBehavior:"steer"`
- Alt+Enter: `:3350` `streamingBehavior:"followUp"`
- PrintMode: `print-mode.ts:121, 125`

→ 음성/webhook/IPC 입력은 확장에서 `session.prompt(text)` 직접 호출하면 끝.

### 6. 확장으로 가능 vs 포크 필요 표 (검증된 경계)

| 하고 싶은 일 | 손대야 할 지점 | 포크 필요? |
|---|---|---|
| 키보드 외 입력 소스 추가 | `session.prompt(text, ...)` 직접 호출 | **불필요** — extension에서 |
| 입력 전 변환/필터링 | `pi.on("input", ...)` (`types.ts:1126`) | 불필요 |
| 키바인딩 변경 | `~/.pi/agent/keybindings.json` (`coding-agent/src/core/keybindings.ts:349`) | 불필요 |
| 새 슬래시 커맨드 | `pi.registerCommand(name, options)` (`types.ts:1142`) | 불필요 |
| Editor 교체 (vim 등) | `setEditorComponent` + `CustomEditor` | 불필요 |
| 새 모드 추가 (interactive/print 외) | `main.ts:98-105` `resolveAppMode` 분기 | **포크 필요** |
| TUI 자체 교체 | `tui.ts` 전체 | **포크 필요** |
| 세션 저장 형식 변경 | `SessionManager` 내부 (read-only API만 ext 공개) | **포크 필요** |
| 출력 영역 키보드 인터랙티브화 | `chatContainer`(Container)를 Focusable로 | **포크 필요** (D 영역 참조) |

## 분석 — 설계의 함의

- **확장 첫 옵션 원칙**: 코어가 좁고, 확장 표면이 넓음. `CONTRIBUTING.md:62` "pi's core is minimal. If your feature does not belong in the core, it should be an extension." 명시.
- **확장은 코드, 설정 아님**: TypeScript 파일을 jiti로 직접 로드 (`loader.ts:356-368`). 자유도 매우 높음, 단 디버깅·격리도 사용자 책임.
- **확장이 LLM에게 노출됨**: 에이전트가 자기 확장 디렉터리에 쓸 수 있음 → 자율 진화의 메커니즘은 갖췄으나 정책은 비워둠.

## Open Questions

- [ ] `pi.on("input")`이 per-keystroke 가 아니라 per-submit인 이유? 다른 hook이 per-keystroke 인터셉트 가능한가? (vi 영역 연결)
- [ ] 확장 합성(여러 확장이 같은 hook 등록)의 우선순위/머지 규칙? (`#3935` 미해결 영역)
- [ ] `pi.exec("pi", [...])` 으로 sub-pi 프로세스 띄우는 비용은? (성능 영역 연결)
- [ ] `package.json#pi` 매니페스트로 npm 배포된 확장(`pi-vim` 등)의 신뢰 모델? (보안 영역 미탐사)

## 다음 검증 후보

1. `loader.ts:575-621` `discoverAndLoadExtensions()` 정확한 로드 순서
2. `loader.ts:44-61` `VIRTUAL_MODULES` (확장에서 import 가능한 번들 패키지 목록)
3. 확장 hook 충돌 시 실행 순서 — runner.ts 안 어디

## Cross-References

- 단일 진입점 흐름 → `phase-b-flow/stop-01-cli-input.md`
- 한글 사용자가 만나는 확장 회피책 → `korean-ime-friction.md` §회피
- vi 확장 작성 가능성 → `vi-customization-paths.md`
- 출력 영역 인터랙티브화의 포크 필요성 → `io-boundary-model.md`
- "확장으로 자율 학습 만들 수 있다"의 부담 → `performance-risks.md`
