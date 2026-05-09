# 검증 방법론 — Stop 1 학습에서 정립한 원칙과 함정

> 이 문서는 코드/이슈/문서 검증 시 사용한 방법론과 발견한 함정을 정리한다. 다음 Stop에서 동일하게 적용한다.

## Question

Pi 같은 외부 코드베이스를 학습할 때, 어떻게 진술의 신뢰도를 보장하는가? 어떤 함정이 있고 어떻게 우회하는가?

## 정립된 원칙 (이번 세션에서 명시화)

### 원칙 1: Evidence-First (메모리 저장됨)

저장 위치: `~/.claude/projects/-Users-yonghyeongjin-Workspaces-pi/memory/feedback_evidence_first.md`

내용:
> 모든 요약·설명·답변은 그래프(graphify), 코드맵(.moai/project/codemaps/), 실제 소스코드를 직접 읽어 검증한 뒤 작성한다. 추측·기억·일반화로 답하지 않는다. 모든 사실 진술에 `path:line` 근거를 첨부한다.

발동 계기: Stop 1에서 codemap 힌트만으로 추론해 답했다가, 사용자 명시 요구 후 코드 직접 검증 시 정정 사항(라인 번호 미세 차이, "직접 CLI 호출" 실제 이름 = `PrintMode` 등) 다수 발견.

### 원칙 2: 인용 형식 표준화

| 대상 | 형식 |
|---|---|
| 코드 | `path/to/file.ts:LINE` 또는 `path:LINE-LINE` |
| GitHub 이슈 | `#1234` + 상태(`OPEN`/`CLOSED`) + PR 링크 여부 |
| npm 패키지 | `name@version` + 검증 명령 (`npm view`) |
| 문서 | `CONTRIBUTING.md:LINE-LINE` 인용 + 발췌 |

### 원칙 3: 검증 안 한 부분 명시

`데이터 = 추측 + 검증된 사실 + 검증 안 됨` 으로 분리.

예시 (Stop 1 노트):
> "다음 단계는 codemap에서 **힌트**만 받았을 뿐, 실제 코드는 이번 세션에서 검증하지 않았습니다 — 답변에 포함시키지 않겠습니다."

### 원칙 4: 정정 명시

이전 진술이 검증으로 어긋나면 반드시 표로 정정 내역 제시. 사례:

| 처음 진술 (이론적) | 실제 (이슈 기반) |
|---|---|
| "Korean Ctrl+letter normalizer 패치 머지됨" | **PR로 close 안 됨**. 봇 자동 close. 코드에 0건. |
| "tui.ts:589 dispatch" | 실제는 `:594`. `:589`는 if-가드. |
| "직접 CLI 호출" | 정확한 이름은 `PrintMode` (`packages/coding-agent/src/modes/print-mode.ts`) |

## 발견한 함정과 우회법

### 함정 1: codemap 힌트 신뢰

**증상**: `.moai/project/codemaps/data-flow.md` 가 정확한 path:line을 줘도 라인 번호가 다를 수 있음.
**원인**: codemap 작성 시점의 코드와 현재 코드 차이.
**우회**: codemap의 path만 신뢰, line은 grep으로 재확인.

```bash
grep -n "submitValue\|onSubmit\|handleInput" packages/tui/src/components/editor.ts
```

### 함정 2: GitHub 이슈 "CLOSED" = "수정됨" 가정

