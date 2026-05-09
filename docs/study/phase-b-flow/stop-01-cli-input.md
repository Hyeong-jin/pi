# Stop 1 — CLI Input → Agent Message

> 학습 원칙: 모든 진술은 코드/이슈/문서 직접 검증. 추론·기억으로 적지 않는다. 인용은 `path:line` 형식.

## Question

키보드 한 글자가 어디서 캡처되어, 어떤 TS 타입을 거쳐 agent 레이어에 도달하는가?
TUI 모드(`InteractiveMode`)와 직접 CLI 호출(`PrintMode`)의 입력 경로는 어떻게 다른가?

세부 답해야 할 것:
- (a) 키보드 입력이 처음 캡처되는 위치 (`path:line`)
- (b) 입력을 agent 레이어로 운반하는 TS 타입
- (c) 두 모드의 분기 기준과 공통점/차이점

## Files Read

- `packages/tui/src/terminal.ts` — `start()`(91-101), `setupStdinBuffer()`(135-163)
- `packages/tui/src/tui.ts` — `start()`(441-446), `handleInput()`(544, 589-594), `Component` 인터페이스(50, 74-77)
- `packages/tui/src/components/editor.ts` — `handleInput()`(534), 키바인딩 매칭(727, 747), `submitValue()`(1188-1201), `onSubmit` 시그니처(284)
- `packages/coding-agent/src/modes/interactive/interactive-mode.ts` — `defaultEditor.onSubmit` 등록(2436), `session.prompt()` 호출(2587/2599/3338/3350)
- `packages/coding-agent/src/main.ts` — `resolveAppMode()`(98-105), `readPipedStdin()`(51-69), TTY 분기(105, 687)
- `packages/coding-agent/src/modes/print-mode.ts` — `runPrintMode()`(32), `session.prompt()` 호출(121, 125)

## Findings — 1. Mechanism

### 4단계 흐름 (검증)

```
① stdin 캡처
   terminal.ts:91-101 start(onInput, onResize)
   - process.stdin.setRawMode(true) + setEncoding("utf8") + resume()
   - bracketed paste enable: terminal.ts:104  process.stdout.write("\x1b[?2004h")
   ↓
② StdinBuffer로 escape sequence 단위 분할
   terminal.ts:135-163 setupStdinBuffer()
   - Kitty 프로토콜 응답(\x1b[?<flags>u)은 가로채서 forward 안 함 (142-158)
   - paste 마커 재포장 후 forward (166-169)
   - inputHandler(sequence: string) 호출 (160)
   ↓
③ TUI dispatch (focus 컴포넌트로 라우팅)
   tui.ts:441-446 start() → terminal.start(d => handleInput(d), ...)
   tui.ts:544 handleInput(data: string)
   tui.ts:589-594 → focusedComponent.handleInput(data)
   인터페이스 정의: tui.ts:50 handleInput?(data: string): void
   ↓
④ Editor (키 디코딩 / 키바인딩 / submit)
   editor.ts:534 handleInput(data: string)
   - paste 버퍼링, autocomplete (editor.ts:603)
   - submit 키 매칭: editor.ts:727 / 747 → submitValue()
   - editor.ts:1188 submitValue()
   - editor.ts:1201 onSubmit(result) 호출
   onSubmit 시그니처: editor.ts:284  public onSubmit?: (text: string) => void
   ↓
⑤ TUI ↔ Agent 경계: InteractiveMode가 콜백 등록자
   interactive-mode.ts:2436
     this.defaultEditor.onSubmit = async (text: string) => { ... }
   → session.prompt(text, opts?) 호출
     - 일반:        2587 / 3338
     - 스트리밍 중: 2599 streamingBehavior:"steer"
     - Alt+Enter:   3350 streamingBehavior:"followUp"
```

### 모드 분기 (검증)

```
main.ts:98-105 resolveAppMode(parsed, stdinIsTTY)
  if (parsed.print || !stdinIsTTY) → PrintMode
  else                              → InteractiveMode
```

| 모드 | 입력 경로 | session.prompt 호출 |
|---|---|---|
| InteractiveMode | TUI(editor) → onSubmit 콜백 | 사용자 입력마다 1회, 세션 종료까지 반복 |
| PrintMode | `readPipedStdin()` (main.ts:51-69) + argv → message | `print-mode.ts:121` initialMessage 1회, `:125` 추가 메시지 N회 → 종료 |

