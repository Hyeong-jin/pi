# I/O 경계 모델 — Pi와 호스트 터미널의 책임 분담

> 학습 원칙: 모든 진술은 코드/이슈 직접 검증. `path:line` 인용 필수.

## Question

Pi가 호스트 터미널과 어떻게 책임을 나누는가? 출력 스크롤·마우스 선택·카피·페이스트 각각 누가 담당하는가? "vi 모드로 출력 영역을 다루고 싶다"는 사용자 시나리오의 정확한 코드 한계는?

## 검증된 사실

### 1. 입력/출력 비대칭

| 방향 | Pi 처리 | 터미널 처리 |
|---|---|---|
| **입력** (키보드) | raw bytes → escape sequence 분할 → 컴포넌트 dispatch | 키 → bytes 인코딩 |
| **출력** (텍스트) | Component.render() → 라인 문자열 생성 → stdout write | 라인 → 픽셀, scrollback 보존, 마우스 선택 |

→ Pi는 입력 측은 깊게, 출력 측은 얕게 다룸.

### 2. Pi는 alternate screen 안 씀 (검증)

- `grep "1049\|alt screen\|alternate.screen\|smcup\|rmcup"` in `packages/tui/src/` → **0건**
- 즉 Pi는 메인 스크린에 평범하게 출력 → 위로 흘러간 내용은 **터미널 scrollback buffer**에 보존
- `tui.ts:988` `\x1b[2J\x1b[H\x1b[3J` ("Clear screen, home, then clear scrollback")는 **새 세션 시작 등 명시적 리셋** 시에만

→ 사용자가 보는 위쪽 출력은 모두 호스트 터미널 책임. Pi는 출력 스크롤 단축키 제공 안 함.

### 3. Pi는 마우스 트래킹 안 켬 (검증)

- `grep "mouse\|wheel"` in `packages/tui/src/terminal.ts, tui.ts` → **0건**
- mouse tracking protocol(`\x1b[?1000h` 등) 활성화 코드 없음
- → 마우스 이벤트가 stdin으로 안 도착 → **터미널이 마우스를 native하게 처리**

→ 마우스 드래그/선택/스크롤 휠/copy-on-select 모두 터미널 책임.

### 4. 출력 영역 컴포넌트 — 비-인터랙티브

| 사실 | 의미 |
|---|---|
| `chatContainer: Container` (`interactive-mode.ts:232,364`) | private 필드, 외부 접근 불가 |
| `Container` 클래스에 `Focusable` 인터페이스 없음 (`tui.ts:74-77`) | focus 받아도 키 이벤트 처리 못 함 |
| `Container.handleInput` 없음 | 키 dispatch 대상 아님 |
| 자식들: `Text`, `Spacer`, `DynamicBorder` (`interactive-mode.ts:543-555`) | 모두 비-Focusable |
| ExtensionContext에 chatContainer / renderedLines 접근 API 없음 (`types.ts:298`) | 확장도 출력 영역 못 만짐 |
| TUI의 `previousLines` (`tui.ts:1276`) — 마지막 렌더 결과 — 외부 노출 안 됨 | 시각적 출력 그대로 카피 불가 |

→ 출력 영역은 **읽기 전용 출력**. 키보드 focus 못 받음. 확장이 들어갈 입구가 구조적으로 없음.

### 5. `pageUp/pageDown`은 에디터 내부 (검증)

흔한 오해: "pageUp으로 출력 스크롤"
실제: `editor.ts:786-792`
```ts
if (kb.matches(data, "tui.editor.pageUp")) {
  this.pageScroll(-1);
  return;
}
if (kb.matches(data, "tui.editor.pageDown")) {
  this.pageScroll(1);
  return;
}
```

→ `editor.ts` 내부 멀티라인 텍스트 스크롤. 출력 영역과 무관.

### 6. 카피 — 3가지 경로

#### 경로 A: 터미널 native 선택 + 카피 (가장 자연스러움)
- 마우스 드래그 → 선택 → Cmd+C / Ctrl+Shift+C / 자동 클립보드
- Pi가 마우스 안 잡고 alternate screen 안 쓰니 정상 동작
- 단점: 키보드만으론 어려움

