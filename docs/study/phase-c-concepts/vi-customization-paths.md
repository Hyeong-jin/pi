# vi 커스터마이징 경로 — Pi에서 vim/neovim 흉내내기

> 학습 원칙: 모든 진술은 코드/이슈/npm 직접 검증. `path:line` + 이슈/패키지 버전 명시.

## Question

Pi에서 vi/vim 키 매핑을 어디까지 구현할 수 있는가? 어떤 부분이 확장으로 가능하고, 어떤 부분이 포크 필요한가? 사용자 정의 leader-key + chord 도 가능한가?

## 검증된 사실

### 1. 내장 vim 모드: 없음

- `packages/tui/src/components/editor.ts` (1500+ LOC)는 단일 모드(insert-only) 에디터
- `packages/tui/src/keybindings.ts:55-134` 전체 검증 — Emacs 스타일만 (ctrl+a/e/b/f/d/k/u/w/y) 정의, 모드 전환 키 없음
- `keybindings.ts` 어디에도 normal/insert/visual 모드 개념 없음

공식 입장 (`packages/coding-agent/docs/tui.md:820-822`):
> "Pattern 7: Custom Editor (vim mode, etc.) — Replace the main input editor with a custom implementation. Useful for **modal editing (vim)**, different keybindings (emacs), or specialized input handling."

→ vim 모드는 사용자 확장 영역.

### 2. 시스템 키바인딩: chord 미지원, 단일 키만

- `grep "chord\|leader\|multiKey\|prefix.*key"` in `packages/tui/src/keys.ts, keybindings.ts, coding-agent/src/core/keybindings.ts` → **매치 0건** (escape sequence 의미만 hit)
- `KeybindingsManager` 는 `KeyId` 단일 매칭
- `registerShortcut(shortcut: KeyId, handler)` (`types.ts:1145-1151`) — KeyId도 단일 키 1개

→ JSON config로 `<leader>ff` 같은 시퀀스 표현 불가.

### 3. 사용자 키바인딩 재매핑: JSON 파일

`packages/coding-agent/src/core/keybindings.ts:348-352`:
```ts
static create(agentDir: string = getAgentDir()): KeybindingsManager {
  const configPath = join(agentDir, "keybindings.json");   // ~/.pi/agent/keybindings.json
  const userBindings = KeybindingsManager.loadFromFile(configPath);
  return new KeybindingsManager(userBindings, configPath);
}
```

`reload(): void` 메서드로 핫리로드 (`:354-357`).

재정의 가능한 액션 전체:
- Editor 액션 (`tui/keybindings.ts:55-134`) — cursor/word/line/page/delete/yank/undo + input.copy/select.*
- App 액션 (`coding-agent/src/core/keybindings.ts:13-54`) — 41개 (interrupt/clear/exit/suspend/thinking/model/tools/session/tree/clipboard/...)

### 4. modal-editor 예제 (데모 수준)

`packages/coding-agent/examples/extensions/modal-editor.ts` (85줄):

```ts
const NORMAL_KEYS: Record<string, string | null> = {
  h: "\x1b[D", j: "\x1b[B", k: "\x1b[A", l: "\x1b[C",
  "0": "\x01", $: "\x05",
  x: "\x1b[3~",
  i: null, a: null,
};

class ModalEditor extends CustomEditor {
  private mode: "normal" | "insert" = "insert";
  handleInput(data: string): void {
    if (matchesKey(data, "escape")) { ...mode 토글... }
    if (this.mode === "insert") { super.handleInput(data); return; }
    if (data in NORMAL_KEYS) { ... }
  }
}
```

매핑 9개만. visual mode/검색/ex 명령/매크로/카운트/textobject 모두 없음. **확장 작성법 데모**이지 실용 vim 아님.

### 5. `pi-vim` npm 패키지 (실사용 수준)

`npm view pi-vim` 검증:
- `pi-vim@0.3.2` — "Vim-style modal editing for Pi's TUI editor"
- maintainer: lajarre, MIT, 13 versions, 102KB unpacked, 0 dependencies
- 설치: `pi install npm:pi-vim`
- README 발췌:
  > **112개 명령**: motions, operators, counts, text objects, undo/redo
  > sub-µs word motions via precomputed boundary cache (~4ms startup, ~150KB memory)
  > Skip if you need full Vim feature parity (visual mode, macros, search, ex-commands, etc.)