공통점: 양쪽 모두 결국 `session.prompt(string, opts?)` 호출 — **단일 진입점**.

### 타입 체인 (검증)

```
process.stdin (Buffer/utf8)                          [terminal.ts:100]
   → string sequence                                 [terminal.ts:142]
   → Terminal.inputHandler(data: string)             [terminal.ts:160]
   → TUI.handleInput(data: string)                   [tui.ts:544]
   → Component.handleInput(data: string)             [tui.ts:50, :594]
   → Editor.submitValue() → onSubmit(text: string)   [editor.ts:1188-1201]
   → InteractiveMode onSubmit(text: string)          [interactive-mode.ts:2436]
   → session.prompt(text: string, opts?)             [interactive-mode.ts:2587/2599/3338/3350]
```

전 구간 타입은 `string`. `UserMessage`/`Message[]` 같은 구조화 타입은 이 구간 코드에 등장하지 않음 — `prompt()` 내부에서 만들어짐 (Stop 2 범위).

## Findings — 2. Why this design

- **레이어 책임 분리**: 각 레이어가 위·아래를 모름.

  | 레이어 | 책임 | 모르는 것 |
  |---|---|---|
  | `terminal.ts` | raw bytes ↔ string sequence | 키 의미 |
  | `tui.ts` | dispatch | 키바인딩 |
  | `editor.ts` | 키바인딩, 텍스트 편집 | agent의 존재 |
  | `interactive-mode.ts` | TUI ↔ agent 어댑터 | LLM의 존재 |
  | `agent-session.prompt()` | LLM 호출 | TUI/CLI 모드 |

  → 그래서 `InteractiveMode`/`PrintMode`가 같은 `prompt()`를 공유 가능.

- **단일 진입점 원칙**: 동작 변형은 함수 분기가 아니라 **옵션(`opts.streamingBehavior`)** 분기. 큐잉도 별도 자료구조 없이 함수 호출 흐름의 부산물.
- **단일 string 타입 운반**: 입력 소스 추가가 매우 깨끗. 음성/webhook/IPC 모두 string 하나만 만들면 끝.

## Findings — 3. Surprising

- **codemap(`.moai/project/codemaps/data-flow.md`) 힌트도 라인 번호 정확하지 않음** — Stop 1에서 "tui.ts:589" 라 했지만 실제 dispatch는 :594, :589는 if-가드. → codemap 인용도 코드 재검증 필요.
- **"직접 CLI 호출"의 정확한 이름은 `PrintMode`** — `--print` 또는 `!stdin.isTTY`로 분기 (`main.ts:105`). codemap에는 "one-shot"이라고만 적혀 있음.
- **에디터 `Ctrl+C`는 의도적으로 빈 핸들러** (`editor.ts:585-587`) — OS/터미널 카피 위임용. 일반적으로 인터럽트로 예상하지만 실제로는 다른 의미.

## Open Questions

- [ ] `session.prompt(text)` 내부에서 `text: string`이 어떤 메시지 타입(`AgentMessage`/`UserMessage`)으로 변환되나? (Stop 2)
- [ ] 스트리밍 중 큐잉(`steer`/`followUp`) 정확한 메커니즘은 어디 코드에 있나? (Stop 2~3)
- [ ] PrintMode가 stdin 전체를 한 번에 읽는데, 매우 큰 stdin에서 메모리 어떻게 다루나? (E 영역 연결)
- [ ] `Component.handleInput` 인터페이스는 다른 컴포넌트(`SelectList`, `Input`)에서 어떻게 구현되나? (D/C 영역 연결)

## Cross-References

- 확장으로 입력 소스 추가 가능성 → `phase-c-concepts/extension-vs-fork-boundary.md`
- 한글 IME가 ④ 단계에서 깨지는 메커니즘 → `phase-c-concepts/korean-ime-friction.md`
- ④ Editor와 vi 모드 가능성 → `phase-c-concepts/vi-customization-paths.md`
- 출력 영역과의 비대칭 → `phase-c-concepts/io-boundary-model.md`
- 검증 방법론 → `experiments/task-01/methodology.md`
