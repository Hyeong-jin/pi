# GitHub Copilot Provider Upgrade — Design Spec

## Summary

Pi의 GitHub Copilot 프로바이더를 opencode의 공식 지원 구현 수준으로 업그레이드한다. VSCode 위장 방식을 제거하고, opencode의 검증된 인증 흐름과 동적 모델 디스커버리를 Pi의 기존 프로바이더 아키텍처에 맞게 포팅한다.

## Motivation

- Pi의 현재 Copilot 프로바이더는 VSCode의 Client ID와 User-Agent를 위장하여 사용
- 회사 Copilot Business 환경에서 Enterprise 도메인 인증이 필요하나 Pi로는 접속 불가
- opencode는 공식 등록된 OAuth 앱으로 동일 환경에서 정상 동작
- 정적 모델 레지스트리(19개 하드코딩)로 인해 새 모델 추가 시 릴리스 필요

## Reference Implementation

opencode 소스코드 (`../opencode`):
- `packages/opencode/src/plugin/github-copilot/copilot.ts` — OAuth + 헤더 주입
- `packages/opencode/src/plugin/github-copilot/models.ts` — 동적 모델 디스커버리
- `packages/opencode/src/provider/sdk/copilot/` — Vercel AI SDK 포크 (Pi에서는 불필요)

## Architecture

### Directory Structure

```
packages/ai/src/providers/github-copilot/
  ├── index.ts      — 프로바이더 등록 진입점 (lazy load)
  ├── auth.ts       — OAuth Device Code Flow (opencode Client ID)
  ├── models.ts     — /models API 동적 디스커버리 + 캐싱
  ├── headers.ts    — 요청별 동적 헤더 빌더
  └── compat.ts     — Copilot 전용 호환성 처리
```

### Files Removed

- `providers/github-copilot-headers.ts` → `github-copilot/headers.ts`로 대체
- `utils/oauth/github-copilot.ts` → `github-copilot/auth.ts`로 대체

### Files Modified

- `providers/openai-responses.ts` — `if (model.provider === "github-copilot")` 분기 제거
- `providers/anthropic.ts` — Copilot 관련 분기 제거 (있다면)
- `register-builtins.ts` — github-copilot lazy loader 추가
- `utils/oauth/index.ts` — 새 OAuth 프로바이더 참조 교체
- `models.generated.ts` — github-copilot 섹션은 폴백으로 당분간 유지

### Data Flow

```
Login:
  auth.ts → Device Code Flow (Client ID: Ov23li8tweQw6odWQebz)
  → GitHub access token → auth.refresh에 저장

Model Selection:
  models.ts → GET {baseURL}/models
  → Zod 스키마 검증 → Pi Model 타입 변환
  → 실패 시 models.generated.ts 폴백

API Request:
  index.ts → Copilot provider stream
  → headers.ts: Authorization, x-initiator, Vision, anthropic-beta 동적 주입
  → compat.ts: maxOutputTokens(GPT), toolStreaming(Anthropic) 처리
  → 기존 프로바이더(anthropic/openai-responses/openai-completions)에 위임
```

## Component Details

### 1. auth.ts — OAuth Device Code Flow

opencode의 `copilot.ts:212-328` 포팅.

- Client ID: `"Ov23li8tweQw6odWQebz"` (opencode 공식 등록)
- User-Agent: `"pi/{version}"`
- Device Code Flow: RFC 8628 준수
- 폴링: `interval * 1000 + 3000ms` 안전 마진 (clock skew 보호)
- slow_down: RFC 8628 — `(interval + 5) * 1000`, 서버 응답 interval 우선
- 토큰: GitHub access token을 `auth.refresh`와 `auth.access`에 직접 저장, `expires: 0`
- Enterprise: GitHub.com / Enterprise 배포 유형 선택 UI 제공
- 2차 토큰 교환(`copilot_internal/v2/token`) 제거
- 모델 활성화 API(`enableAllGitHubCopilotModels`) 제거
- Base URL: `api.githubcopilot.com` (일반), `copilot-api.{domain}` (Enterprise)

Pi의 `OAuthProviderInterface` 인터페이스 구현:
- `login()`: Device Code Flow 실행
- `refreshToken()`: GitHub 토큰은 장기 유효, refresh 불필요 (no-op 또는 재검증)
- `getApiKey()`: 빈 문자열 반환 (커스텀 fetch에서 Authorization 직접 주입)
- `modifyModels()`: base URL 주입

### 2. models.ts — Dynamic Model Discovery

opencode의 `models.ts:114-151` 포팅.

