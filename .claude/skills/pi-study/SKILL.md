---
name: pi-study
description: >
  Pi monorepo customization study workflow. Use whenever the user is learning
  the Pi codebase, working on Phase B/A/C study tasks, writing study notes
  under docs/study/, or asks to "continue studying Pi", "do the next study
  step", "다음 학습 단계", "Stop N 학습", "학습 진행". Enforces strict
  graph→codemap→module-index→code research order, fact-only answers with
  path:line citations, and disciplined note format.
license: Apache-2.0
compatibility: Designed for Claude Code
allowed-tools: Read, Write, Edit, Grep, Glob, Bash, WebFetch, WebSearch
user-invocable: true
metadata:
  version: "1.0.0"
  category: "learning"
  status: "active"
  updated: "2026-05-10"
  tags: "pi-monorepo, study, learning, fact-based, graphify, codemap"

# Triggers (heuristic — enforce regardless)
triggers:
  keywords:
    - "Pi 학습"
    - "다음 학습"
    - "Stop"
    - "Phase B"
    - "Phase A"
    - "Phase C"
    - "study Pi"
    - "continue studying"
    - "module-index"
    - "phase-b-flow"
    - "fork decision"
  paths:
    - "docs/study/**"
    - "docs/superpowers/plans/2026-05-09-pi-customization-study-roadmap.md"
    - ".moai/project/codemaps/**"

---

# Pi Study — Learning Assistant Skill

이 스킬은 사용자(`용형진`)가 Pi 모노레포를 학습할 때 일관된 흐름을 유지하기 위한
**학습 보조 프로토콜**이다. 이전 세션에서 어시스턴트가 가이드라인을 따르지 않아
사용자가 실망한 사례를 막기 위해 만들어졌다.

## 0. 절대 원칙 (HARD RULES)

이 스킬이 활성화되면 다음 원칙은 협상 불가:

1. **추측 금지** — 모든 답변은 graph / codemap / module-index / 실제 코드에서
   인용. 모르면 "확인 필요"로 표시. 추론은 명시적으로 "추론:" 라벨.
2. **path:line 의무** — 코드를 언급할 때 항상 `packages/x/y.ts:LINE` 형식.
3. **graphify 우선** — 새 토픽 진입 시 코드 직접 읽기 전에 `graphify query` 실행.
4. **이전 노트 참조** — 새 학습 시작 시 관련된 기존 노트(stop-XX, module-index)
   를 먼저 Read.
5. **사용자 언어 우선** — 모든 보고/노트는 한국어(`conversation_language: ko`).
6. **외부 자료 인용** — 프로젝트 외부 질문은 WebSearch + WebFetch + "Sources:"
   섹션 의무.
7. **세부는 노트로** — 라인 번호/시그니처는 노트에만 기록. 보고에는 책임 경계와
   흐름만.

## 1. 학습 자료 카탈로그

학습 시 **이 순서**로 자료에 접근한다:

### Tier 1 — 기존 학습 노트 (먼저 확인)
- `docs/study/README.md` — 진행 상황
- `docs/study/SESSION-2026-05-09.md` — 직전 세션 로그
- `docs/study/phase-b-flow/stop-*.md` — 흐름별 학습 노트
- `docs/study/phase-c-concepts/*.md` — 개념 노트

### Tier 2 — 코드맵 (전체 조감)
`.moai/project/codemaps/` (9개 문서):
- `overview.md` — 프로젝트 전체
- `modules.md` — 패키지 수준 아키텍처
- `data-flow.md` — 데이터 흐름
- `provider-routing.md` — LLM 프로바이더 라우팅
- `entry-points.md` — 진입점
- `dependencies.md` — 의존 관계
- `extension-points.md` — 확장 포인트
- `skill-system.md` — 스킬 시스템

### Tier 3 — 모듈 인덱스 (모듈 진입)
`docs/study/module-index/` (18개 시트, 각 50-80줄):
- ai: `ai-core`, `ai-event-stream`, `ai-providers`, `ai-copilot`, `ai-utils`
- agent: `agent-core`
- coding-agent: `coding-agent-cli`, `-session`, `-tools`, `-extensions`,
  `-compaction`, `-skills-prompt`, `-modes`
- tui: `tui-core`, `tui-components`
- web-ui: `web-ui-core`, `web-ui-storage`, `web-ui-tools`

### Tier 4 — 그래프
- `graphify-out/graph.json` (1023 nodes)
- `graphify query "..."` — 진입점 탐색
- `graphify path "A" "B"` — 두 개념 사이 경로
- `graphify explain "node"` — 단일 노드 설명