- 검증된 chord 동작: `3gg`, `2dw`, `dd`, `d2j`, `25gg`, `<C-r>`, `2}`, `C`
- 또 다른 fork: `@leohenon/pi-vim@0.0.5` 존재
- `npm view pi-vim readme | grep "leader"` → 0건. **사용자 정의 leader-key 매핑은 미지원**.

알려진 결함:
- **#3496** (CLOSED, 봇 자동 close) "pi crashes with a Rust panic when pi-vim copies to the clipboard (macOS)" — D 명령 시 macOS clipboard native module crash. 수정 미검증.

### 6. 사용자 정의 leader-key chord 구현 — 확장으로 가능

빌딩블록 검증:
| 필요한 것 | 근거 |
|---|---|
| handleInput에서 임의 상태 누적 | `editor.ts:247` `autocompleteDebounceTimer` 같은 사용 사례 |
| setTimeout 사용 | `editor.ts:2139` (autocomplete debounce) |
| 키 매칭 헬퍼 | `keys.ts:820` `matchesKey` |
| 에디터 등록 | `extension-points.md:107` `setEditorComponent` |

개념 스케치 (검증 안 됨):
```ts
class LeaderKeyEditor extends CustomEditor {
  private chordBuf = "";
  private chordTimer?: ReturnType<typeof setTimeout>;
  private LEADER = " ";
  private TIMEOUT = 1000;
  private keymap: Record<string, () => void> = {
    " ff": () => this.runFuzzyFinder(),
    " gs": () => this.runGitStatus(),
  };

  handleInput(data: string): void {
    if (this.mode !== "normal") return super.handleInput(data);
    this.chordBuf += data;
    clearTimeout(this.chordTimer);
    if (this.chordBuf in this.keymap) { this.keymap[this.chordBuf](); this.chordBuf = ""; return; }
    if (Object.keys(this.keymap).some(k => k.startsWith(this.chordBuf))) {
      this.chordTimer = setTimeout(() => { this.chordBuf = ""; }, this.TIMEOUT);
      return;
    }
    this.chordBuf = "";
    super.handleInput(data);
  }
}
```

→ **약 30~40줄로 leader-key chord 시스템 구현 가능**. `pi-vim`이 같은 패턴으로 chord/count/operator+motion 구현했음을 README가 증명.

### 7. 확장 합성 한계

**#3935** (CLOSED, 봇 자동 close) "Composable `setEditorComponent` (multi-extension editor composition)"
- 여러 확장이 같은 `setEditorComponent` 호출하면 마지막만 살아남는 문제
- 미해결로 추정 (PR 링크 없음)
- → **vim 확장 + leader-key 확장 + 다른 입력 변환 확장을 동시에 못 씀**. 회피: 모두 한 확장에 통합 또는 `pi.on("input", ...)` 우회 (단 input은 per-submit이라 모달 못 살림)

### 8. 외부 에디터 호출 (다른 기능)

vim/nano로 prompt를 잠시 편집 후 가져오는 기능:
- `coding-agent/src/core/keybindings.ts:95-96` `app.editor.external: defaultKeys: "ctrl+g"`
- `interactive-mode.ts:3446-3450` `openExternalEditor()`:
  ```ts
  const editorCmd = process.env.VISUAL || process.env.EDITOR;
  if (!editorCmd) {
    this.showWarning("No editor configured. Set $VISUAL or $EDITOR environment variable.");
  }
  ```

알려진 결함: **#1925** "Built-in external editor shortcut does not work on Windows with `EDITOR=\"code --wait\"`" (CLOSED, 봇 자동 close, 수정 미검증)
한글 IME 시 ctrl+g 매칭 실패 (B 영역 메커니즘) + #4124 Windows Terminal Ctrl+G freeze 결함 추가.

### 9. 영역별 vi 가능성 표