- `GET {baseURL}/models` 호출 (5초 타임아웃)
- Zod 스키마로 응답 검증 (opencode의 schema 그대로 사용)
- 필터: `model_picker_enabled === true && policy.state !== "disabled"`
- Pi Model 타입 변환:
  - `supported_endpoints` → `/v1/messages` 포함 시 `api: "anthropic-messages"`, 그 외 `"openai-completions"` (reasoning 모델은 추후 `"openai-responses"` 분기)
  - `max_context_window_tokens` → `contextWindow`
  - `max_output_tokens` → `maxTokens`
  - `vision` / `supported_media_types` → `input: ["text", "image"]`
  - `adaptive_thinking` / `reasoning_effort` / `max_thinking_budget` → `reasoning: true`
  - cost: 모두 0 고정
- 인메모리 캐시 (TTL 5분)
- 폴백: 실패 시 기존 정적 모델 (`models.generated.ts`) 반환

### 3. headers.ts — Dynamic Request Headers

opencode의 `copilot.ts:92-169` 포팅.

`buildCopilotRequestHeaders()` 함수:
- `Authorization: Bearer {auth.refresh}`
- `User-Agent: pi/{version}`
- `x-initiator: "user" | "agent"` — 마지막 메시지 분석
- `Openai-Intent: "conversation-edits"`
- `Copilot-Vision-Request: "true"` — 이미지 포함 시
- `anthropic-beta: "interleaved-thinking-2025-05-14"` — Anthropic 모델만
- 기존 `x-api-key`, 소문자 `authorization` 헤더 삭제 (opencode 패턴)

isAgent 판별 (opencode copilot.ts:31-44, 97-148):
- Completions API: 마지막 메시지 role !== "user" 또는 합성 첨부 감지
- Responses API: 마지막 input role !== "user" 또는 합성 첨부 감지
- Messages API: 마지막 메시지가 user이고 비-tool_result 콘텐츠 포함이 아니면 agent

isVision 판별:
- Completions: `image_url` 타입 스캔
- Responses: `input_image` 타입 스캔
- Messages: `image` 타입 스캔 (tool_result 내부 중첩 포함)

### 4. compat.ts — Copilot Compatibility

opencode의 `"chat.params"` 훅 (copilot.ts:330-343) 포팅.

`applyCopilotCompat()` 함수:
- GPT 모델: `maxOutputTokens → undefined` (Copilot 측 제한)
- Anthropic 모델: `toolStreaming → false` (eager_input_streaming 거부)

### 5. index.ts — Provider Registration

프로바이더 stream 함수:
1. 모델의 `api` 필드에 따라 기존 프로바이더 stream 함수 선택
2. `headers.ts`로 Copilot 헤더 구성
3. `compat.ts`로 호환성 처리 적용
4. 선택된 프로바이더에 위임하여 스트리밍 실행

`register-builtins.ts`에 lazy loader 등록:
```
"github-copilot": () => import("./github-copilot/index.js")
```

## Testing Strategy

### Existing Tests (update as needed)

- `test/github-copilot-anthropic.test.ts`
- `test/github-copilot-oauth.test.ts`
- `test/openai-responses-copilot-provider.test.ts`
- `test/transform-messages-copilot-openai-to-anthropic.test.ts`

### New Tests

- `test/github-copilot-models-discovery.test.ts` — /models API 응답 파싱, Zod 검증, 폴백
- `test/github-copilot-headers.test.ts` — isAgent/isVision 판별 로직 (3가지 API 포맷)
- `test/github-copilot-compat.test.ts` — maxOutputTokens/toolStreaming 처리

### E2E Verification

회사 Enterprise 환경에서:
1. `pi` CLI로 GitHub Copilot 로그인 (Enterprise 도메인 입력)
2. 모델 목록 조회 확인
3. Claude/GPT 모델로 실제 대화 수행
4. Vision 요청 (이미지 첨부) 테스트

## Migration Path

1. 새 `github-copilot/` 디렉토리 생성 및 모듈 구현
2. 기존 프로바이더의 Copilot 분기 제거
3. `register-builtins.ts`에 새 프로바이더 등록
4. 기존 테스트 업데이트 + 신규 테스트 추가
5. `models.generated.ts`의 github-copilot 섹션은 폴백으로 유지
6. E2E 검증 후 정적 모델 섹션 제거 검토

## Out of Scope

- Vercel AI SDK 포크 포팅 (Pi 자체 스트리밍 구현으로 불필요)
- 다른 프로바이더 변경 (Copilot 관련 분기 제거만)
- Pi CLI의 로그인 UI 대폭 변경 (기존 `OAuthProviderInterface` 인터페이스 유지)
- `models.generated.ts` 전체 구조 변경 (Copilot 섹션만 대상)