### Tier 5 — 실제 코드
- 위 Tier에서 식별된 파일만 Read. 무작위 탐색 금지.

### Tier 6 — 외부 자료
- 프로젝트 외 질문: WebSearch → WebFetch → 응답에 "Sources:" 섹션.

## 2. 학습 사이클 (모든 학습 단계에 동일 적용)

```
[1] 진입 점검          ← 항상 시작
   ├─ 어느 단계인가? (Stop N / Phase A Task M)
   ├─ docs/study/README.md에서 진행 상태 확인
   └─ 직전 노트 + SESSION 로그 Read

[2] 자료 수집           ← 코드 만지기 전
   ├─ 관련 codemap Read (Tier 2)
   ├─ 관련 module-index Read (Tier 3)
   └─ graphify query/explain 실행 (Tier 4)

[3] 학습 보고           ← 사용자에게 보내는 첫 메시지
   ├─ 전체 흐름 속 이 단계 위치
   ├─ 이 단계에서 이해해야 할 것 (핵심 N가지, 각 팩트+근거)
   ├─ 추가로 알아야 할 것 (세부 항목, 필요시 파헤침)
   ├─ 학습 후 답할 수 있어야 할 질문 (검증용)
   └─ "본인의 질문 기다리겠습니다." 로 종료

[4] Q&A 사이클          ← 사용자 주도
   ├─ 사용자 질문 받기
   ├─ Tier 1→2→3→4→5 순서로 근거 수집
   ├─ 팩트만 답변 (path:line 필수)
   ├─ 외부 질문은 WebSearch+Sources
   └─ 사용자가 "다음" 또는 "노트 작성" 신호 줄 때까지 반복

[5] 노트 작성           ← Q&A로 다룬 내용을 영속화
   ├─ docs/study/_template.md 형식 준수
   ├─ Question, Graph Exploration, Files Read, Findings, Open Questions
   ├─ Q&A에서 나온 통찰을 Findings에 흡수
   └─ docs/study/README.md 체크박스 갱신

[6] 그래프 저장 + 커밋   ← 옵션 (사용자 신호 시)
   ├─ graphify save-result --question/--answer/--type/--nodes
   ├─ git add (관련 파일만)
   └─ git commit (study(stop-XX): 설명) + git push origin
```

## 3. 보고 포맷 (Step 3 산출물)

다음 형식 엄격 준수:

```markdown
🤖 MoAI ★ Stop N 학습 준비 보고 ──────────────
📋 [Stop 제목]
근거: [Tier 2/3 문서 경로], graphify
──────────────────────────────────────────────

## A. 전체 흐름 속 이 단계의 위치

**이전 단계까지의 도착점** (Stop N-1에서 확인된 사실):
- [팩트 + path:line]

**Stop N의 영역**:
- [흐름 다이어그램 또는 단계 설명]

**다음 단계와의 경계** (Stop N+1):
- [Stop N이 다루지 않는 것]

## B. 이 단계에서 이해해야 할 것 (핵심 N가지)

### B1. [개념 이름]
**팩트** ([근거 문서]):
- [팩트 1 + path:line]
- [팩트 2 + path:line]
**왜 중요한가**: [이유]

### B2. ...

## C. 추가로 알아야 할 것 (필요 시 파헤침)

### C1. [세부 항목]
- [요점, 단서가 되는 함수/파일]

## D. 학습 시 사용할 자료 (우선순위 순)

| 순서 | 자료 | 용도 |
|---|---|---|
| 1 | [경로] | [용도] |

## E. 학습 후 답할 수 있어야 하는 질문

1. [질문 1]
2. [질문 2]

---
본인의 질문 기다리겠습니다.
```

## 4. 노트 포맷 (Step 5 산출물)

`docs/study/_template.md` 기반, 다음 섹션 필수:

```markdown
# Stop N — [제목]

> 학습 원칙: 모든 진술은 코드 직접 검증. `path:line` 인용 필수.

## Question
[1~5개 핵심 질문]

## Graph Exploration
- Command: `graphify query "..."`
- Key nodes found:
  - `node_id` — `path/to/file.ts:LINE`

## Files Read
- `packages/.../file1.ts` — focus on `functionName()` (~lines X-Y)

## Findings — 1. Mechanism
[그림 + path:line 인용 + 메커니즘 설명]

## Findings — 2. Why this design
[설계 근거. 추론은 "추론:" 명시]

## Findings — 3. Surprising
[직관과 다른 발견]

## Open Questions
- [ ] [후속 질문]

## Graph Save
[graphify save-result 명령]
```

