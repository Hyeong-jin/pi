# Pi Customization Study Roadmap — Design Spec

## Summary

Pi 모노레포를 사내 코딩 에이전트·하네스의 기반으로 private fork하여 본인 취향에 맞춰 깊게 커스터마이징하기 위한 **선행 학습 단계**의 로드맵을 정의한다. 학습 종료 시점에 사용자는 패키지 경계 재설계, 새 레이어 도입, 도구 카탈로그 재구성 같은 아키텍처 단위 의사결정을 자신있게 내릴 수 있어야 한다.

## Motivation

- 회사 정책상 Claude Code 직접 사용이 불가능하고, GitHub Copilot Business가 유일한 LLM 게이트웨이. Pi의 Copilot Enterprise 지원은 이미 완료(2026-05-08).
- MCP 기반 외부 통합보다 컴파일타임 native 통합이 성능·UX 면에서 우월하다고 판단. 따라서 Pi 코드를 깊게 손볼 필요가 있음.
- 임시방편 패치가 아니라 본인 취향과 워크플로우에 맞춘 **개인/팀용 코딩 에이전트**를 원함. 이를 위해 Pi 아키텍처에 대한 충분한 이해가 선행돼야 함.
- 현재 친숙도: TypeScript/Node 숙련, 에이전트·LLM 내부 구현은 처음 학습. Pi 코드베이스도 처음.

## Constraints

- 학습 단계의 종료 시점: 전체 재조립·대규모 포크 의사결정 가능한 수준 (~10-12주)
- 학습 형태: 주제별 마크다운 노트 + 작은 실험 코드 (passive 읽기 금지)
- 동반 도구: graphify (1023 노드 그래프, 2026-05-09 생성)
- 산출물 위치: `docs/study/` 누적

## Approach

세 가지 학습 구조(Layered / Flow-driven / Concept-driven) 중 **B → A → C 블렌드**를 선택. 이유:
- B(Flow-driven)로 단번에 직관 형성 — 사용자 메시지가 답변이 되는 종단 경로가 가장 본질적
- A(Layered)로 누락 영역 채워 완전성 확보
- C(Concept-driven)로 비교·판단력 형성하여 포크 의사결정 도출

각 단계당 ~3-4주.

## Phase B — Flow-Driven Study (Week 1-4)

목표: "사용자 메시지가 어떻게 답변이 되는가"의 종단 추적

### Stops

| # | 영역 | 진입 위치 | 핵심 질문 |
|---|------|----------|----------|
| 1 | CLI 입력 | `packages/tui/src/`, `packages/coding-agent/src/cli.ts` | 키 입력이 어디서 받아져 메시지로 변환되는가 |
| 2 | Agent 루프 | `packages/coding-agent/src/agent.ts` 등 | 한 turn의 정의, 도구 호출/응답 순환 |
| 3 | 컨텍스트 구성 | system prompt + tools 배열 + history 빌더 | 도구 스키마가 LLM에게 어떻게 전달되는가 |
| 4 | LLM 호출 | `packages/ai/src/providers/*` (Copilot 작업 경험 활용) | provider 선택, transformMessages, request 구조 |
| 5 | 스트리밍 | `packages/ai/src/utils/event-stream.ts` + provider stream 함수 | SSE → AssistantMessageEvent → UI 전달 |
| 6 | 도구 실행 + 안전성 | tool dispatch, 권한 체크, sandbox | 도구 결과를 LLM에 어떻게 다시 넣고, 위험 도구는 어떻게 막는가 |
| 7 | 멀티턴 종료 | agent loop exit, stop reason 처리 | 언제 멈추고 어떻게 user 입력 대기로 돌아가는가 |

### Phase B 종료 조건

- 노트 7장 (`docs/study/phase-b-flow/stop-NN-*.md`)
- 종단 시퀀스 다이어그램 1장 (`full-flow-diagram.svg` 또는 mermaid)
- 한 stop마다 작은 실험 산출물(로그, 패치, 테스트 변경) 1개

## Phase A — Layer Completion (Week 5-8)

Phase B에서 들르지 않은 영역을 패키지 단위로 보강.