#### 경로 B: `/copy` 슬래시 명령
`interactive-mode.ts:5045-5058`:
```ts
private async handleCopyCommand(): Promise<void> {
  const text = this.session.getLastAssistantText();   // 마지막 assistant 메시지 전체
  if (!text) { this.showError("No agent messages to copy yet."); return; }
  await copyToClipboard(text);
  this.showStatus("Copied last agent message to clipboard");
}
```

→ 마지막 메시지 전체만. 부분 선택 불가.

#### 경로 C: Ctrl+C — **NO**
`editor.ts:585-587`:
```ts
if (kb.matches(data, "tui.input.copy")) {
  return;     // 의도적 빈 핸들러
}
```

→ 키바인딩은 정의(`keybindings.ts:121` `tui.input.copy: ctrl+c`)지만 **에디터 핸들러는 빈 return**. OS/터미널 카피 위임용. 에디터 내부 텍스트 카피 용도가 아님.

### 7. 클립보드 백엔드 (검증)

- `clipboard-native.ts:16` — `@mariozechner/clipboard` (네이티브 Rust 모듈)
- `clipboard.ts:69` — 폴백으로 `pbcopy` (macOS) 사용
- → 모든 OS에서 동작. **단 #3496 — pi-vim D 명령 시 macOS Rust panic** (수정 미검증)

### 8. 페이스트 (입력 측)

- `terminal.ts:104` bracketed paste enable: `\x1b[?2004h`
- `terminal.ts:166-169` paste를 `\x1b[200~...\x1b[201~`으로 감싸 editor에 전달
- `editor.ts:24-48` paste marker 사이 atomic segment 처리
- 기본: 시스템 paste (Cmd+V/Ctrl+V/Ctrl+Shift+V) — 터미널이 자동으로 paste sequence 발송

이미지 페이스트: `keybindings.ts:106` `app.clipboard.pasteImage`
- 기본 `ctrl+v` (macOS/Linux), `alt+v` (Windows)

알려진 결함:
- **#767** "Multiline paste on Windows triggers prompt submission" (CLOSED, 봇 auto)
- **#865** "Paste the content into the input box. If there are line breaks, only the first line will be pasted" (CLOSED, 봇 auto)

### 9. 확장에서 prompt에 텍스트 주입 (검증)

`types.ts:205-215`:
```ts
pasteToEditor(text: string): void;     // bracketed paste 핸들링 트리거 (큰 텍스트 자동 collapse)
setEditorText(text: string): void;      // 그냥 텍스트 설정 (덮어쓰기)
getEditorText(): string;
editor(title: string, prefill?: string): Promise<string | undefined>;  // 멀티라인 에디터
```

→ 확장에서 카피 한 텍스트를 prompt에 넣는 것은 1줄로 가능.

### 10. 사용자 vi 시나리오 가능성

> "출력 영역에 커서 위치 → 키로 이동 → 부분 선택 → 카피 → prompt에 paste → 편집 → 커밋"

#### 진짜 출력 영역에서 (포크 필요)

| 단계 | 가능 여부 | 막히는 코드 |
|---|---|---|
| 모드 전환 키 | 확장 OK (`registerShortcut`) | — |
| 출력 영역에 키보드 focus | **NO** — `chatContainer`가 Focusable 아님 | `tui.ts:74-77`, `interactive-mode.ts:232,364` |
| h/j/k/l 커서 이동 | **NO** | 같은 이유 |
| Ctrl+d/Ctrl+u 페이지 스크롤 | **NO** | 같은 이유 |
| `/` 검색 | **NO** | 같은 이유 |
| `v` visual 선택 | **NO** | 같은 이유 |
| `y` yank → 시각적 텍스트 그대로 카피 | **NO** — `previousLines` 외부 노출 안 됨 | `tui.ts:1276` private |
| `p` prompt 페이스트 | YES (`pasteToEditor`) | `types.ts:206` |
| 이후 편집/커밋 | YES (Pi 기본) | — |

#### 오버레이 안에서 (확장으로 근사)

빌딩블록 (검증):
| API | 위치 |
|---|---|
| `registerShortcut(key, handler)` | `types.ts:1145` |
| `ctx.ui.custom({overlay: true}, factory)` | `types.ts:188-203` |
| `ctx.sessionManager.getEntries()` | `session-manager.ts:184-199` `ReadonlySessionManager` |
| `ctx.ui.pasteToEditor(text)` | `types.ts:206` |