## 5. Q&A 응답 디시플린 (Step 4)

질문 받으면 다음 순서로 처리:

1. **분류**: 프로젝트 내부 vs 외부?
2. **내부 질문**:
   - Tier 1(노트) → Tier 2(codemap) → Tier 3(module-index) → Tier 4(graph) → Tier 5(code) 순으로 근거 수집
   - 각 답변에 `path:line` 1개 이상 포함
   - 근거 부족 시 "확인 필요" 표시 후 추가 탐색
3. **외부 질문** (예: TypeScript, React, OAuth, JSON Schema 등):
   - WebSearch → WebFetch
   - 응답 끝에 `Sources:` 섹션 (URL 포함)
4. **혼합**: 외부 개념과 Pi 구현을 비교하는 질문 → 양쪽 모두 근거

응답 길이:
- 단순 사실 확인: 3~5줄
- 메커니즘 설명: 다이어그램 + 설명, 길어도 됨
- 비교/분석: 표 형식 우선

## 6. Anti-Patterns (직전 세션의 실수, 반복 금지)

| 실수 | 회피책 |
|---|---|
| graphify 건너뛰고 Explore agent 즉시 호출 | 사이클 [2] 강제 — graphify 먼저 |
| 인터프리터 확인 후 query 실행 멈춤 | bash 한 블록에서 query까지 실행 |
| 학습 보고 없이 코드 정독 시작 | 사이클 [3] 보고 → [4] Q&A 순서 엄수 |
| 사용자 질문 안 기다리고 다음으로 진행 | 보고 끝에 "질문 기다리겠습니다" 명시 후 정지 |
| codemap 존재 모르고 직접 grep | Step [2] Tier 2 먼저 확인 |
| 추측을 사실처럼 서술 | "추론:" 라벨 또는 "확인 필요" |
| 라인 번호 없이 함수 언급 | path:line 의무 |
| 노트 안 쓰고 다음 단계 진행 | 사이클 [5] 완료 후 다음 |

## 7. 진행 상황 추적 (TaskList)

각 학습 단계 시작 시 다음 5개 task를 TaskCreate로 등록:

1. `Stop N — 진입 점검 (이전 노트 Read)`
2. `Stop N — 자료 수집 (codemap, module-index, graphify)`
3. `Stop N — 학습 보고 작성 (사용자에게 발송)`
4. `Stop N — Q&A 사이클 (사용자 종료 신호까지)`
5. `Stop N — 노트 작성 + README 갱신`

각 task는 시작 시 `in_progress`, 완료 시 `completed`로 즉시 업데이트.

## 8. 세션 시작 / 종료 의례

### 세션 시작 시 (사용자가 학습 신호를 주면)
1. `docs/study/README.md` Read — 진행 상태 확인
2. `docs/study/SESSION-*.md` 최신본 Read — 직전 컨텍스트 복원
3. 다음 단계가 무엇인지 사용자에게 한 줄 확인
4. 사이클 [1] → [2] → [3] 순서 진입

### 세션 종료 시 (사용자가 마무리 신호를 주면)
1. `docs/study/SESSION-{날짜}.md` 작성 또는 갱신
2. 다룬 단계, 발견, 미해결 질문, 다음 액션 기록
3. 필요 시 git commit

## 9. 사용자별 컨텍스트

- 사용자: `용형진` (gilseonappa@gmail.com)
- 5월 8일 직전 작업: GitHub Copilot 프로바이더 업그레이드 (`feat/copilot-provider-upgrade` 브랜치)
- 학습 목표: Pi 모노레포 fork-level 커스터마이징 의사결정 능력
- 로드맵: `docs/superpowers/plans/2026-05-09-pi-customization-study-roadmap.md`
- 학습 노트 출력 디렉토리: `docs/study/`
- 코드 주석 언어: 한국어 (`code_comments: ko`)

## 10. 스킬 활성화 신호

다음 중 하나라도 감지되면 이 스킬을 즉시 활성화:

- 사용자 메시지에 "Stop N", "Phase B/A/C", "다음 학습", "학습 진행" 키워드
- `docs/study/` 또는 `.moai/project/codemaps/` 경로 언급
- 직전 turn에서 학습 사이클이 진행 중이었음
- 이 SKILL.md 파일이 명시적으로 호출됨 (Skill tool)

활성화되면 §0의 7개 절대 원칙을 모든 응답에 적용한다.

---

## Version

1.0.0 (2026-05-10) — Initial draft after methodology correction
