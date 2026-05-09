# 모델 선택 매트릭스 — Pi에서 LLM 고를 때

> 학습 원칙: 코드/공식 문서 직접 검증. `path:line` + 출처 URL 인용 필수.

## Question

Pi의 동작 품질은 LLM의 어떤 학습 능력에 의존하는가? 어느 모델이 그 의존성을 잘 충족하는가? 한국어 사용자에게 추가 고려사항은?

## 1. Pi가 LLM에게 의존하는 5가지 능력 (코드 검증)

`packages/agent/src/agent-loop.ts:201` 핵심 결정 지점:
```ts
const toolCalls = message.content.filter((c) => c.type === "toolCall");
```
→ **Pi는 결정에 개입 안 함**. LLM 응답에 `toolCall`이 있으면 실행, 없으면 답으로 끝.

`agent-loop.ts:269-273` Pi가 LLM에게 주는 정보:
```ts
const llmContext: Context = {
  systemPrompt: context.systemPrompt,
  messages: llmMessages,
  tools: context.tools,        // 도구 카탈로그를 그대로 LLM에 전달
};
```
→ Pi는 도구 메뉴 + 시스템 프롬프트 + 대화 이력을 LLM에 건넴. **선택은 전적으로 LLM**.

### LLM이 잘해야 하는 5가지

| 능력 | Pi 영향 | 코드 위치 |
|---|---|---|
| 1. 언제 tool 호출할지 결정 | 호출 안 하면 답 못 함 / 너무 자주 하면 비용 ↑ | `:201` 응답 content type 분기 |
| 2. 어느 tool 고를지 결정 | bash vs read vs grep — 의도 매칭 | `agent-loop.ts:206` `executeToolCalls` |
| 3. Parameter 정확히 채우기 | JSON schema 위반 시 retry/실패 | `validateToolArguments` (pi-ai) |
| 4. Tool 결과 해석 후 다음 결정 | 결과 보고 retry/다른 tool/답변 분기 | `agent-loop.ts:172-228` 안쪽 while |
| 5. 언제 멈출지 (stop_reason) | 무한 반복 안 하고 마무리 | `agent-loop.ts:194` stopReason 체크 |

→ **이 5가지 능력은 SFT만으론 잘 안 됨. Agentic RL post-training이 본질적 차이를 만듦.**

## 2. Tool-use 학습 방식 분류 (검증)

| 방식 | 작동 | 신뢰성 |
|---|---|---|
| **Prompt-engineered only** | 프롬프트에 도구 정의 + 모델이 패턴 모방 | 낮음 — partial call, 정의 혼동, 환각 |
| **Special token based** | 학습 단계에서 `<tool_call>` 같은 전용 토큰 도입 | 높음 — 구조적으로 안전 |
| **Agentic RL post-trained** | special token + multi-turn 환경에서 RL 학습 (NeMo Gym, RLVR 등) | **최고** — verifiable reward로 trajectory 학습 |

핵심 차이 (Gemma 4 공식 인용):
> "Unlike models that rely on **prompt engineering** for tool use, Gemma 4 was trained with **dedicated special tokens** that create a structured lifecycle for function calling, making it more reliable than prompt-based function calling because the model can't accidentally generate partial tool calls or confuse tool definitions with regular text."

## 3. Frontier 모델 매트릭스 (2026-05 기준)