| 영역 | vi 키 매핑 가능성 | 근거 |
|---|---|---|
| Prompt 입력 (모달) | YES — `pi-vim` 또는 직접 확장 | `setEditorComponent` + `CustomEditor` |
| 메뉴/리스트 (j/k) | YES — `tui.select.up/down`에 j/k 추가 | `~/.pi/agent/keybindings.json` |
| `gg`/`dd`/`2dw` chord | YES — 확장 내부 버퍼링 | `pi-vim` 증명 |
| 사용자 정의 `<leader>ff` | YES — 직접 확장 작성 | 빌딩블록 검증 |
| `:` ex 커맨드 | NO (편의상) — Pi 슬래시 커맨드는 `/` 접두사 | 충돌 |
| `/` 검색 (prompt 내) | YES (확장으로) | `pi-vim`은 미지원 |
| **출력 영역에서 vi 네비/카피** | **NO (확장)** / YES (포크) | 출력 영역 Container가 Focusable 아님 → I/O 영역 참조 |
| 앱 전체 일관 leader (메뉴 포함) | 어려움 — Editor 외 컴포넌트 교체 API 한정 | `setSelectListComponent` 같은 거 없음 |
| 다중 editor 확장 동시 사용 | NO | #3935 미해결 |

### 10. 한글 IME와의 충돌

| 시나리오 | 동작 |
|---|---|
| 한글 IME on + Kitty 활성 + Esc (insert→normal) | OK (modifier 없는 단일 키) |
| 한글 IME on + Kitty 활성 + h/j/k/l (normal mode) | **NO** — `h` 위치는 'ㅗ' (U+3157), modal-editor는 `data === "h"` 단순 비교 |
| 한글 IME on + i (insert mode 진입) | **NO** — `i` 위치는 'ㅑ' (U+3151) |
| 한글 IME on + Ctrl+letter | **NO** — B 영역 메커니즘 |

→ **vi 모드는 한글 IME on 상태에서 거의 무력**. 영문 모드 토글 강제. modal-editor.ts의 `data in NORMAL_KEYS` 비교는 codepoint 정규화 안 함 (`keys.ts:1167`처럼).

## 권장 의사결정 (코드 검증 기반)

1. **즉시 가능 (vi-style 메뉴 네비)**: `~/.pi/agent/keybindings.json`에 `tui.select.up/down`을 j/k로 매핑
2. **본격 vi 입력 (Prompt)**: `pi install npm:pi-vim` — chord/count 확보. macOS D 명령 결함(#3496) 사전 인지
3. **사용자 leader-key 필요**: `pi-vim` fork 또는 `CustomEditor` 직접 작성. 다중 editor 확장 충돌(#3935) 한계 인지
4. **앱 전반 leader 적용 / 출력 영역 vi**: Pi 포크 필요. 코어 변경 (D 영역 §3 참조)

## Open Questions

- [ ] `pi-vim`이 chord buffer를 어떻게 timeout 처리하는가? README에 명시 없음 — 소스 직접 검토 필요.
- [ ] `pi-vim`이 한글 IME 시 어떻게 동작하나? data === "h" 단순 비교라면 같은 결함.
- [ ] `setEditorComponent` 외에 `setSelectListComponent`/`setOverlayComponent` 같은 API가 추가될 가능성? (#3935 영역)
- [ ] 사용자 leader-key 매핑을 `pi.on("input")` per-submit hook으로 시뮬레이션하는 트릭 있나?

## 다음 검증 후보

1. `npm pack pi-vim` 후 `index.ts` 직접 읽어 chord buffer 메커니즘 검증
2. `examples/extensions/modal-editor.ts` 한글 IME 시 동작 직접 테스트 (h를 'ㅗ' 누르면?)
3. `~/.pi/agent/keybindings.json` 에 `tui.select.up/down`에 j/k 추가 PoC 작성, 메뉴에서 동작 확인
4. 다중 `setEditorComponent` 확장 동시 로드 시 실제 동작 (#3935 reproduce)

## Cross-References

- Editor 위치(④ Editor) → `phase-b-flow/stop-01-cli-input.md`
- 확장 vs 포크 일반 표 → `extension-vs-fork-boundary.md`
- 한글 IME 매칭 메커니즘 → `korean-ime-friction.md`
- 출력 영역 vi 카피의 한계 → `io-boundary-model.md`
- vi 카피 모드의 성능 부담 → `performance-risks.md`
- `pi-vim` 같은 npm 확장의 검증 방법 → `experiments/task-01/methodology.md`