타협 사항:
- 카피되는 건 **세션 원본 텍스트** — markdown raw, 코드블록은 ```, tool 결과는 직렬화 데이터
- 사용자가 평소 보던 시각적 출력과 다름 (색상/박스/markdown 강조 사라짐)
- 오버레이가 평소 출력을 잠시 가림
- **오버레이 자체에 viewport scroll 미지원** (#3224 — CLOSED, 봇 auto, 수정 미검증)
- 가상 스크롤 직접 구현 필요

비용: 약 300~500줄.

### 11. 관련 미해결 이슈 (모두 봇 auto close)

| # | 제목 | 영역 |
|---|---|---|
| #1176 | Optional output-only scrolling mode (toggle) | 정확히 이 영역 |
| #2553 | Scroll lock — freeze viewport during streaming with keyboard navigation | 사용자 시나리오 자체 |
| #3224 | Scroll viewport support for ctx.ui.custom() in pi-tui | 오버레이 빌딩블록 |
| #3935 | Composable setEditorComponent (multi-extension editor composition) | 확장 합성 한계 |

→ **#1176의 존재 = 커뮤니티가 "이건 코어 영역, 확장만으론 한계"로 인식**.

### 12. 한글 사용자 추가 영향

| 동작 | 한글 IME 시 |
|---|---|
| 터미널 native 스크롤/선택/카피 | OK (터미널 책임) |
| `/copy` 입력 | OK (`/` 후 영문 `copy`, IME 잠시 영문) |
| Ctrl+V 페이스트 (이미지) | **불가** (B 영역 메커니즘) |
| 에디터 ctrl+a/e/b/f/k/u/w/y/d | **불가** (B 영역) |
| Ctrl+G 외부 에디터 | **불가** + #4124 추가 결함 |

→ 한글 IME on 상태에서 prompt 편집은 **방향키 + backspace + 일반 타이핑**으로 축소.

## 의사결정 매트릭스

| 우선순위 | 권장 |
|---|---|
| vi 키 풀 사용 + 실제 보이는 출력 카피 + 즉시 | **tmux + Pi** — 새 코드 0줄. tmux copy mode가 정확히 사용자 시나리오 |
| 터미널 독립적, Pi 내부 동작 | **확장 (오버레이)** — 300~500줄, 카피 품질 세션 raw text 한정 |
| 완벽한 통합 | **포크** — #1176 패치 직접 작성 + upstream PR |

## tmux copy mode가 답인 이유 (검증된 근거)

- Pi가 alternate screen 안 씀 → 출력이 tmux pane scrollback에 그대로
- Pi가 마우스 안 잡음 → tmux/터미널 native 처리 깨끗
- tmux copy mode는 vi 키 풀 지원 (`prefix + [` → h/j/k/l/Ctrl+d/Ctrl+u/v/y/?/`/`)
- paste도 tmux 키맵으로 prompt에 즉시 가능
- 한글 IME 영향 없음 (tmux가 입력 가로챔)

## Open Questions

- [ ] `tui.ts:1276` `previousLines` 를 ExtensionContext로 노출하는 패치 비용 평가
- [ ] `chatContainer` 를 `FocusableContainer`로 교체 시 영향받는 컴포넌트 라이프사이클
- [ ] `setOutputComponent(factory)` API 추가 시 `setEditorComponent`와 대칭 설계
- [ ] tmux 외 다른 멀티플렉서(zellij, screen, kitty splits)도 같은 위임이 깨끗한가?
- [ ] mouse tracking을 활성화하는 확장이 가능한가? (Pi가 안 켜는 것은 의도적 설계?)

## 다음 검증 후보

1. `tui.ts:1276` `previousLines` 의 정확한 라이프사이클
2. `Container` 클래스 정의 (어디 파일)와 `Focusable` 인터페이스 추가 비용
3. `interactive-mode.ts:232-540` chatContainer addChild 패턴
4. tmux copy mode → Pi prompt paste 실제 워크플로우 PoC

## Cross-References

- 입력 측 흐름 → `phase-b-flow/stop-01-cli-input.md`
- 확장 vs 포크 경계 일반 → `extension-vs-fork-boundary.md`
- 한글 IME가 키바인딩에 미치는 영향 → `korean-ime-friction.md`
- vi 모드와 출력 영역의 결합 → `vi-customization-paths.md` §9
- 출력 영역 인터랙티브화의 성능 부담 → `performance-risks.md` §vi 시나리오
