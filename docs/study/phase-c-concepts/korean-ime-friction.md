# 한글 IME 마찰 — Pi의 본질적 결함과 회피

> 학습 원칙: 모든 진술은 코드/이슈 직접 검증. `path:line` + 이슈 번호 + `closedByPullRequestsReferences` 확인 필수.

## Question

한글 입력 모드에서 Pi의 어떤 기능이 깨지는가? 그 결함의 정확한 코드 메커니즘은? 어떤 회피책이 있고, 어디까지가 "현재 미수정"인가?

## 검증된 사실

### 1. 코드가 잘 처리하는 영역

| 항목 | 결과 | 근거 |
|---|---|---|
| 입력 인코딩 | UTF-8 강제 (TUI/PrintMode 양쪽) | `terminal.ts:100`, `main.ts:62` `process.stdin.setEncoding("utf8")` |
| 폭(cell width) 계산 | East Asian Wide 정확 (`get-east-asian-width`) | `tui/utils.ts:1` import, `:181` `eastAsianWidth(cp)` |
| 그래핌 분할 | `Intl.Segmenter` 사용 | `utils.ts:4` `new Intl.Segmenter(undefined, { granularity: "grapheme" })` |
| IME 후보창 위치 | hardware cursor positioning 코드 존재 | `tui.ts:1283-1287` `positionHardwareCursor`, `tui.ts:255` `hardwareCursorRow` 주석 "actual terminal cursor row (may differ due to IME positioning)" |
| 페이스트 | bracketed paste 정식 | `terminal.ts:104` enable, `:166-169` 재포장 |
| 시스템 프롬프트 언어 강제 | 없음 | `grep "language\|locale\|english\|korean"` in `system-prompt.ts` 0건 |

### 2. 본질적 결함: Ctrl+letter 매칭 실패

#### 코드 메커니즘

`packages/tui/src/keys.ts:1149-1173` Ctrl+letter 매칭 로직:

```ts
if (key.length === 1 && (key >= "a" && key <= "z") || ...) {
  const codepoint = key.charCodeAt(0);          // 'x' = 120
  const rawCtrl = rawCtrlChar(key);             // '\x18' (120 & 0x1f)
  ...
  if (modifier === MODIFIERS.ctrl) {
    if (rawCtrl && data === rawCtrl) return true;     // legacy 1바이트
    return (
      matchesKittySequence(data, codepoint, MODIFIERS.ctrl)        // codepoint 비교
        || matchesPrintableModifyOtherKeys(data, codepoint, MODIFIERS.ctrl)
    );
  }
}
```

`keys.ts:749-760` `rawCtrlChar(key)`:
```ts
function rawCtrlChar(key: string): string | null {
  const char = key.toLowerCase();
  const code = char.charCodeAt(0);
  if ((code >= 97 && code <= 122) || char === "[" || char === "\\" || char === "]" || char === "_") {
    return String.fromCharCode(code & 0x1f);
  }
  ...
}
```

→ Pi는 "ctrl+letter = 라틴 codepoint + ctrl modifier" 조합으로만 인식.

#### 한글 IME on 시 도착 데이터

| 터미널 모드 | OS IME 한글 ON 일 때 Ctrl+(키 위치 X) 누름 | 도착 데이터 |
|---|---|---|
| Kitty CSI-u 활성 (kitty/alacritty/ghostty/recent iTerm2/WezTerm with Kitty on) | 키보드 layer가 IME에 가기 전에 raw key 보고 | `\x1b[12620;5u` (12620 = 'ㅌ' U+314C, modifier 5 = ctrl) |
| Legacy xterm | OS Ctrl modifier 처리 정책에 따라 다름 | 보통 `\x18` (OS가 Ctrl을 가로채 IME 우회) — 환경 의존 |
| Windows Terminal + Git Bash | ConPTY 경유 + IME codepage 영향 | 환경에 따라 다양. Windows ConPTY가 IME를 GBK로 보내는 결함 보고됨(`#4253`) |

#### 매칭 실패 추적 (예: Ctrl+X)

```
1. data = "\x1b[12620;5u" (Kitty CSI-u, codepoint=12620, modifier=ctrl)
2. matchesKey(data, "ctrl+x"):
   - rawCtrl='\x18' vs data — 불일치
   - matchesKittySequence(data, codepoint=120, ctrl) — data codepoint=12620 ≠ 120 → false
   - matchesPrintableModifyOtherKeys 동일 false
3. matchesKey 반환 false → 키바인딩 dispatch 안 됨
4. 'ㅌ' 글자가 텍스트에 삽입되거나 무시됨
```

