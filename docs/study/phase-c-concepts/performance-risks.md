# 성능/메모리 위험 — Pi의 알려진 결함과 사용자 시나리오 영향

> 학습 원칙: 모든 진술은 코드/이슈 직접 검증. `closedByPullRequestsReferences` 확인 필수. PR 미링크는 "수정 미확정"으로 표기.

## Question

Pi 사용 중 어떤 성능/메모리 결함이 보고됐고 그 중 무엇이 미해결인가? 사용자가 묘사한 "vi 모드 + 출력 영역 카피" 시나리오는 어떤 결함을 동시에 활성화하는가?

## 검증된 사실

### 1. Heap OOM (긴 세션)

#### #2644 (CLOSED, 봇 auto, PR 미링크) — 가장 심각
**제목**: "Long sessions crash with `FATAL ERROR: JavaScript heap out of memory` (SIGABRT)"
**버전**: 0.32.0
**증상**:
> After running for an extended period (~30+ minutes with heavy tool use), pi crashes with a fatal Node.js OOM error.
> Stack trace: `Builtins_ArrayPrototypePush` — conversation/tool history accumulating in memory.

**회피책 (보고자 직접 사용)**:
```diff
- #!/usr/bin/env node
+ #!/usr/bin/env -S node --max-old-space-size=8192
```

→ Node 기본 heap 1.5GB 부족. 본질적 fix 미검증.

#### #3327 (CLOSED, 봇 auto)
"openai-codex/gpt-5.4 can OOM in pi 0.67.6 during SSE stream parsing after large paste / large streamed response"
→ 큰 페이스트/스트림에서 OOM.

#### #4122 (CLOSED, 봇 auto)
"/resume can OOM when scanning many large sessions"
→ 세션 많을 때 /resume 자체 OOM.

### 2. TUI 렌더 비용 — O(N_session) per keypress

#### #1996 (CLOSED, 봇 auto, PR 미링크) — 코드 검증으로 일치
**제목**: "TUI exhibits O(N_session) render cost per keypress"
**본문 발췌**:
> Input lag grows monotonically with session length. The TUI performs **O(N_session) work on every keypress**.
> 추정 원인: doRender() diff loop, applyLineResets(), previousLines storage 모두 전체 세션 버퍼를 처리.
> 추정 해법: viewport 크기로 clip → O(terminal height)

**코드 검증** (직접 grep):
```
tui.ts:241  private previousLines: string[] = []         ← 전체 세션 라인 누적
tui.ts:821  private applyLineResets(lines: string[]): string[]
tui.ts:852  for (let i = firstChanged; i < this.previousLines.length; i++)
            ← previousLines 전체 순회
```

→ 진단이 코드와 정확히 일치. 패치 흔적 없음. **현재도 세션 길이에 비례한 키프레스 지연**.

#### #4313 (CLOSED, 봇 auto)
"Limit rendered message history in TUI (virtual scrollback)"
> Long sessions accumulate a large scrollable chat history in the TUI. Scrolling becomes very time-consuming.
> **`/compact` reduces the context window sent to the LLM but doesn't affect the rendered scroll buffer**.

→ `/compact` 후에도 화면 렌더 버퍼는 그대로. 메모리/렌더 지연 누적.

#### #2651 (CLOSED, 봇 auto)
"Container.render() stack overflow on long sessions (spread into push)"
→ `chatContainer`가 정확히 `Container` 인스턴스 (`interactive-mode.ts:232,364`). 긴 세션에서 stack overflow.

#### #4250 (CLOSED, 봇 auto)
"Render performance optimizations" — 일반 제안, 변경 미검증.

### 3. OPEN 활성 결함 — 가장 위험

#### #3826 — **현재 OPEN**
**제목**: "TUI Markdown renderer stack-overflows on long leading `>` lines"
**본문**:
> Pi v0.70.2 crashes while rendering/resuming a session containing pasted terminal output lines that start with many `>` characters, e.g. pytest/PDB separators.
> ```
> RangeError: Maximum call stack size exceeded at Markdown.renderToken (.../pi-tui/dist/components/markdown.js:290:40)
> ```
> This can make the saved session **impossible to resume** until the JSONL is manually edited.