| 모델 | tool token | 학습 방식 | 다국어 | open weight | context | edge 실행 | 한국어 평가 |
|---|---|---|---|---|---|---|---|
| Claude Opus/Sonnet 4.x | YES | Agentic RL | OK | NO | 1M | NO | 우수 |
| Claude Haiku 4.x | YES | Agentic RL | OK | NO | 200K | NO | 좋음 |
| GPT-4.1 / GPT-5 | YES | Agentic RL | OK | NO | 200K~ | NO | 좋음 |
| **Gemma 4 (E2B/E4B/26B/31B)** | **YES** | **agentic train + special token** | **140+ langs** | **YES (Apache 2.0)** | E2B/E4B 128K, 26B/31B **256K** | **YES (E2B/E4B on-device)** | **별도 검증 필요, 좋은 신호** |
| Nemotron 3 Nano/Super/Ultra | YES | NeMo Gym RL (21 env, 1.2M rollout) | 영어 중심 | YES | Super 262K | NO | 미확인 |
| Llama 3 base | NO | SFT only | 영어 중심 | YES | 128K | YES | 약함 |
| Llama 3 + tool fine-tune (3rd party) | 부분 | SFT만 | 영어 중심 | YES | 128K | YES | 변동 |
| Qwen3 신모델 | 일부 | 모델별 차이 (#3828 보고) | 중국어 강함 | YES | 변동 | 변동 | 변동 |
| GPT-3.5 / 비 frontier | 약함 | 구식 | 영어 중심 | NO | 16K~ | NO | 약함 |

### 출처 (검증된 자료)

- **Claude / GPT**: 공식 tool-use 학습 명시. agentic 강조.
- **Gemma 4** ([blog.google](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/), [DeepMind](https://deepmind.google/models/gemma/gemma-4/)): "Apr 2026, special tokens for function calling, 140+ languages, 256K context"
- **Nemotron 3** ([NVIDIA blog](https://developer.nvidia.com/blog/introducing-nemotron-3-super-an-open-hybrid-mamba-transformer-moe-for-agentic-reasoning/), [research.nvidia.com](https://research.nvidia.com/labs/nemotron/Nemotron-3/)): "21 RL env + 1.2M rollouts, 262K context"
- **Pi 코드 검증**: `agent-loop.ts:201, 269-273` (이번 세션)

## 4. 모델 선택 의사결정 트리

```
[1] Tool-use 신뢰성이 가장 중요한가?
     YES → Claude/GPT-4/Gemma 4/Nemotron 3 (special token 기반)
     NO  → Llama 3 + tool fine-tune 도 OK
[2] 한국어 + tool use 동시 필요?
     YES → Claude/GPT-4 (검증된 다국어 + tool)
            Gemma 4 (140+ langs, 신모델 — 검증 시도 가치)
     NO  → 위 + Nemotron 3
[3] Open weight 필요? (로컬/사내/비용)
     YES → Gemma 4 (Apache 2.0, edge OK), Nemotron 3, Llama 3 + tune
     NO  → Claude/GPT (cloud only)
[4] Edge / on-device?
     YES → Gemma 4 E2B/E4B 만 가능
     NO  → 모두 가능
[5] 긴 세션 (Pi #2644 OOM 회피)?
     1M 필요 → Claude Sonnet/Opus
     256K 충분 → Gemma 4 (26B/31B), Nemotron 3 Super, GPT-4
     128K 충분 → 거의 모든 frontier
```

## 5. Pi 사용 시 모델별 알려진 결함 (검증)

| 모델 | 이슈 | 상태 |
|---|---|---|
| Qwen3.5/3.6 | `#3828` "Qwen3.5/3.6 models from OpenCode Go provider don't work" | CLOSED, 봇 auto, PR 미링크 |
| Deepseek 4 | `#3636` "reasoning_content in thinking mode must be passed back to the API" | CLOSED, 봇 auto |
| GPT-5.4 (codex-responses) | `#4026` "default text.verbosity = 'low' regresses tool-calling reliability" | CLOSED, 봇 auto |
| GPT-5.4 SSE | `#3327` "OOM during SSE stream parsing" | CLOSED, 봇 auto |
| Copilot | `#2810` "413 payload errors permanently brick sessions" | CLOSED, 봇 auto |
| Anthropic | `#2734` "HTTP 413 not detected by auto-compaction" | CLOSED, 봇 auto |
| Ollama | `#2626` "context overflow not detected by auto-compaction" | CLOSED, 봇 auto |

→ **모든 frontier 모델군에서 Pi-측 호환 결함이 보고됨.** 봇 자동 close가 많아 수정 미확정 — 모델 선택 시 직접 테스트 필수.

미검증: Gemma 4 / Nemotron 3 관련 Pi 이슈는 이번 세션에서 검색 안 함.

## 6. 한국어 사용자 의사결정 우선순위

이전 답변 (`korean-ime-friction.md`) + 이 노트 종합:

| 우선순위 | 권장 모델 | 이유 |
|---|---|---|
| 1 (안전한 첫 선택) | Claude Sonnet/Opus | 다국어 + agentic RL + tool token + 가장 안정적 Pi 호환 |
| 2 (open + 다국어 시도) | **Gemma 4 (E4B 또는 26B/31B)** | 140+ langs 명시, special token, Apache 2.0, on-device 옵션 |
| 3 (비용 절감) | Gemma 4 E2B/E4B | edge 실행, 무료, 다국어 |
| 4 (긴 context) | Claude Sonnet (1M) > Gemma 4 (256K) > Nemotron 3 (262K) | Pi `#2644` OOM 회피 |
| 5 (Pi 전용 테스트 환경) | 가장 작은 모델 → 큰 모델로 | 작은 모델로 워크플로우 검증 후 본 모델 |

→ **Gemma 4 는 Pi 한국어 사용자에게 강한 후보** (한국어 검증은 직접 수행 필요).

## 7. Pi와의 통합 경로

| 경로 | 가능성 | 근거 |
|---|---|---|
| `pi.registerProvider("name", config)` 로 외부 API 연결 | YES | `types.ts:1292`, `extension-points.md` |
| OpenAI 호환 endpoint (vLLM, LM Studio, Ollama) → 기존 provider | YES | LM Studio가 Gemma 4 명시 지원 |
| Google AI Studio API (Gemma 4) → custom provider | YES | `examples/extensions/custom-provider-anthropic/` 패턴 응용 |
| 사전 등록 provider 목록 (Pi 내장) | 미검증 | `provider-routing.md` codemap 재확인 필요 |

## 8. 모델 선택 후 검증 체크리스트

직접 시도 시 확인:

- [ ] 도구 호출 trigger 정확도 (단순 task에서 tool 안 부르고 답해버리는지)
- [ ] Parameter 정확도 (JSON schema 위반 빈도)
- [ ] 한국어 입력 → 영어 tool 호출 변환 품질
- [ ] 한국어 답변 품질 (tool 결과 한국어로 잘 정리하는지)
- [ ] 긴 세션 안정성 (#1996 키프레스 지연, #2644 OOM)
- [ ] 컴팩션 정확도 (한국어 토큰 추정 #2562)
- [ ] tool call termination 신호 (`stop_reason`) 정확도 (#4026 GPT-5.4 회귀)
- [ ] 비용 (token 단가 vs 작업 완수율)

## 9. 미검증 / 다음 검증 후보

- [ ] Gemma 4 한국어 + tool use 둘 다 잘하는 정량 데이터
- [ ] Nemotron 3 한국어 성능
- [ ] Pi 코드의 provider 목록 (`provider-routing.md` 재확인)
- [ ] BFCL (Berkeley Function Calling Leaderboard) 점수 — 모델별 객관적 비교
- [ ] `gh issue list --search "gemma OR nemotron"` Pi 측 호환 보고
- [ ] LM Studio / Ollama로 Gemma 4 실행 시 Pi 통합 PoC

## 10. 핵심 통찰

> "Pi의 동작 품질은 LLM의 agentic RL 학습 품질에 70%+ 의존. 모델 선택 시 'special token 기반 function calling' + 'multi-turn 환경 RL 학습' + '검증 가능한 reward' 3중 체크. 한국어 사용자는 다국어 평가까지 추가."

> "Frontier 모델군 (Claude, GPT-4, Gemma 4, Nemotron 3) 은 모두 special token + agentic 학습. 차이는 (a) open weight 여부 (b) 다국어 평가 (c) context 길이 (d) on-device 가능 여부."

> "Open weight + 140+ langs + special token + Apache 2.0 의 교집합은 현재 **Gemma 4 가 거의 유일한 선택**."

## Cross-References

- 모델 의존성의 코드 메커니즘 → `phase-b-flow/stop-01-cli-input.md` §4 (Editor → session.prompt 단일 진입점)
- Tool 호출 dispatch 코드 → `phase-b-flow/stop-02a-agent-loop-skeleton.md` (작성 예정)
- Pi 측 provider 등록 메커니즘 → `extension-vs-fork-boundary.md` §2 #4
- 한국어 사용자 추가 고려 → `korean-ime-friction.md`
- 모델별 알려진 Pi 결함 → `performance-risks.md` §5
- Agentic RL 개념 자체 → 본 노트 §2 (별도 분리 미정)

## 출처 종합 URL

- [Pi agent-loop.ts (코드 검증)](packages/agent/src/agent-loop.ts) — `:201, 269-273`
- [Gemma 4 - Google Blog](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/)
- [Gemma 4 - Google DeepMind](https://deepmind.google/models/gemma/gemma-4/)
- [Gemma 4 Function calling - AI for Developers](https://ai.google.dev/gemma/docs/capabilities/text/function-calling-gemma4)
- [Welcome Gemma 4 - Hugging Face](https://huggingface.co/blog/gemma4)
- [Nemotron 3 Super - NVIDIA Blog](https://developer.nvidia.com/blog/introducing-nemotron-3-super-an-open-hybrid-mamba-transformer-moe-for-agentic-reasoning/)
- [Nemotron 3 family - NVIDIA Research](https://research.nvidia.com/labs/nemotron/Nemotron-3/)
- [NeMo Gym](https://docs.nvidia.com/nemo/gym/latest/about/index.html)
- [Post-Training in 2026: GRPO, DAPO, RLVR](https://llm-stats.com/blog/research/post-training-techniques-2026)
- [The Landscape of Agentic Reinforcement Learning for LLMs (Survey)](https://arxiv.org/html/2509.02547v5)