→ 모든 ctrl+letter 조합이 같은 메커니즘으로 매칭 실패.

#### 두벌식 매핑 표 (참고)

| 키(라틴) | 두벌식 자모 | Unicode | 매칭 기대 codepoint | 일치? |
|---|---|---|---|---|
| q ㅂ | ㅂ | U+3142 (12610) | 113 | ✗ |
| w ㅈ | ㅈ | U+3148 (12616) | 119 | ✗ |
| e ㄷ | ㄷ | U+3137 (12599) | 101 | ✗ |
| r ㄱ | ㄱ | U+3131 (12593) | 114 | ✗ |
| a ㅁ | ㅁ | U+3141 (12609) | 97 | ✗ |
| s ㄴ | ㄴ | U+3134 (12596) | 115 | ✗ |
| d ㅇ | ㅇ | U+3147 (12615) | 100 | ✗ |
| f ㄹ | ㄹ | U+3139 (12601) | 102 | ✗ |
| z ㅋ | ㅋ | U+314B (12619) | 122 | ✗ |
| x ㅌ | ㅌ | U+314C (12620) | 120 | ✗ |
| c ㅊ | ㅊ | U+314A (12618) | 99 | ✗ |
| v ㅍ | ㅍ | U+314D (12621) | 118 | ✗ |

### 3. 영향 범위 (Pi 기본 키바인딩, `keybindings.ts:55-134` 검증)

다음이 한글 모드에서 모두 동작 안 함:

- `tui.editor.cursorLeft/Right` (`ctrl+b`/`ctrl+f`)
- `tui.editor.cursorLineStart/End` (`ctrl+a`/`ctrl+e`)
- `tui.editor.deleteCharForward` (`ctrl+d`)
- `tui.editor.deleteWordBackward` (`ctrl+w`)
- `tui.editor.deleteToLineStart/End` (`ctrl+u`/`ctrl+k`)
- `tui.editor.yank/yankPop` (`ctrl+y`/`alt+y`)
- `tui.input.copy` (`ctrl+c`) — 단 `editor.ts:585-587`이 빈 핸들러
- `app.interrupt`/`app.clear` (`escape`/`ctrl+c`)
- `app.editor.external` (`ctrl+g` — 외부 vim 호출)
- `app.thinking.toggle` (`ctrl+t`), `app.tools.expand` (`ctrl+o`)
- `app.model.cycleForward/Backward` (`ctrl+p`)
- `app.model.select` (`ctrl+l`)
- `app.session.toggleNamedFilter` (`ctrl+n`)
- `app.clipboard.pasteImage` (`ctrl+v` macOS/Linux)
- 등등

→ **Pi의 거의 모든 단축키가 한글 IME on 상태에서 무력**. 정상 동작은 modifier 없는 키(escape, 방향키, backspace, delete, tab, enter)만.

### 4. GitHub 이슈 검증 (`closedByPullRequestsReferences` 일괄 확인)

| # | 제목 | 상태 | PR 링크? |
|---|---|---|---|
| #4099 | Input-normalizer hook for Ctrl+letter shortcuts on Hangul/kana layouts | CLOSED | **없음 — 봇 자동 close** |
| #4253 | Chinese IME input causes doubled/lost characters with Kitty keyboard protocol | CLOSED | **없음** |
| #3648 | ctrl-c is not captured on pi agent when macOS IME is on | CLOSED | **없음** |
| #827 | When filtering menu options by typing with IME, the candidate window appears in the wrong position | CLOSED | **없음** |
| #4124 | Backspace keys don't work as expected in Windows Terminal | CLOSED | **없음** |
| #1833 | Footer crashes when session name or pwd contains wide characters (CJK, fullwidth, emoji) | CLOSED | **없음** |
| #1982 | Input component horizontal scrolling uses value.length instead of visibleWidth(), causing TUI crash with CJK/fullwidth text | CLOSED | **PR #2006** ← 유일한 실 수정 |
| #2562 | compaction: token estimation undercounts for CJK characters, causing cutIndex=0 | CLOSED | **없음** |
| #3353 | CJK markdown emphasis is rendered literally in TUI and exported HTML | CLOSED | **없음** |
| #2872 | Overlay shifts right when a wide character crosses the left boundary | CLOSED | **없음** |
| #2518 | Vietnamese (and other combining-mark languages) input broken in TUI | CLOSED | **없음** |

→ 12개 중 1개만 실 수정. **나머지는 봇 자동 close — 수정 여부 미확정.**