**최소 재현**:
```js
const text = `${">".repeat(80)} entering PDB ${">".repeat(80)}\n`;
new Markdown(text, 0, 0, theme).render(80);
```

→ **세션 영구 unrecoverable**. pytest/PDB 출력을 페이스트하면 재현됨.

### 4. 스트림/I/O freeze (간접 영향)

| # | 제목 | 검증 |
|---|---|---|
| **#4145** | bash tool: onUpdate rebuilds full rolling buffer per chunk (O(n²)) | **PR #4165로 close됨 — 유일한 검증된 수정** |
| #1735 | TUI: Autocomplete blocks input with synchronous fd calls | 봇 auto |
| #1812 | Pasting prompt which triggers auto-complete is slow | 봇 auto |
| #3148 | find tool can freeze Pi when searching ~ because it blocks synchronously | 봇 auto |
| #3205 | grep tool can freeze Pi on broad searches due to sync per-match file reads | 봇 auto |
| #4343 | Pi freezes after edit tool applies change before toolResult is recorded | 봇 auto |
| #3258 | Agent process freezes when switching AI model providers mid-session | 봇 auto |

→ 동기 I/O로 인한 freeze 패턴 다수. 1건만 검증된 수정.

### 5. 컨텍스트(LLM 토큰) 한계

| # | 제목 | 영향 |
|---|---|---|
| #3660 | Auto-compaction triggers after context overflow, not before | Compaction이 너무 늦음 — 이미 OOM 후 |
| #2871 | Auto-compaction not checked mid-turn: context grows unbounded during long tool loops | Tool 루프 중 컴팩션 안 됨 |
| #4325 | Wire up shouldStopAfterTurn for mid-turn compaction | 위와 같은 본질, 다른 제안 |
| #3609 | Agent sends requests larger than the compaction threshold | — |
| #2734 | Anthropic HTTP 413 request_too_large not detected by auto-compaction | 413 무한 retry |
| #2810 | Copilot 413 payload errors from read tool images are not treated as overflow, **permanently bricking sessions** | **세션 영구 사용 불능** |
| #2562 | compaction: token estimation undercounts for CJK characters, causing cutIndex=0 | **한글 사용자 직접 영향** |

→ 컴팩션 신뢰 어려움. 한글은 추가 결함. 모두 봇 auto, PR 미링크.

### 6. 사용자 vi 시나리오 누적 위험

사용자 시나리오 (vi normal 모드 → 출력 영역 vi 키 → 검색 → 카피 → 페이스트):

| 단계 | 활성화되는 결함 | 예상 증상 |
|---|---|---|
| 긴 세션 누적 (수십 메시지) | #2644, #1996, #4313, #2651 | 키프레스 지연 + heap 증가 + 결국 crash |
| Esc로 vi 모드 진입 (트리거) | #4099 (한글 IME) | 한글 모드면 트리거 매칭 실패 |
| 출력 영역 스크롤 / Ctrl+u/d | #3224 (overlay scroll 미지원), #2553 (스크롤 lock 미구현) | **확장 경로면 오버레이가 viewport scroll 못 함**. 포크 경로면 #1996 가속화 |
| `>` 가 많은 메시지 카피 시도 | **#3826 (OPEN)** | **세션 죽음, resume 불가** |
| 큰 영역 visual select | #1996 + #2651 Container 깊이 | 렌더 지연 또는 stack overflow |
| 카피 → 클립보드 | #3496 (`pi-vim` D 명령 macOS crash) | clipboard native 모듈 crash 가능성 |
| 페이스트 → prompt | #767, #865 (multiline paste 결함) | Windows 환경 줄바꿈 손실 |
| 컴팩션 트리거 | #3660, #2871, #2562 | 한글 토큰 underestimate, 컴팩션 늦음, 413 무한 retry |

→ **사용자 시나리오는 보고된 결함 7~8개를 동시에 활성화 가능**.

### 7. 사용자 vi 확장이 추가하는 부담

