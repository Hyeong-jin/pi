# 커뮤니티 거버넌스 — Pi의 기여 정책과 영향

> 학습 원칙: 정책 문서/CI 코드/실제 화이트리스트 파일 직접 검증. `path:line` 인용 필수.

## Question

Pi의 신규 기여자 자동 close 정책은 어떻게 작동하는가? 명시된 이유는 무엇이고 우리에게 어떤 함의가 있는가? "CLOSED ≠ 수정됨"의 메커니즘은 정확히 무엇인가?

## 검증된 사실

### 1. 명시 정책 (`CONTRIBUTING.md` 검증)

핵심 인용 (`CONTRIBUTING.md:13-26`):

> **The One Rule**: You must understand your code. If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.
>
> Using AI to write code is fine. **Submitting AI-generated slop without understanding it is not.**
>
> **Contribution Gate**: All issues and PRs from new contributors are auto-closed by default.
>
> Issues submitted Friday through Sunday are not reviewed.
>
> Maintainers review auto-closed issues daily and reopen worthwhile ones.
>
> Approval happens through maintainer replies on issues:
> - `lgtmi`: your future issues will not be auto-closed
> - `lgtm`: your future issues and PRs will not be auto-closed
>
> **`lgtmi` does not grant rights to submit PRs. Only `lgtm` grants rights to submit PRs.**

PR 정책 (`CONTRIBUTING.md:50`):
> Do not open a PR unless you have already been approved with `lgtm`.

차단 정책 (`CONTRIBUTING.md:42-46`):
> If you ignore this document twice, or if you spam the tracker with agent-generated issues, **your GitHub account will be permanently blocked**.
> If you send a large volume of issues through automation, your GitHub account will be permanently blocked. **No taksies backsies.**

### 2. CI 코드 검증

**`.github/workflows/issue-gate.yml`**:
- Trigger: `on: issues: types: [opened]`
- Logic:
  - 작성자가 봇이 아닌지 체크
  - 작성자가 `.github/APPROVED_CONTRIBUTORS` 화이트리스트에 있는지 확인
  - 화이트리스트에 없으면 → 자동 close
- 추가 조건 (변수 검증):
  ```js
  const issueCreatedDay = new Date(context.payload.issue.created_at).getUTCDay();
  const isFridayThroughSunday = issueCreatedDay === 5 || issueCreatedDay === 6 || issueCreatedDay === 0;
  ```
  → **금/토/일(UTC)** 작성된 이슈는 봇 메시지에서 명시적 거름 표시

**`.github/workflows/approve-contributor.yml`**:
```js
if (/\blgtmi\b/i.test(commentBody)) { ... }       // line 34
else if (/\blgtm\b/i.test(commentBody)) { ... }   // line 36
```
→ 메인테이너가 `lgtmi`/`lgtm` 코멘트 → APPROVED_CONTRIBUTORS 자동 추가
→ `lgtmi` → "issue" capability, `lgtm` → "pr" capability

### 3. 화이트리스트 파일 (검증)

`wc -l .github/APPROVED_CONTRIBUTORS` → **203줄** (헤더 5줄 제외 약 198명)

형식:
```
# GitHub handles approved to bypass contribution auto-close
# Format: <username> <capability>
# capability:
#   issue  future issues stay open
#   pr     future issues and PRs stay open

herrnel pr
julien-c pr
barapa pr
...
```

### 4. 봇 코멘트 형식 (실제 출력 검증)

이슈 #4099 코멘트:
> "This issue was auto-closed. All issues from new contributors are auto-closed by default. **Issues submitted Friday through Sunday are not reviewed.** If this is urgent, ask on Discord. Maintainers review auto-closed issues daily and reopen worthwhile ones."

→ 코드(`isFridayThroughSunday`)와 일치.

### 5. 명시된 정책 이유 (FAQ)

`CONTRIBUTING.md:79-96` FAQ:

> **Why are new issues and PRs auto-closed?**
> pi receives **more issues than the maintainers can responsibly review** in real time. Many reports do not meet the quality bar in this guide or do not follow CONTRIBUTING.md. Some are **slung at the repository mindlessly via an agent** instead of being reviewed and shaped by the person submitting them. Auto-closing creates a buffer so maintainers can review the tracker on their own schedule and reopen the issues that meet the quality bar.
>
> **Why are weekend issues not reviewed?**
> Maintainers need uninterrupted time away from the issue tracker.
>
> **Why do some issues get no reply?**
> A reply is maintenance work too. Low-signal issues, unclear reports, duplicates, and issues that do not follow this guide may be closed without discussion.
>
> **Why not let AI triage everything?**
> AI can help group duplicates, summarize reports, and spot missing information. It is not trusted to make final maintainer decisions. Polished AI-generated issues can still be wrong, misleading, or expensive to investigate. Human review remains the final gate.
>
> **Is this hostile to contributors?**
> No. It is a guardrail against burnout and tracker spam. Short, concrete, reproducible issues are welcome. Thoughtful contributions are welcome. **Automated slop, entitlement, and large volumes of low-effort reports are not.**

### 6. 정책 평가 — 정량적

| 메트릭 | 값 | 의미 |
|---|---|---|
| 화이트리스트 등록자 | 198명 | 진짜 진입 장벽 |
| 봇 자동 close 비율 (이번 세션 표본) | 12개 한글/CJK 이슈 중 11개 (92%) | 일반 신규 기여자는 거의 모두 거름 |
| 정책 명시 이유 | 3가지 (AI 슬롭/처리능력/번아웃) | FAQ로 투명 |
| 회피 채널 | Discord | 비공식, 가용성 의존 |

### 7. "CLOSED ≠ 수정됨" 메커니즘