| Week | 패키지 | 포커스 |
|------|--------|--------|
| 5 | `packages/ai` 미공개 영역 | transform-messages, oauth/*, models registry, generate-models 스크립트 |
| 6 | `packages/agent` | 작은 패키지 — agent 추상화 핵심을 정독 |
| 7 | `packages/coding-agent` | 도구 카탈로그, 슬래시 커맨드, 세션 지속화 |
| 8 | `packages/tui` + `packages/web-ui` | TUI(ink-style) vs React 비교 |

### Phase A 종료 조건

- 패키지별 책임 1쪽 요약 5장 (`docs/study/phase-a-layers/package-*.md`)
- 직접 그린 dependency graph 1장 (graphify 결과와 비교)

## Phase C — Conceptual Judgment (Week 9-12)

여기서 "내 포크는 어떻게 다를 것인가" 판단력 형성.

| Week | 주제 | 비교 대상 |
|------|------|----------|
| 9 | Tool design | Pi vs Claude Code vs opencode 도구 카탈로그 |
| 10 | Skill / Subagent system | Pi에는 없는 Claude Code 패턴 — 도입 여부 결정 |
| 11 | Context / Memory | 세션 지속, 프로젝트 메모리, auto-compaction |
| 12 | Synthesis | "내 포크의 4-5가지 변경 결정" 문서 작성 |

### Phase C 종료 조건

- 주제별 비교 노트 3장
- **포크 의사결정서 1장** (`docs/study/phase-c-concepts/fork-decisions.md`) — 학습 단계 최종 산출물

## Per-Topic Cycle (모든 주제에 적용)

1. **질문 1줄 정의**: 이 주제에서 알고 싶은 한 가지
2. **그래프 탐색**: `/graphify query "..."` 또는 `/graphify path A B`로 관련 노드/경로 확인
3. **핵심 파일 1-3개 정독**: 노드의 source_location 따라가서 읽기
4. **작은 실험**: 로그 주입, 테스트 수정, 작은 변경 후 결과 관찰 (1-2시간 분량)
5. **노트 작성**: 무엇을 알게 됐는가 / 의문점 / 다음 질문 / 직접 그린 다이어그램
6. **그래프에 저장**: `graphify save-result`로 학습 결과 그래프에 누적

## Directory Structure

```
docs/study/
├── README.md                       # 진척 인덱스 (체크리스트 형식)
├── phase-b-flow/
│   ├── stop-01-cli-input.md
│   ├── stop-02-agent-loop.md
│   ├── stop-03-context-building.md
│   ├── stop-04-llm-call.md
│   ├── stop-05-streaming.md
│   ├── stop-06-tool-execution.md
│   ├── stop-07-multiturn-exit.md
│   └── full-flow-diagram.svg
├── phase-a-layers/
│   ├── package-ai.md
│   ├── package-agent.md
│   ├── package-coding-agent.md
│   ├── package-tui.md
│   └── package-web-ui.md
├── phase-c-concepts/
│   ├── tool-design.md
│   ├── skill-system.md
│   ├── context-memory.md
│   └── fork-decisions.md          # 최종 의사결정서
└── experiments/
    └── (날짜별 실험 코드, 패치, 출력 dump)
```

## Companion Tools

- **graphify** (`graphify-out/graph.json`, 1023 nodes, 1568 edges, 133 communities)
  - 매 주제마다 query/path/explain로 진입점 탐색
  - 새 학습 결과는 `graphify save-result`로 누적
- **MoAI 검토 세션**: 노트 1장 끝낼 때마다 함께 검토 (이해 점검·다음 질문 도출)
- **선택적**: 큰 주제는 `/moai plan`으로 SPEC화 가능 (필수 아님)

## Success Criteria (Week 12 종료 시)

- [ ] 14-21장의 학습 노트
- [ ] 1장의 종단 데이터 플로우 다이어그램
- [ ] 1장의 패키지 의존도 그래프 (직접 그림)
- [ ] 1장의 포크 의사결정서 (`fork-decisions.md`)
- [ ] 4-5개 영역에서 "이 부분은 이렇게 바꿀 거야"가 명확

## Out of Scope (학습 단계에서 안 다룰 것)

- 실제 포크 코드 변경 (학습 후 별도 SPEC)
- 사내 도구 통합 구현 (포크 의사결정 후 SPEC)
- UI 재설계 (포크 의사결정에 포함될 수 있으나 구현은 후속 작업)
- Distribution / packaging 전략 (학습 단계 끝난 후 결정)

## Risks

- **시간 추정의 부정확성**: 주당 투자 시간이 변동되면 12주가 16주~20주로 늘어날 수 있음. 일정은 가이드일 뿐, phase 종료 조건이 진짜 기준.
- **그래프 품질**: graphify의 INFERRED 엣지가 잘못된 가정을 줄 수 있음. 코드 직접 확인을 항상 우선.
- **목표 표류**: 학습 중 흥미로운 영역 발견 시 다른 길로 새는 위험. 매주 README.md의 진척 인덱스로 자기 점검.

## Dependencies

- 어제 머지된 GitHub Copilot Enterprise 지원 (학습 중 실제 LLM 호출 가능해야 실험 의미)
- graphify 그래프 (`graphify-out/graph.json`, 어제 생성) — 학습 중 갱신
- 본인의 주당 시간 투자 (가이드: 8-12시간/주)

## Migration Path

학습 단계가 끝나면:
1. `fork-decisions.md`를 별도 SPEC으로 분리하여 본격 포크 작업 시작
2. 각 결정을 SPEC-FORK-XXX 형태로 관리
3. moai-adk의 plan/run/sync 워크플로우로 실제 변경 진행
