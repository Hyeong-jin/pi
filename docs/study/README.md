# Pi Customization Study — Progress Index

Roadmap: 3-phase blended curriculum (B → A → C), ~10-12 weeks.

- Spec: [../superpowers/specs/2026-05-09-pi-customization-study-roadmap-design.md](../superpowers/specs/2026-05-09-pi-customization-study-roadmap-design.md)
- Plan: [../superpowers/plans/2026-05-09-pi-customization-study-roadmap.md](../superpowers/plans/2026-05-09-pi-customization-study-roadmap.md)

## Quick Reference

모듈별 빠른 참조 시트 — 학습 중 특정 모듈 구조를 빠르게 확인할 때 사용.

- [Module Index](module-index/README.md) — 18개 모듈 시트 (각 50-80줄)
- Phase A 학습 전에 해당 패키지 시트를 미리 읽으면 컨텍스트 절약
- 예: Task 10 (agent package) 학습 전 → `module-index/agent-core.md` 먼저 Read

## 학습 보조 스킬

학습 진행 시 일관된 흐름 유지를 위해 `pi-study` 스킬 사용:
- 위치: `.claude/skills/pi-study/SKILL.md`
- 활성화: "Stop N", "다음 학습", "Phase A/B/C", `docs/study/` 언급 시 자동
- 강제 사이클: 진입 점검 → 자료 수집(codemap→module-index→graphify) → 학습 보고 → Q&A → 노트 작성

## 세션 로그

- [SESSION-2026-05-09.md](SESSION-2026-05-09.md) — Stop 3 완료, 학습 방법론 재정립

## Status

### Phase B — Flow-Driven (Week 1-4)

- [x] Task 0: Study scaffold and progress index
- [x] Task 1: Stop 1 — CLI Input → `phase-b-flow/stop-01-cli-input.md`
- [x] Task 2: Stop 2 — Agent Loop → `phase-b-flow/stop-02-agent-loop.md` (2a/2b/2c로 분할)
- [x] Task 3: Stop 3 — Context Building → `phase-b-flow/stop-03-context-building.md`
- [ ] Task 4: Stop 4 — LLM Call → `phase-b-flow/stop-04-llm-call.md`
- [ ] Task 5: Stop 5 — Streaming → `phase-b-flow/stop-05-streaming.md`
- [ ] Task 6: Stop 6 — Tool Execution + Safety → `phase-b-flow/stop-06-tool-execution.md`
- [ ] Task 7: Stop 7 — Multi-turn Exit → `phase-b-flow/stop-07-multiturn-exit.md`
- [ ] Task 8: Phase B Synthesis — Full Flow Diagram → `phase-b-flow/full-flow-diagram.mmd`

### Phase A — Layered (Week 5-8)

- [ ] Task 9: ai package extras → `phase-a-layers/package-ai-extras.md`
- [ ] Task 10: agent package → `phase-a-layers/package-agent.md`
- [ ] Task 11: coding-agent package → `phase-a-layers/package-coding-agent.md`
- [ ] Task 12: tui + web-ui packages → `phase-a-layers/package-tui-and-web-ui.md`
- [ ] Task 13: Phase A Synthesis — Hand-drawn Dependency Graph → `phase-a-layers/dependency-graph.mmd`

### Phase C — Concept-Driven (Week 9-12)

- [ ] Task 14: Tool design comparison → `phase-c-concepts/tool-design.md`
- [ ] Task 15: Skill / Subagent comparison → `phase-c-concepts/skill-system.md`
- [ ] Task 16: Context / Memory comparison → `phase-c-concepts/context-memory.md`
- [ ] Task 17: Fork decisions synthesis → `phase-c-concepts/fork-decisions.md`

## Cycle reminder

For every Phase B/A/C task:

1. Define question (1 line)
2. Graph exploration (`/graphify query` or `/graphify path`)
3. Files read (1-3, focused)
4. Small experiment (~1-2 hours)
5. Note (fill in `_template.md` sections)
6. Save to graph (`graphify save-result`)