봇 자동 close되면 GitHub 이슈 상태는 `CLOSED`로 바뀜. 그러나 PR과 무관하게 close되므로 `closedByPullRequestsReferences` 필드는 빈 배열.

검증 명령:
```bash
gh issue view <N> --repo earendil-works/pi --json closedByPullRequestsReferences,stateReason
```

결과 해석:
- `[]` + `stateReason: COMPLETED` → 봇 자동 close. **수정 여부 미확정**.
- `[{"number": <PR#>, ...}]` → 실제 PR이 close. 수정됨.

이번 세션 표본 결과 (한글/CJK + 성능 관련 25+ 이슈 검증):
- 봇 자동 close: 22+ 건
- PR 링크 있는 close: **2건** (#1982 → PR #2006, #4145 → PR #4165)
- → 약 9% 만이 실제 수정으로 이어짐

### 8. 한국 사용자 시간대 추가 함정

| 한국 시간 | UTC | 봇 처리 |
|---|---|---|
| 금요일 09:00~24:00 | 금요일 00:00~15:00 | **거름** |
| 토요일 종일 | 금/토 (UTC) | **거름** |
| 일요일 종일 | 토/일 (UTC) | **거름** |
| 월요일 00:00~09:00 | 일요일 15:00~24:00 | **거름** |

→ 한국 사용자가 평일 외 시간(주말/심야)에 이슈 작성하면 자동 거름 비율이 더 높음.

### 9. 통과 경로 (정책 문서 명시)

| 목표 | 방법 |
|---|---|
| 이슈만 등록 (`lgtmi`) | 좋은 첫 이슈 작성 → Discord에서 메인테이너에게 노출 → `lgtmi` 받기 |
| PR 보내기 (`lgtm`) | 위 + 추가로 `lgtm` 받기. 승인 전엔 PR 금지 (`CONTRIBUTING.md:50`) |
| Quality bar (`CONTRIBUTING.md:32-40`) | 한 화면 분량, 자기 목소리, 명확한 버그/요청, 왜 중요한지, 직접 구현 의사 명시 |
| PR 검증 (`CONTRIBUTING.md:54-62`) | `npm run check && ./test.sh` 모두 통과. CHANGELOG.md 수정 금지 |

### 10. 우리(Pi 사용자)에게 의미

| 함의 | 영향 |
|---|---|
| "CLOSED"가 곧 "수정됨"이 아님 | 모든 이슈 인용 시 `closedByPullRequestsReferences` 확인 필수 |
| 결함이 보고되어도 봇 자동 close → 잊혀질 가능성 | upstream 의존 말고 **포크 또는 회피책** 준비 |
| 한국 시간대 사용자 추가 함정 | 평일 UTC 평일에 작성 시도 |
| 정책 자체는 합리적이나 마찰 큼 | 다른 인기 OSS와 비교해도 강한 정책 |

### 11. 정책 평가 (객관적)

**장점**:
- 메인테이너 번아웃 방지
- AI 슬롭 차단
- 정책이 문서로 명시되어 투명
- 봇이 자동 처리해 사람의 일관성 의존 없음

**단점**:
- 좋은 보고도 봇이 일단 close → 메인테이너가 놓치면 영원히 묻힘
- 한국 등 특정 시간대 작성자가 더 자주 거름
- 신규 기여자 진입 마찰 큼
- Discord 가용성에 의존

**비교**: 화이트리스트 + 봇 자동 close는 OSS에서 **드문 강한 정책**. 대부분 OSS는 라벨 부여만 하고 사람 트리아지.

### 12. 실용 권고 (검증 기반)

| 시나리오 | 권고 |
|---|---|
| Pi 결함 발견 시 | **GitHub 이슈보다 Discord 먼저** — 봇 우회 |
| 한글/IME 패치 PR 보내고 싶음 | 1) Discord에 진단 + 코드 일부 공유 → 2) 메인테이너 `lgtmi` 받기 → 3) 좋은 이슈 작성 → `lgtm` 유도 → 4) PR |
| 시간 들이기 싫음 | **Pi를 포크해서 사용**, upstream 신경 안 씀 |
| upstream 동향 trace | `closedByPullRequestsReferences` 비어 있으면 봇 auto close — 진짜 수정 여부는 코드 grep 필수 |

## Open Questions

- [ ] Discord에서 메인테이너에게 노출되는 정확한 채널/방법? (`CONTRIBUTING.md`에 링크만)
- [ ] `lgtmi`/`lgtm` 받은 이후에도 quality bar 안 맞으면 다시 거름? (정책 추가 검증)
- [ ] 봇 자동 close된 이슈 중 메인테이너가 reopen하는 비율? (이번 세션 표본 0건이지만 통계 미확보)
- [ ] 우리 한글 normalizer 패치를 upstream에 보내는 비용 vs 포크 유지 비용?
- [ ] CONTRIBUTING.md 정책이 도입된 시점/배경? (이전 정책과 비교)

## 다음 검증 후보

1. `.github/workflows/openclaw-gate.yml` — openclaw 관련 추가 거름 메커니즘
2. `.github/workflows/pr-gate.yml` — PR 거르는 추가 정책
3. APPROVED_CONTRIBUTORS 추가 패턴 — git log로 누가 어떻게 추가됐는지
4. 메인테이너 식별 (commit author/CODEOWNERS)
5. Discord 채널 구조 — 한글 사용자 통과 사례

## Cross-References

- 한글 normalizer가 `lgtm` 못 받아 묻힌 사례 → `korean-ime-friction.md` §4
- 우리가 인용한 모든 이슈의 `closedBy*` 검증 결과 → 각 영역 노트
- "포크 vs upstream" 의사결정 입력 → `extension-vs-fork-boundary.md`
- 검증 방법론 (왜 이 검증이 필수인가) → `experiments/task-01/methodology.md` §closedBy