| 항목 | 추가 메모리/CPU |
|---|---|
| 오버레이 진입 시 `getEntries()` 전체 직렬화 | 세션 메시지 수에 비례. SessionEntry 배열 (원본 참조, 깊은 복사 안 함) |
| 가상 스크롤 직접 구현 안 함 | #3224 그대로. 함 → 라인 인덱스 캐싱 메모리 ↑ |
| 카피 모드 상태 (selection start/end, search history) | 미미 (KB) |
| Markdown 재렌더 / syntax highlight 재계산 | **#3826 같은 markdown stack overflow 트리거 가능성** |
| 매 키프레스마다 `requestRender()` 호출 | #1996 O(N) per keypress 가속화 |

→ 확장 작성자가 **viewport-clipping 직접 신경 안 쓰면** Pi의 기존 O(N) 결함이 vi 카피 모드에서 더 두드러짐.

### 8. 검증된 완화책 위계

| 위험 | 완화책 |
|---|---|
| Heap OOM (#2644) | `node --max-old-space-size=8192` 또는 `NODE_OPTIONS` |
| 키프레스 지연 (#1996) | 긴 세션 회피, 자주 `/new` |
| Markdown stack overflow (#3826) | `>` 많은 텍스트 페이스트 회피 |
| 413 영구 brick (#2810) | 큰 이미지 read 회피 |
| Compaction 늦음 (#3660) | 수동 `/compact` 자주 호출 |
| 한글 토큰 underestimate (#2562) | 보수적으로 `/compact` |
| 확장 vi 시나리오 | viewport-clip 직접 구현, getEntries() incremental 처리 |
| **가장 안전 경로** | **tmux copy mode** — Pi 자체 부담 0, 모든 결함 우회 |

### 9. 검증 방법 (이번 세션에서 사용)

| 단계 | 명령 |
|---|---|
| 이슈 검색 | `gh issue list --repo earendil-works/pi --state all --search "memory leak OR oom OR slow OR performance OR lag OR freeze"` |
| 수정 여부 검증 | `gh issue view <N> --json closedByPullRequestsReferences` (`[]` = 봇 auto, PR 있음 = 실 수정) |
| 코드 검증 | `grep`/`Read` for `previousLines`, `applyLineResets`, `Container.render` 등 |
| 진단-코드 일치 확인 | 이슈 본문의 추정 원인을 코드에서 직접 확인 |

## Open Questions

- [ ] `previousLines`를 viewport에 clip하는 패치의 비용/위험 평가 (정확한 코드 변경 범위)
- [ ] `Container.render`의 stack overflow 정확한 재귀 깊이 — `Container` 클래스 정의 어디?
- [ ] `/compact`가 화면 렌더 버퍼를 안 줄이는 정확한 코드 위치 — chatContainer에 별도 저장하는지?
- [ ] `#3826` markdown 렌더 정확한 재귀 패턴 — `Markdown.renderToken` 안 어디서 stack 폭발?
- [ ] CJK 토큰 추정 결함 (#2562) 정확한 코드 위치 — token estimator 어디?
- [ ] `node --max-old-space-size`를 settings.json에서 설정 가능한가? (#2644 제안 #2)

## 다음 검증 후보

1. `tui.ts:241,821-864` 코드 직접 읽고 viewport clip 패치 PoC
2. `Container` 클래스 정의 검색 + `render()` 재귀 깊이 측정
3. `compact()` 핸들러 코드에서 `chatContainer.removeChild` 같은 호출이 있는지 확인
4. `pi-tui/dist/components/markdown.js:290` (런타임 dist) → 소스 `markdown.ts` 매핑 후 `>` 처리 코드 검증
5. 토큰 추정 코드 (`countTokens`, `estimate*`) 한글 처리

## Cross-References

- 입력 측 흐름의 ④단계 비용 → `phase-b-flow/stop-01-cli-input.md`
- 확장으로 자율 학습/카피 모드 만드는 부담 → `extension-vs-fork-boundary.md` §6
- 한글 토큰 추정 결함 → `korean-ime-friction.md` §4
- vi 카피 모드의 결함 누적 → `vi-customization-paths.md` §9
- 출력 영역 인터랙티브화의 메모리 영향 → `io-boundary-model.md` §10
- 이슈 검증의 함정 → `experiments/task-01/methodology.md` §closedBy