**증상**: 한글 normalizer 이슈(#4099)가 CLOSED라서 "해결됨"으로 분류했으나, 실제로는 봇 자동 close.

**검증 명령**:
```bash
gh issue view 4099 --repo earendil-works/pi --json closedByPullRequestsReferences,stateReason
```

**판정 규칙**:
- `closedByPullRequestsReferences: []` + `stateReason: COMPLETED` → **봇 자동 close, 수정 미확정**
- `closedByPullRequestsReferences: [{"number": <PR#>, ...}]` → **실 수정**

이번 세션 표본:
- 한글/CJK + 성능 관련 25+ 이슈 검증
- 실 PR 링크: **2건** (#1982 → PR #2006, #4145 → PR #4165)
- 나머지: 봇 자동 close

→ **모든 이슈 인용 시 이 검증이 필수**.

### 함정 3: 이슈 본문 "patch ready" 신뢰

**증상**: #4099 본문에 "Implementation + unit tests are ready locally — happy to PR once approved" 라 적혀 있어 머지된 줄 알았음.

**원인**: 본문은 보고 시점 사실. 실제 코드 반영은 별개.

**우회**: 본문 인용 + 동시에 코드 grep 양방향 검증.
```bash
grep -rn "normalizeNonLatin\|KOREAN\|DUBEOLSIK\|hangul" packages/tui/src/ packages/coding-agent/src/
```
→ 결과 0건이면 코드에 없음 확정.

### 함정 4: 일반론으로 답하기

**증상**: 한글 입력 제약을 처음 답변 시, 이슈 검색 안 하고 "이론적 잠재 위험"만 정리. 실제로는 다수의 보고가 있었음.

**우회**: 사용자가 묘사한 시나리오 = 도메인 키워드 추출 → GitHub 이슈 검색 먼저.
```bash
gh issue list --search "korean OR hangul OR CJK OR IME OR multibyte"
```

### 함정 5: 단일 키워드 grep 누락

**증상**: `grep "vim"`만 하고 "vim 모드 없음"이라 단정할 위험.

**우회**: 동의어 + 약어 + 변형 모두 시도:
```bash
grep -rn "vi.mode\|vim.mode\|vi-mode\|vim-mode\|modal" packages/
npm view pi-vim    # 외부 패키지도 확인
```

### 함정 6: README 한 줄 인용으로 단정

**증상**: "self extensible coding agent" (`README.md:21`) 한 줄 보고 평가.

**우회**: 같은 개념의 다른 위치 인용도 같이 — `packages/coding-agent/README.md:20` "without having to fork" 가 disambiguate.

### 함정 7: 봇 자동 close 정책 모르고 결함 카운트

**증상**: 한글/CJK 이슈 12건이 모두 CLOSED라 "Pi 한글 지원 탄탄"이라 평가할 위험.

**우회**: `CONTRIBUTING.md` FAQ 직접 읽고 정책 인지. 화이트리스트 파일(`.github/APPROVED_CONTRIBUTORS`) 직접 확인 (`wc -l` = 203줄).

## 표준 검증 워크플로우

특정 주제 검증 시 다음 순서:

```
1. 사용자 질문에서 키워드 추출
   ↓
2. codemap (.moai/project/codemaps/) 빠른 스캔 — 힌트 얻기
   ↓
3. grep으로 keyword 위치 확인 (path:line)
   ↓
4. Read로 정확한 라인/맥락 확인
   ↓
5. GitHub 이슈 검색 (도메인 키워드 동의어 포함)
   ↓
6. 각 이슈 closedByPullRequestsReferences 검증
   ↓
7. 코드 grep으로 이슈 진단과 현재 상태 일치 여부 확인
   ↓
8. 외부 패키지 있으면 npm view로 메타데이터 + README 확인
   ↓
9. 답변 작성 — 모든 사실에 근거(path:line/이슈#) 첨부
   ↓
10. 검증 안 한 부분 명시
```

## 사용한 도구 카탈로그

| 도구 | 용도 | 사례 |
|---|---|---|
| `grep -rn "pattern" path/` | 키워드 위치 확인 | `grep "submitValue" packages/tui/src/` |
| `Read file path:line` | 정확한 코드 컨텍스트 | `editor.ts:534` 부근 30줄 |
| `gh issue list --search "..."` | 이슈 도메인 검색 | 한글/CJK/IME 검색 |
| `gh issue view <N> --json closedBy*` | PR 링크 검증 | #4099 → `[]` 확인 |
| `npm view <pkg>` | 외부 패키지 메타 | `npm view pi-vim` |
| `wc -l` | 파일 줄수 (정량 평가) | `APPROVED_CONTRIBUTORS = 203줄` |
| `cat .github/workflows/*.yml` | CI 정책 코드 검증 | 봇 자동 close 메커니즘 |

## 학습 노트 작성 표준

이번 세션에서 정립한 노트 구조:

```markdown
# 주제

> 학습 원칙: 모든 진술은 코드/이슈 직접 검증. path:line 인용 필수.

## Question
명확한 질문 (사용자 자신이 답해야 할)

## 검증된 사실
### 1. ...
### 2. ...
(각 사실에 path:line + 이슈# 근거)

## 분석 / 영향 표 등

## Open Questions
- [ ] 다음 검증 대상

## 다음 검증 후보
구체적 grep/read 명령

## Cross-References
다른 노트로 연결
```

## Open Questions (방법론 자체)

- [ ] codemap을 신뢰 가능한 수준으로 유지하는 방법? (자동 검증 hook?)
- [ ] 이슈가 reopen된 경우 추적 — `gh issue view --json events` 같은 필드 검토 필요
- [ ] graphify 도구의 정확도 — 이번 세션에서 거의 안 썼는데, 코드 grep과 비교 검증 필요
- [ ] AI 슬롭 검증 — 우리 답변이 "AI 슬롭"으로 간주되지 않게 하는 표준 (CONTRIBUTING.md "understand your code" 정신 반영)

## 다음 Stop에 적용할 체크리스트

Stop 2 시작 시 자동 적용:

- [ ] codemap 힌트로 시작
- [ ] 모든 path:line grep 재확인
- [ ] 추론 부분 = "검증 안 됨" 명시
- [ ] 이슈 인용 시 closedByPullRequestsReferences 매번 확인
- [ ] 사용자 시나리오 = 도메인 키워드 추출 → GitHub + npm 동시 검색
- [ ] 답변 끝에 "다음 검증 후보" 항목 명시 (Open Questions와 별도)

## Cross-References

- 메모리 (`feedback_evidence_first.md`) — 원칙 1의 영속화
- Stop 1 노트의 정정 표 → `phase-b-flow/stop-01-cli-input.md` §Surprising
- 한글 영역의 정정 사례 → `phase-c-concepts/korean-ime-friction.md` §4
- 거버넌스의 검증 함의 → `phase-c-concepts/community-governance.md` §10