코드 검증 보강:
- `grep -rn "normalizeNonLatin\|normalizer\|KOREAN\|DUBEOLSIK\|hangul"` in `packages/tui/src/, packages/coding-agent/src/` → **0건**
- 즉 #4099 제안된 input normalizer 패치는 코드에 없음.

### 5. 한글 IME 충돌의 본질 (정리)

근본 원인 3중 결합:
1. **Pi가 자동으로 Kitty 프로토콜 활성화** (`terminal.ts:147-156` setupStdinBuffer가 응답 감지 시 활성화)
2. **Kitty 프로토콜은 IME 우회 raw key codepoint 전송**
3. **Pi의 `matchesKey`는 라틴 codepoint만 비교** (`keys.ts:1167-1173`)

→ 사용자가 어느 터미널을 쓰든, 그 터미널이 Kitty를 지원하면 자동 활성 → 한글 ctrl+letter 깨짐.

## 회피책 4단계 위계

| 단계 | 방법 | 동작? | 단점 |
|---|---|---|---|
| 1 | OS IME 끄고 영문 모드로 전환 후 단축키 | **확실** | 매번 IME 토글 필요 |
| 2 | `enable_kitty_keyboard = false` 가능한 터미널 사용 (WezTerm 등) | 부분 동작 | 모든 터미널에 옵션 있는 건 아님 |
| 3 | 사용자 input normalizer 확장 작성 | 동작 가능하나 hook 부재 (`#4099` 제안 그대로) | Pi 본체에 `addInputNormalizer` 진입점이 없어 monkey-patch 필요 |
| 4 | Pi 포크 후 `keys.ts:1167` 매칭 로직에 한글 codepoint 정규화 추가 | 동작 | 유지보수 비용 |

## 한글 사용자 영향 종합 표

| 동작 | 한글 IME 시 영향 | 근거 |
|---|---|---|
| 인코딩 | OK | `terminal.ts:100` |
| 일반 타이핑/방향키/backspace/delete | OK | modifier 없는 키 |
| 표시 폭 (한글 1자 = 2칸) | OK | `utils.ts:181` |
| IME 후보창 위치 | OK (지원), 단 #827 같은 보고 있음 | `tui.ts:1283`, `#827` 미수정 추정 |
| Ctrl+a/e/b/f/d/k/u/w/y 모든 편집 | **불가** | `keys.ts:1167-1173` |
| Ctrl+G 외부 에디터 | **불가** | 같은 메커니즘 + #4124 추가 결함 |
| Ctrl+V 이미지 페이스트 | **불가** (macOS/Linux 기본) | 같은 메커니즘 |
| 슬래시 명령(`/copy` 등) | OK if IME 영문 | `/` 입력 후 영문 사용 |
| 컴팩션 (CJK 토큰 추정) | **부정확** (#2562) | 미수정 추정 |

## Open Questions

- [ ] `terminal.ts:147-156` Kitty 프로토콜 자동 활성화를 끄는 설정이 있나? `settings.json`/CLI flag 검증 필요.
- [ ] `addInputNormalizer` API가 미해결인데, `pi.on("input")` (per-submit)나 `setEditorComponent` (per-key) 외에 per-keystroke 인터셉트 hook이 있는가?
- [ ] 한글 normalizer 확장을 monkey-patch 없이 작성하는 우회 방법? `CustomEditor.handleInput`에서 첫 단계로 codepoint 변환하면 가능?
- [ ] `Intl.Segmenter`가 NFC vs NFD에서 한글 처리 차이? macOS 파일명(NFD) 페이스트 시 깨지는지 검증 미수행.

## 다음 검증 후보

1. `terminal.ts` 전체에서 Kitty 프로토콜 활성화 조건/우회 옵션 검증
2. `keys.ts:147-156` 응답 감지 후 `setKittyProtocolActive(true)` 호출 — 이걸 끌 수 있는 환경변수?
3. 사용자 normalizer를 `CustomEditor.handleInput` 첫 단계에서 codepoint 변환하는 PoC 작성
4. macOS NFD 한글 파일명 페이스트 테스트

## Cross-References

- 흐름의 ④단계 ②위치 → `phase-b-flow/stop-01-cli-input.md`
- 확장으로 normalizer 만드는 한계 → `extension-vs-fork-boundary.md` §6
- vi 모드와의 추가 충돌 → `vi-customization-paths.md` §한글
- 출력 영역의 한글 카피 → `io-boundary-model.md` §한글
- 한글 토큰 추정 결함의 컴팩션 영향 → `performance-risks.md` §컴팩션
- 이슈 인용의 함정 → `experiments/task-01/methodology.md` §closedBy
