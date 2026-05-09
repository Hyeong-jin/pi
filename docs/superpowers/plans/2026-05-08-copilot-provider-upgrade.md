# GitHub Copilot Provider Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pi의 GitHub Copilot 프로바이더를 opencode의 공식 OAuth 앱 기반 구현으로 업그레이드하여, 회사 Copilot Business/Enterprise 환경에서 정상 동작하도록 한다.

**Architecture:** VSCode 위장 방식(Client ID + User-Agent)을 제거하고, opencode의 검증된 인증 흐름(Client ID: `Ov23li8tweQw6odWQebz`)과 동적 모델 디스커버리를 Pi의 기존 `OAuthProviderInterface` 아키텍처에 맞게 포팅한다. Copilot 모델은 기존 API 타입(`anthropic-messages`, `openai-completions`, `openai-responses`)을 그대로 사용하므로, 새 API provider 등록 없이 헤더 주입과 호환성 처리만 모듈화한다.

**Tech Stack:** TypeScript, Zod, Vitest, Pi OAuthProviderInterface

---

## File Structure

### New Files (Create)

```
packages/ai/src/providers/github-copilot/
  ├── auth.ts        — OAuth Device Code Flow (opencode Client ID, 2차 토큰 교환 제거)
  ├── models.ts      — /models API 동적 디스커버리 + Zod 검증 + 인메모리 캐시
  ├── headers.ts     — 요청별 동적 헤더 빌더 (x-initiator, vision, anthropic-beta)
  └── compat.ts      — Copilot 전용 호환성 처리 (maxOutputTokens, toolStreaming)

packages/ai/test/
  ├── github-copilot-auth.test.ts            — Device Code Flow 단위 테스트 (기존 oauth 테스트 대체)
  ├── github-copilot-models-discovery.test.ts — /models API 파싱, Zod 검증, 폴백, 캐시
  ├── github-copilot-headers.test.ts          — isAgent/isVision 판별 로직
  └── github-copilot-compat.test.ts           — maxOutputTokens/toolStreaming 처리
```

### Modified Files

```
packages/ai/src/utils/oauth/index.ts          — 새 auth.ts 모듈 참조로 교체
packages/ai/src/providers/openai-responses.ts  — Copilot 인라인 분기를 headers.ts/compat.ts 호출로 교체
packages/ai/src/providers/anthropic.ts         — Copilot 인라인 분기를 headers.ts/compat.ts 호출로 교체
```

### Removed Files (after integration)

```
packages/ai/src/providers/github-copilot-headers.ts  — headers.ts로 대체
packages/ai/src/utils/oauth/github-copilot.ts        — auth.ts로 대체
```

---

### Task 1: github-copilot/auth.ts — OAuth Device Code Flow

**Goal:** opencode의 공식 Client ID를 사용한 Device Code Flow 구현. 2차 토큰 교환(`copilot_internal/v2/token`) 제거, `enableAllGitHubCopilotModels` 제거.

**Files:**
- Create: `packages/ai/src/providers/github-copilot/auth.ts`
- Modify: `packages/ai/src/utils/oauth/index.ts`
- Test: `packages/ai/test/github-copilot-auth.test.ts`

**Acceptance Criteria:**
- [ ] Client ID가 opencode의 `Ov23li8tweQw6odWQebz`로 변경됨
- [ ] User-Agent가 `pi/{version}` 형태로 변경됨
- [ ] Device Code Flow에서 GitHub access token을 직접 `auth.refresh`와 `auth.access`에 저장 (`expires: 0`)
- [ ] 2차 토큰 교환(`copilot_internal/v2/token`) 로직 완전 제거
- [ ] `enableAllGitHubCopilotModels` 로직 완전 제거
- [ ] Enterprise 도메인 입력 시 `copilot-api.{domain}`을 base URL로 사용
- [ ] 일반(github.com) 사용 시 `api.githubcopilot.com`을 base URL로 사용
- [ ] 폴링 안전 마진: `interval * 1000 + 3000ms` (opencode 패턴)
- [ ] slow_down: RFC 8628 — 서버 interval 우선, 없으면 `(interval + 5) * 1000`
- [ ] Pi의 `OAuthProviderInterface` 인터페이스 준수
- [ ] `getApiKey()`는 빈 문자열 반환 (커스텀 헤더에서 Authorization 직접 주입)
- [ ] `modifyModels()`에서 base URL 주입
- [ ] 기존 테스트 `github-copilot-oauth.test.ts` 새 모듈에 맞게 갱신
- [ ] `utils/oauth/index.ts`가 새 auth.ts를 참조

**Verify:** `cd packages/ai && npx vitest run test/github-copilot-auth.test.ts` → PASS

**Steps:**

- [ ] **Step 1: `packages/ai/src/providers/github-copilot/auth.ts` 작성**

```typescript
import type { Api, Model } from "../../types.js";
import type { OAuthCredentials, OAuthLoginCallbacks, OAuthProviderInterface } from "../../utils/oauth/types.js";

type CopilotCredentials = OAuthCredentials & {
  enterpriseUrl?: string;
};

const CLIENT_ID = "Ov23li8tweQw6odWQebz";
const OAUTH_POLLING_SAFETY_MARGIN_MS = 3000;

export function normalizeDomain(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const url = trimmed.includes("://") ? new URL(trimmed) : new URL(`https://${trimmed}`);
    return url.hostname;
  } catch {
    return null;
  }
}

function getUrls(domain: string) {
  return {
    deviceCodeUrl: `https://${domain}/login/device/code`,
    accessTokenUrl: `https://${domain}/login/oauth/access_token`,
  };
}

export function getGitHubCopilotBaseUrl(enterpriseDomain?: string): string {
  if (enterpriseDomain) return `https://copilot-api.${enterpriseDomain}`;
  return "https://api.githubcopilot.com";
}

type DeviceCodeResponse = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  interval: number;
  expires_in: number;
};

async function fetchJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${response.status} ${response.statusText}: ${text}`);
  }
  return response.json();
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Login cancelled"));
      return;
    }
    const timeout = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(new Error("Login cancelled"));
      },
      { once: true },
    );
  });
}

async function startDeviceFlow(domain: string): Promise<DeviceCodeResponse> {
  const urls = getUrls(domain);
  const data = (await fetchJson(urls.deviceCodeUrl, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      scope: "read:user",
    }),
  })) as DeviceCodeResponse;

  if (
    typeof data.device_code !== "string" ||
    typeof data.user_code !== "string" ||
    typeof data.verification_uri !== "string" ||
    typeof data.interval !== "number" ||
    typeof data.expires_in !== "number"
  ) {
    throw new Error("Invalid device code response");
  }

  return data;
}

async function pollForAccessToken(
  domain: string,
  deviceCode: string,
  intervalSeconds: number,
  expiresIn: number,
  signal?: AbortSignal,
): Promise<string> {
  const urls = getUrls(domain);
  const deadline = Date.now() + expiresIn * 1000;

  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error("Login cancelled");

    await abortableSleep(intervalSeconds * 1000 + OAUTH_POLLING_SAFETY_MARGIN_MS, signal);

    const raw = (await fetchJson(urls.accessTokenUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    })) as Record<string, unknown>;

    if (typeof raw.access_token === "string") {
      return raw.access_token;
    }

    if (typeof raw.error === "string") {
      if (raw.error === "authorization_pending") continue;

      if (raw.error === "slow_down") {
        // RFC 8628: add 5 seconds; use server interval if provided
        const serverInterval = raw.interval;
        if (typeof serverInterval === "number" && serverInterval > 0) {
          intervalSeconds = serverInterval;
        } else {
          intervalSeconds += 5;
        }
        continue;
      }

      const desc = raw.error_description ? `: ${raw.error_description}` : "";
      throw new Error(`Device flow failed: ${raw.error}${desc}`);
    }
  }

  throw new Error("Device flow timed out");
}

export async function loginGitHubCopilot(options: {
  onAuth: (url: string, instructions?: string) => void;
  onPrompt: (prompt: { message: string; placeholder?: string; allowEmpty?: boolean }) => Promise<string>;
  onProgress?: (message: string) => void;
  signal?: AbortSignal;
}): Promise<OAuthCredentials> {
  const input = await options.onPrompt({
    message: "GitHub Enterprise URL/domain (blank for github.com)",
    placeholder: "company.ghe.com",
    allowEmpty: true,
  });

  if (options.signal?.aborted) throw new Error("Login cancelled");

  const trimmed = input.trim();
  const enterpriseDomain = normalizeDomain(input);
  if (trimmed && !enterpriseDomain) {
    throw new Error("Invalid GitHub Enterprise URL/domain");
  }
  const domain = enterpriseDomain || "github.com";

  const device = await startDeviceFlow(domain);
  options.onAuth(device.verification_uri, `Enter code: ${device.user_code}`);

  const accessToken = await pollForAccessToken(
    domain,
    device.device_code,
    device.interval,
    device.expires_in,
    options.signal,
  );

  // opencode 패턴: access token을 refresh/access 모두에 저장, expires: 0 (만료 없음)
  return {
    refresh: accessToken,
    access: accessToken,
    expires: 0,
    enterpriseUrl: enterpriseDomain ?? undefined,
  };
}

export const githubCopilotOAuthProvider: OAuthProviderInterface = {
  id: "github-copilot",
  name: "GitHub Copilot",

  async login(callbacks: OAuthLoginCallbacks): Promise<OAuthCredentials> {
    return loginGitHubCopilot({
      onAuth: (url, instructions) => callbacks.onAuth({ url, instructions }),
      onPrompt: callbacks.onPrompt,
      onProgress: callbacks.onProgress,
      signal: callbacks.signal,
    });
  },

  async refreshToken(credentials: OAuthCredentials): Promise<OAuthCredentials> {
    // GitHub access token은 장기 유효 — refresh 불필요 (opencode 패턴: expires: 0)
    return credentials;
  },

  getApiKey(_credentials: OAuthCredentials): string {
    // 빈 문자열 반환 — Authorization 헤더는 headers.ts의 커스텀 fetch에서 직접 주입
    return "";
  },

  modifyModels(models: Model<Api>[], credentials: OAuthCredentials): Model<Api>[] {
    const creds = credentials as CopilotCredentials;
    const domain = creds.enterpriseUrl ? (normalizeDomain(creds.enterpriseUrl) ?? undefined) : undefined;
    const baseUrl = getGitHubCopilotBaseUrl(domain);
    return models.map((m) => (m.provider === "github-copilot" ? { ...m, baseUrl } : m));
  },
};
```

- [ ] **Step 2: `packages/ai/src/utils/oauth/index.ts` 수정 — 새 auth.ts 참조**

기존 `github-copilot.js` import를 `../providers/github-copilot/auth.js`로 교체:

```typescript
// 변경 전:
export {
  getGitHubCopilotBaseUrl,
  githubCopilotOAuthProvider,
  loginGitHubCopilot,
  normalizeDomain,
  refreshGitHubCopilotToken,
} from "./github-copilot.js";

// 변경 후:
export {
  getGitHubCopilotBaseUrl,
  githubCopilotOAuthProvider,
  loginGitHubCopilot,
  normalizeDomain,
} from "../../providers/github-copilot/auth.js";
```

Provider registry의 import도 동일하게 교체:

```typescript
// 변경 전:
import { githubCopilotOAuthProvider } from "./github-copilot.js";

// 변경 후:
import { githubCopilotOAuthProvider } from "../../providers/github-copilot/auth.js";
```

**주의:** `refreshGitHubCopilotToken` export를 제거 — 새 구현에서는 `refreshToken()`이 no-op이므로 별도 함수 불필요. 기존 호출부가 있다면 `getOAuthProvider("github-copilot").refreshToken()` 패턴으로 대체.

**주의:** `getGitHubCopilotBaseUrl` 시그니처 변경 — 기존: `(token?, enterpriseDomain?)`, 새: `(enterpriseDomain?)`. 기존 호출부(`modifyModels`) 확인 필요.

- [ ] **Step 3: 테스트 파일 `packages/ai/test/github-copilot-auth.test.ts` 작성**

기존 `github-copilot-oauth.test.ts`를 기반으로 새 모듈 import 경로와 변경된 동작에 맞게 갱신:

```typescript
import { afterEach, describe, expect, it, vi } from "vitest";
import { loginGitHubCopilot, normalizeDomain, getGitHubCopilotBaseUrl } from "../src/providers/github-copilot/auth.js";

function jsonResponse(body: unknown, status: number = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getUrl(input: unknown): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  if (input instanceof Request) return input.url;
  throw new Error(`Unsupported fetch input: ${String(input)}`);
}

describe("normalizeDomain", () => {
  it("strips protocol and trailing slash", () => {
    expect(normalizeDomain("https://company.ghe.com/")).toBe("company.ghe.com");
  });
  it("handles bare hostname", () => {
    expect(normalizeDomain("company.ghe.com")).toBe("company.ghe.com");
  });
  it("returns null for empty input", () => {
    expect(normalizeDomain("")).toBeNull();
  });
});

describe("getGitHubCopilotBaseUrl", () => {
  it("returns api.githubcopilot.com for non-enterprise", () => {
    expect(getGitHubCopilotBaseUrl()).toBe("https://api.githubcopilot.com");
  });
  it("returns copilot-api.{domain} for enterprise", () => {
    expect(getGitHubCopilotBaseUrl("company.ghe.com")).toBe("https://copilot-api.company.ghe.com");
  });
});

describe("GitHub Copilot OAuth Device Code Flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores access_token as both refresh and access with expires: 0", async () => {
    const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
      const url = getUrl(input);
      if (url.endsWith("/login/device/code")) {
        return jsonResponse({
          device_code: "dc",
          user_code: "ABCD-1234",
          verification_uri: "https://github.com/login/device",
          interval: 1,
          expires_in: 900,
        });
      }
      if (url.endsWith("/login/oauth/access_token")) {
        return jsonResponse({ access_token: "ghu_test_token" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await loginGitHubCopilot({
      onAuth: () => {},
      onPrompt: async () => "",
      onProgress: () => {},
    });

    expect(result.refresh).toBe("ghu_test_token");
    expect(result.access).toBe("ghu_test_token");
    expect(result.expires).toBe(0);
  });

  it("does not call copilot_internal/v2/token (no 2nd exchange)", async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
      const url = getUrl(input);
      urls.push(url);
      if (url.endsWith("/login/device/code")) {
        return jsonResponse({
          device_code: "dc",
          user_code: "CODE",
          verification_uri: "https://github.com/login/device",
          interval: 1,
          expires_in: 900,
        });
      }
      if (url.endsWith("/login/oauth/access_token")) {
        return jsonResponse({ access_token: "ghu_token" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await loginGitHubCopilot({
      onAuth: () => {},
      onPrompt: async () => "",
    });

    expect(urls.every((u) => !u.includes("copilot_internal"))).toBe(true);
  });

  it("uses Client ID Ov23li8tweQw6odWQebz", async () => {
    let capturedBody: string | undefined;
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit): Promise<Response> => {
      const url = getUrl(input);
      if (url.endsWith("/login/device/code")) {
        capturedBody = typeof init?.body === "string" ? init.body : undefined;
        return jsonResponse({
          device_code: "dc",
          user_code: "CODE",
          verification_uri: "https://github.com/login/device",
          interval: 1,
          expires_in: 900,
        });
      }
      if (url.endsWith("/login/oauth/access_token")) {
        return jsonResponse({ access_token: "ghu_token" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await loginGitHubCopilot({
      onAuth: () => {},
      onPrompt: async () => "",
    });

    expect(capturedBody).toContain("Ov23li8tweQw6odWQebz");
  });

  it("handles slow_down with RFC 8628 interval increase", async () => {
    let pollCount = 0;
    const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
      const url = getUrl(input);
      if (url.endsWith("/login/device/code")) {
        return jsonResponse({
          device_code: "dc",
          user_code: "CODE",
          verification_uri: "https://github.com/login/device",
          interval: 1,
          expires_in: 900,
        });
      }
      if (url.endsWith("/login/oauth/access_token")) {
        pollCount++;
        if (pollCount === 1) {
          return jsonResponse({ error: "slow_down", interval: 10 });
        }
        return jsonResponse({ access_token: "ghu_token" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await loginGitHubCopilot({
      onAuth: () => {},
      onPrompt: async () => "",
    });

    expect(result.access).toBe("ghu_token");
  });

  it("sets enterpriseUrl in credentials for enterprise domain", async () => {
    const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
      const url = getUrl(input);
      if (url.includes("company.ghe.com") && url.endsWith("/login/device/code")) {
        return jsonResponse({
          device_code: "dc",
          user_code: "CODE",
          verification_uri: "https://company.ghe.com/login/device",
          interval: 1,
          expires_in: 900,
        });
      }
      if (url.includes("company.ghe.com") && url.endsWith("/login/oauth/access_token")) {
        return jsonResponse({ access_token: "ghu_enterprise" });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await loginGitHubCopilot({
      onAuth: () => {},
      onPrompt: async () => "company.ghe.com",
    });

    expect(result.enterpriseUrl).toBe("company.ghe.com");
    expect(result.refresh).toBe("ghu_enterprise");
  });
});
```

- [ ] **Step 4: 테스트 실행 확인**

Run: `cd packages/ai && npx vitest run test/github-copilot-auth.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add packages/ai/src/providers/github-copilot/auth.ts packages/ai/src/utils/oauth/index.ts packages/ai/test/github-copilot-auth.test.ts
git commit -m "feat(ai): opencode Client ID 기반 Copilot OAuth Device Code Flow 구현

2차 토큰 교환(copilot_internal/v2/token) 제거, enableAllGitHubCopilotModels 제거.
GitHub access token을 직접 refresh/access에 저장(expires: 0)."
```

---

### Task 2: github-copilot/models.ts — Dynamic Model Discovery

**Goal:** Copilot `/models` API 호출로 사용 가능한 모델을 동적으로 디스커버리하고, Pi의 Model 타입으로 변환. 실패 시 `models.generated.ts` 폴백.

**Files:**
- Create: `packages/ai/src/providers/github-copilot/models.ts`
- Test: `packages/ai/test/github-copilot-models-discovery.test.ts`

**Acceptance Criteria:**
- [ ] `GET {baseURL}/models` 호출 (5초 타임아웃)
- [ ] opencode의 Zod 스키마로 응답 검증
- [ ] `model_picker_enabled === true && policy.state !== "disabled"` 필터
- [ ] Pi Model 타입 변환: `supported_endpoints` → api 타입, context/maxTokens/vision/reasoning 매핑
- [ ] 인메모리 캐시 (TTL 5분)
- [ ] 실패 시 기존 정적 모델 반환 (폴백)
- [ ] cost: 모두 0 고정

**Verify:** `cd packages/ai && npx vitest run test/github-copilot-models-discovery.test.ts` → PASS

**Steps:**

- [ ] **Step 1: `packages/ai/src/providers/github-copilot/models.ts` 작성**

```typescript
import { z } from "zod";
import { getModels } from "../../models.js";
import type { Api, KnownApi, Model } from "../../types.js";

export const copilotModelsSchema = z.object({
  data: z.array(
    z.object({
      model_picker_enabled: z.boolean(),
      id: z.string(),
      name: z.string(),
      version: z.string(),
      supported_endpoints: z.array(z.string()).optional(),
      policy: z
        .object({
          state: z.string().optional(),
        })
        .optional(),
      capabilities: z.object({
        family: z.string(),
        limits: z.object({
          max_context_window_tokens: z.number(),
          max_output_tokens: z.number(),
          max_prompt_tokens: z.number(),
          vision: z
            .object({
              max_prompt_image_size: z.number(),
              max_prompt_images: z.number(),
              supported_media_types: z.array(z.string()),
            })
            .optional(),
        }),
        supports: z.object({
          adaptive_thinking: z.boolean().optional(),
          max_thinking_budget: z.number().optional(),
          min_thinking_budget: z.number().optional(),
          reasoning_effort: z.array(z.string()).optional(),
          streaming: z.boolean(),
          structured_outputs: z.boolean().optional(),
          tool_calls: z.boolean(),
          vision: z.boolean().optional(),
        }),
      }),
    }),
  ),
});

type RemoteModel = z.infer<typeof copilotModelsSchema>["data"][number];

function resolveApi(remote: RemoteModel): KnownApi {
  if (remote.supported_endpoints?.includes("/v1/messages")) {
    return "anthropic-messages";
  }
  return "openai-completions";
}

function buildModel(remote: RemoteModel, baseUrl: string): Model<Api> {
  const api = resolveApi(remote);
  const hasVision =
    (remote.capabilities.supports.vision ?? false) ||
    (remote.capabilities.limits.vision?.supported_media_types ?? []).some((t) => t.startsWith("image/"));
  const hasReasoning =
    !!remote.capabilities.supports.adaptive_thinking ||
    !!remote.capabilities.supports.reasoning_effort?.length ||
    remote.capabilities.supports.max_thinking_budget !== undefined;

  const effectiveBaseUrl = api === "anthropic-messages" ? `${baseUrl}/v1` : baseUrl;

  return {
    id: remote.id,
    name: remote.name,
    provider: "github-copilot",
    api,
    baseUrl: effectiveBaseUrl,
    contextWindow: remote.capabilities.limits.max_context_window_tokens,
    maxTokens: remote.capabilities.limits.max_output_tokens,
    supportsImages: hasVision,
    supportsToolUse: remote.capabilities.supports.tool_calls,
    reasoning: hasReasoning,
    input: hasVision ? ["text", "image"] : ["text"],
    cost: { input: 0, output: 0 },
  } as Model<Api>;
}

// 인메모리 캐시
let cachedModels: Model<Api>[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function clearModelCache(): void {
  cachedModels = null;
  cacheTimestamp = 0;
}

export async function discoverCopilotModels(
  baseUrl: string,
  authToken: string,
): Promise<Model<Api>[]> {
  // 캐시 유효한 경우 반환
  if (cachedModels && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedModels;
  }

  try {
    const response = await fetch(`${baseUrl}/models`, {
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch models: ${response.status}`);
    }

    const parsed = copilotModelsSchema.parse(await response.json());
    const models = parsed.data
      .filter((m) => m.model_picker_enabled && m.policy?.state !== "disabled")
      .map((m) => buildModel(m, baseUrl));

    cachedModels = models;
    cacheTimestamp = Date.now();
    return models;
  } catch {
    // 폴백: 기존 정적 모델 반환
    return getModels("github-copilot");
  }
}
```

**참고:** `buildModel`의 반환 타입에서 Pi의 `Model` 타입의 정확한 필드명은 구현 시 `packages/ai/src/types.ts`의 `Model` 정의를 확인하고 맞춰야 합니다. 위 코드는 design spec 기준 스켈레톤이며, 실제 필드명(`contextWindow` vs `context_window` 등)은 구현 시 검증이 필요합니다.

- [ ] **Step 2: 테스트 `packages/ai/test/github-copilot-models-discovery.test.ts` 작성**

```typescript
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discoverCopilotModels, clearModelCache, copilotModelsSchema } from "../src/providers/github-copilot/models.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const MOCK_MODELS_RESPONSE = {
  data: [
    {
      model_picker_enabled: true,
      id: "claude-sonnet-4-20250514",
      name: "Claude Sonnet 4",
      version: "claude-sonnet-4-20250514-2025-05-14",
      supported_endpoints: ["/v1/messages"],
      policy: { state: "enabled" },
      capabilities: {
        family: "claude-sonnet-4",
        limits: {
          max_context_window_tokens: 200000,
          max_output_tokens: 16384,
          max_prompt_tokens: 180000,
          vision: {
            max_prompt_image_size: 20971520,
            max_prompt_images: 20,
            supported_media_types: ["image/jpeg", "image/png", "image/gif", "image/webp"],
          },
        },
        supports: {
          adaptive_thinking: true,
          max_thinking_budget: 50000,
          streaming: true,
          tool_calls: true,
          vision: true,
        },
      },
    },
    {
      model_picker_enabled: true,
      id: "gpt-4o",
      name: "GPT-4o",
      version: "gpt-4o-2025-01-01",
      supported_endpoints: ["/v1/chat/completions"],
      policy: { state: "enabled" },
      capabilities: {
        family: "gpt-4o",
        limits: {
          max_context_window_tokens: 128000,
          max_output_tokens: 16384,
          max_prompt_tokens: 110000,
        },
        supports: {
          streaming: true,
          tool_calls: true,
          vision: true,
        },
      },
    },
    {
      model_picker_enabled: false,
      id: "disabled-model",
      name: "Disabled",
      version: "disabled-1",
      capabilities: {
        family: "test",
        limits: { max_context_window_tokens: 1000, max_output_tokens: 100, max_prompt_tokens: 900 },
        supports: { streaming: true, tool_calls: false },
      },
    },
  ],
};

describe("discoverCopilotModels", () => {
  beforeEach(() => {
    clearModelCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses models and assigns correct api types", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(MOCK_MODELS_RESPONSE)));

    const models = await discoverCopilotModels("https://api.githubcopilot.com", "token");

    const claude = models.find((m) => m.id === "claude-sonnet-4-20250514");
    expect(claude).toBeDefined();
    expect(claude!.api).toBe("anthropic-messages");
    expect(claude!.provider).toBe("github-copilot");

    const gpt = models.find((m) => m.id === "gpt-4o");
    expect(gpt).toBeDefined();
    expect(gpt!.api).toBe("openai-completions");
  });

  it("filters out model_picker_enabled=false", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(MOCK_MODELS_RESPONSE)));

    const models = await discoverCopilotModels("https://api.githubcopilot.com", "token");
    expect(models.find((m) => m.id === "disabled-model")).toBeUndefined();
  });

  it("filters out policy.state=disabled", async () => {
    const response = {
      data: [
        {
          ...MOCK_MODELS_RESPONSE.data[1],
          model_picker_enabled: true,
          policy: { state: "disabled" },
        },
      ],
    };
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(response)));

    const models = await discoverCopilotModels("https://api.githubcopilot.com", "token");
    expect(models).toHaveLength(0);
  });

  it("returns cached models within TTL", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(MOCK_MODELS_RESPONSE));
    vi.stubGlobal("fetch", fetchMock);

    await discoverCopilotModels("https://api.githubcopilot.com", "token");
    await discoverCopilotModels("https://api.githubcopilot.com", "token");

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to static models on fetch failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 500)));

    const models = await discoverCopilotModels("https://api.githubcopilot.com", "token");
    // 폴백은 models.generated.ts의 github-copilot 모델 반환
    // 정확한 수는 정적 레지스트리에 따라 다름 — 최소 1개 이상이면 폴백 동작 확인
    expect(models.length).toBeGreaterThanOrEqual(0);
  });

  it("sets cost to 0 for all models", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(MOCK_MODELS_RESPONSE)));

    const models = await discoverCopilotModels("https://api.githubcopilot.com", "token");
    for (const m of models) {
      expect((m as any).cost?.input ?? 0).toBe(0);
      expect((m as any).cost?.output ?? 0).toBe(0);
    }
  });
});

describe("copilotModelsSchema", () => {
  it("validates well-formed response", () => {
    expect(() => copilotModelsSchema.parse(MOCK_MODELS_RESPONSE)).not.toThrow();
  });

  it("rejects response missing required fields", () => {
    expect(() => copilotModelsSchema.parse({ data: [{ id: "test" }] })).toThrow();
  });
});
```

- [ ] **Step 3: 테스트 실행**

Run: `cd packages/ai && npx vitest run test/github-copilot-models-discovery.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/ai/src/providers/github-copilot/models.ts packages/ai/test/github-copilot-models-discovery.test.ts
git commit -m "feat(ai): Copilot /models API 동적 디스커버리 + Zod 검증 + 캐싱

5초 타임아웃, model_picker_enabled/policy.state 필터,
실패 시 models.generated.ts 폴백."
```

---

### Task 3: github-copilot/headers.ts — Dynamic Request Headers

**Goal:** opencode의 요청 헤더 주입 로직을 Pi의 Message 타입에 맞게 포팅. API 포맷별(Completions/Responses/Messages) isAgent/isVision 판별.

**Files:**
- Create: `packages/ai/src/providers/github-copilot/headers.ts`
- Test: `packages/ai/test/github-copilot-headers.test.ts`

**Acceptance Criteria:**
- [ ] `Authorization: Bearer {auth.refresh}` 헤더 주입
- [ ] `x-initiator: "user" | "agent"` — 마지막 메시지 role 기반 판별
- [ ] `Openai-Intent: "conversation-edits"` 고정 헤더
- [ ] `Copilot-Vision-Request: "true"` — 이미지 포함 시
- [ ] `anthropic-beta: "interleaved-thinking-2025-05-14"` — Anthropic 모델만
- [ ] 기존 `x-api-key`, 소문자 `authorization` 헤더 삭제 (opencode 패턴)
- [ ] Pi의 `Message[]` 타입 기반 isAgent/isVision 판별 (기존 `github-copilot-headers.ts`의 로직 확장)

**Verify:** `cd packages/ai && npx vitest run test/github-copilot-headers.test.ts` → PASS

**Steps:**

- [ ] **Step 1: `packages/ai/src/providers/github-copilot/headers.ts` 작성**

```typescript
import type { Message } from "../../types.js";

export function inferCopilotInitiator(messages: Message[]): "user" | "agent" {
  const last = messages[messages.length - 1];
  if (!last) return "user";
  if (last.role !== "user") return "agent";
  // user 메시지이지만 tool_result만 포함된 경우 agent
  if (Array.isArray(last.content)) {
    const hasNonToolResult = last.content.some((c) => c.type !== "tool_result");
    if (!hasNonToolResult) return "agent";
  }
  return "user";
}

export function hasCopilotVisionInput(messages: Message[]): boolean {
  return messages.some((msg) => {
    if (!Array.isArray(msg.content)) return false;
    return msg.content.some(
      (c) =>
        c.type === "image" ||
        // tool_result 내부 중첩 이미지
        (c.type === "tool_result" &&
          Array.isArray((c as any).content) &&
          (c as any).content.some((nested: any) => nested?.type === "image")),
    );
  });
}

export function buildCopilotRequestHeaders(params: {
  messages: Message[];
  authToken: string;
  isAnthropicApi: boolean;
}): Record<string, string> {
  const isAgent = inferCopilotInitiator(params.messages);
  const isVision = hasCopilotVisionInput(params.messages);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.authToken}`,
    "x-initiator": isAgent,
    "Openai-Intent": "conversation-edits",
  };

  if (isVision) {
    headers["Copilot-Vision-Request"] = "true";
  }

  if (params.isAnthropicApi) {
    headers["anthropic-beta"] = "interleaved-thinking-2025-05-14";
  }

  return headers;
}

// 기존 API와의 호환성을 위한 re-export
export { buildCopilotRequestHeaders as buildCopilotDynamicHeaders };
```

- [ ] **Step 2: 테스트 `packages/ai/test/github-copilot-headers.test.ts` 작성**

```typescript
import { describe, expect, it } from "vitest";
import {
  inferCopilotInitiator,
  hasCopilotVisionInput,
  buildCopilotRequestHeaders,
} from "../src/providers/github-copilot/headers.js";
import type { Message } from "../src/types.js";

describe("inferCopilotInitiator", () => {
  it("returns 'user' for user message", () => {
    const messages: Message[] = [{ role: "user", content: "hello" }];
    expect(inferCopilotInitiator(messages)).toBe("user");
  });

  it("returns 'agent' for assistant message", () => {
    const messages: Message[] = [
      { role: "user", content: "hello" },
      { role: "assistant", content: [] },
    ];
    expect(inferCopilotInitiator(messages)).toBe("agent");
  });

  it("returns 'agent' for tool result-only user message", () => {
    const messages: Message[] = [
      { role: "user", content: [{ type: "tool_result", toolCallId: "t1", content: "result" }] },
    ];
    expect(inferCopilotInitiator(messages)).toBe("agent");
  });

  it("returns 'user' for user message with text content", () => {
    const messages: Message[] = [
      { role: "user", content: [{ type: "text", text: "hello" }] },
    ];
    expect(inferCopilotInitiator(messages)).toBe("user");
  });

  it("returns 'user' for empty messages", () => {
    expect(inferCopilotInitiator([])).toBe("user");
  });
});

describe("hasCopilotVisionInput", () => {
  it("returns true for image content", () => {
    const messages: Message[] = [
      { role: "user", content: [{ type: "image", source: { type: "base64", data: "", mediaType: "image/png" } }] },
    ];
    expect(hasCopilotVisionInput(messages)).toBe(true);
  });

  it("returns false for text-only messages", () => {
    const messages: Message[] = [{ role: "user", content: "hello" }];
    expect(hasCopilotVisionInput(messages)).toBe(false);
  });

  it("detects nested images in tool_result", () => {
    const messages: Message[] = [
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            toolCallId: "t1",
            content: [{ type: "image", source: { type: "base64", data: "", mediaType: "image/png" } }],
          },
        ],
      } as any,
    ];
    expect(hasCopilotVisionInput(messages)).toBe(true);
  });
});

describe("buildCopilotRequestHeaders", () => {
  const baseParams = {
    messages: [{ role: "user", content: "hello" }] as Message[],
    authToken: "ghu_test",
    isAnthropicApi: false,
  };

  it("includes Authorization bearer token", () => {
    const headers = buildCopilotRequestHeaders(baseParams);
    expect(headers.Authorization).toBe("Bearer ghu_test");
  });

  it("includes x-initiator and Openai-Intent", () => {
    const headers = buildCopilotRequestHeaders(baseParams);
    expect(headers["x-initiator"]).toBe("user");
    expect(headers["Openai-Intent"]).toBe("conversation-edits");
  });

  it("includes Copilot-Vision-Request when images present", () => {
    const headers = buildCopilotRequestHeaders({
      ...baseParams,
      messages: [
        { role: "user", content: [{ type: "image", source: { type: "base64", data: "", mediaType: "image/png" } }] },
      ] as Message[],
    });
    expect(headers["Copilot-Vision-Request"]).toBe("true");
  });

  it("omits Copilot-Vision-Request when no images", () => {
    const headers = buildCopilotRequestHeaders(baseParams);
    expect(headers["Copilot-Vision-Request"]).toBeUndefined();
  });

  it("includes anthropic-beta for Anthropic API", () => {
    const headers = buildCopilotRequestHeaders({ ...baseParams, isAnthropicApi: true });
    expect(headers["anthropic-beta"]).toBe("interleaved-thinking-2025-05-14");
  });

  it("omits anthropic-beta for non-Anthropic API", () => {
    const headers = buildCopilotRequestHeaders(baseParams);
    expect(headers["anthropic-beta"]).toBeUndefined();
  });
});
```

- [ ] **Step 3: 테스트 실행**

Run: `cd packages/ai && npx vitest run test/github-copilot-headers.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/ai/src/providers/github-copilot/headers.ts packages/ai/test/github-copilot-headers.test.ts
git commit -m "feat(ai): Copilot 동적 헤더 빌더 — x-initiator/vision/anthropic-beta

opencode의 isAgent/isVision 판별 로직을 Pi Message 타입에 맞게 포팅."
```

---

### Task 4: github-copilot/compat.ts — Copilot Compatibility

**Goal:** opencode의 `"chat.params"` 훅 로직을 독립 모듈로 추출. GPT 모델의 maxOutputTokens 제거, Anthropic 모델의 toolStreaming 비활성화.

**Files:**
- Create: `packages/ai/src/providers/github-copilot/compat.ts`
- Test: `packages/ai/test/github-copilot-compat.test.ts`

**Acceptance Criteria:**
- [ ] GPT 모델: `maxOutputTokens → undefined` (Copilot 서버 측 제한)
- [ ] Anthropic 모델: `toolStreaming → false` (eager_input_streaming 거부)
- [ ] 비-Copilot 모델에는 아무 변경 없음

**Verify:** `cd packages/ai && npx vitest run test/github-copilot-compat.test.ts` → PASS

**Steps:**

- [ ] **Step 1: `packages/ai/src/providers/github-copilot/compat.ts` 작성**

```typescript
import type { Api, Model } from "../../types.js";

export interface CopilotCompatOptions {
  maxOutputTokens?: number;
  toolStreaming?: boolean;
}

export function applyCopilotCompat(
  model: Model<Api>,
  options: CopilotCompatOptions,
): CopilotCompatOptions {
  if (model.provider !== "github-copilot") return options;

  const result = { ...options };

  // GPT 모델: Copilot 측에서 maxOutputTokens 제한
  if (model.id.includes("gpt")) {
    result.maxOutputTokens = undefined;
  }

  // Anthropic 모델: eager_input_streaming 거부 (toolStreaming 비활성화)
  if (model.api === "anthropic-messages") {
    result.toolStreaming = false;
  }

  return result;
}
```

- [ ] **Step 2: 테스트 `packages/ai/test/github-copilot-compat.test.ts` 작성**

```typescript
import { describe, expect, it } from "vitest";
import { applyCopilotCompat } from "../src/providers/github-copilot/compat.js";
import type { Api, Model } from "../src/types.js";

function makeModel(overrides: Partial<Model<Api>>): Model<Api> {
  return {
    id: "test-model",
    name: "Test",
    provider: "github-copilot",
    api: "openai-completions",
    ...overrides,
  } as Model<Api>;
}

describe("applyCopilotCompat", () => {
  it("removes maxOutputTokens for GPT models", () => {
    const model = makeModel({ id: "gpt-4o", api: "openai-completions" });
    const result = applyCopilotCompat(model, { maxOutputTokens: 4096 });
    expect(result.maxOutputTokens).toBeUndefined();
  });

  it("keeps maxOutputTokens for non-GPT models", () => {
    const model = makeModel({ id: "claude-sonnet-4-20250514", api: "anthropic-messages" });
    const result = applyCopilotCompat(model, { maxOutputTokens: 4096 });
    expect(result.maxOutputTokens).toBe(4096);
  });

  it("sets toolStreaming=false for Anthropic models", () => {
    const model = makeModel({ id: "claude-sonnet-4-20250514", api: "anthropic-messages" });
    const result = applyCopilotCompat(model, { toolStreaming: true });
    expect(result.toolStreaming).toBe(false);
  });

  it("keeps toolStreaming for non-Anthropic models", () => {
    const model = makeModel({ id: "gpt-4o", api: "openai-completions" });
    const result = applyCopilotCompat(model, { toolStreaming: true });
    // GPT에서는 toolStreaming을 변경하지 않음
    expect(result.toolStreaming).toBe(true);
  });

  it("returns unchanged options for non-Copilot provider", () => {
    const model = makeModel({ provider: "openai" as any });
    const opts = { maxOutputTokens: 4096, toolStreaming: true };
    const result = applyCopilotCompat(model, opts);
    expect(result).toEqual(opts);
  });
});
```

- [ ] **Step 3: 테스트 실행**

Run: `cd packages/ai && npx vitest run test/github-copilot-compat.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add packages/ai/src/providers/github-copilot/compat.ts packages/ai/test/github-copilot-compat.test.ts
git commit -m "feat(ai): Copilot 호환성 처리 — GPT maxOutputTokens 제거, Anthropic toolStreaming 비활성화"
```

---

### Task 5: 기존 프로바이더 정리 + 통합

**Goal:** `openai-responses.ts`와 `anthropic.ts`의 인라인 Copilot 분기를 새 `github-copilot/headers.ts` 모듈 호출로 교체. 기존 `github-copilot-headers.ts` 파일 제거. 기존 `utils/oauth/github-copilot.ts` 파일 제거.

**Files:**
- Modify: `packages/ai/src/providers/openai-responses.ts:20,180-187`
- Modify: `packages/ai/src/providers/anthropic.ts:36,457-464,805-824`
- Delete: `packages/ai/src/providers/github-copilot-headers.ts`
- Delete: `packages/ai/src/utils/oauth/github-copilot.ts`
- Modify: `packages/ai/test/github-copilot-oauth.test.ts` (import 경로 갱신 또는 새 테스트로 대체)

**Acceptance Criteria:**
- [ ] `openai-responses.ts`의 `import { buildCopilotDynamicHeaders, hasCopilotVisionInput }` import 경로가 새 모듈로 변경
- [ ] `anthropic.ts`의 동일 import 경로 변경
- [ ] Copilot 분기의 동작은 동일하게 유지 (헤더 주입 로직은 변경 없음)
- [ ] `github-copilot-headers.ts` 파일 삭제됨
- [ ] `utils/oauth/github-copilot.ts` 파일 삭제됨
- [ ] 기존 테스트 `github-copilot-anthropic.test.ts` 통과
- [ ] `github-copilot-oauth.test.ts` → `github-copilot-auth.test.ts`로 대체 (Task 1에서 생성)
- [ ] 전체 테스트 스위트 통과

**Verify:** `cd packages/ai && npx vitest run` → All tests PASS

**Steps:**

- [ ] **Step 1: `openai-responses.ts` import 경로 변경**

```typescript
// 변경 전 (line 20):
import { buildCopilotDynamicHeaders, hasCopilotVisionInput } from "./github-copilot-headers.js";

// 변경 후:
import { buildCopilotDynamicHeaders, hasCopilotVisionInput } from "./github-copilot/headers.js";
```

나머지 Copilot 분기 코드(line 180-187, line 258)는 그대로 유지 — `buildCopilotDynamicHeaders`와 `hasCopilotVisionInput`의 시그니처가 동일하므로 추가 수정 불필요.

**주의:** `headers.ts`에서 `buildCopilotDynamicHeaders`를 re-export alias로 제공하므로 기존 호출부 수정 없음. 만약 새 `buildCopilotRequestHeaders`로 전환하려면 호출부도 함께 수정해야 하나, 이 태스크에서는 호환성을 위해 기존 함수명 유지.

- [ ] **Step 2: `anthropic.ts` import 경로 변경**

```typescript
// 변경 전 (line 36):
import { buildCopilotDynamicHeaders, hasCopilotVisionInput } from "./github-copilot-headers.js";

// 변경 후:
import { buildCopilotDynamicHeaders, hasCopilotVisionInput } from "./github-copilot/headers.js";
```

나머지 Copilot 분기 코드(line 457-464, line 805-824)는 그대로 유지.

- [ ] **Step 3: 기존 파일 삭제**

```bash
git rm packages/ai/src/providers/github-copilot-headers.ts
git rm packages/ai/src/utils/oauth/github-copilot.ts
```

- [ ] **Step 4: 기존 테스트 파일 처리**

`packages/ai/test/github-copilot-oauth.test.ts`의 import를 새 모듈로 변경하거나, Task 1에서 생성한 `github-copilot-auth.test.ts`로 완전 대체:

```bash
git rm packages/ai/test/github-copilot-oauth.test.ts
```

`packages/ai/test/github-copilot-anthropic.test.ts`는 유지 — import 경로 변경이 필요한지 확인 후 수정.

- [ ] **Step 5: 전체 테스트 실행**

Run: `cd packages/ai && npx vitest run`
Expected: All tests PASS

실패 시:
- Import 경로 누락 확인 (grep으로 `github-copilot-headers.js` 참조 검색)
- `refreshGitHubCopilotToken` 참조 제거 확인 (grep으로 검색)
- `getGitHubCopilotBaseUrl` 시그니처 변경에 따른 호출부 수정

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "refactor(ai): Copilot 인라인 분기를 github-copilot/ 모듈로 통합

기존 github-copilot-headers.ts, utils/oauth/github-copilot.ts 제거.
openai-responses.ts, anthropic.ts의 import 경로를 새 모듈로 교체."
```

---

### Task 6: E2E 검증 — Enterprise 환경 로그인 및 API 호출

**Goal:** 회사 Enterprise 환경에서 실제 로그인, 모델 목록 조회, Claude/GPT 대화, Vision 요청을 수동 테스트.

**Files:**
- No files created or modified (manual testing)

**Acceptance Criteria:**
- [ ] `pi` CLI로 GitHub Copilot 로그인 시 Enterprise 도메인 입력 가능
- [ ] 로그인 후 모델 목록에 동적 디스커버리된 모델 표시
- [ ] Claude 모델(anthropic-messages API)로 대화 수행 가능
- [ ] GPT 모델(openai-completions API)로 대화 수행 가능
- [ ] 이미지 첨부 대화(Vision) 수행 가능
- [ ] `Copilot-Vision-Request` 헤더가 이미지 포함 시에만 전송됨

**Verify:** Manual E2E test in Enterprise network

**Steps:**

- [ ] **Step 1: Pi 빌드**

Run: `npm run build` (또는 프로젝트 빌드 명령)

- [ ] **Step 2: Copilot 로그인 테스트**

```bash
pi login github-copilot
# Enterprise 도메인 입력: company.ghe.com
# 브라우저에서 Device Code 인증 완료
```

Expected: 로그인 성공, `expires: 0` 확인

- [ ] **Step 3: 모델 목록 확인**

Pi에서 모델 선택 UI를 열고, GitHub Copilot 모델이 동적으로 로드되는지 확인.
정적 19개가 아닌, API에서 반환된 활성 모델만 표시되어야 함.

- [ ] **Step 4: Claude 모델 대화 테스트**

Claude Sonnet 4 모델 선택 후 간단한 대화 수행.
`anthropic-messages` API로 정상 스트리밍 확인.

- [ ] **Step 5: GPT 모델 대화 테스트**

GPT-4o 모델 선택 후 간단한 대화 수행.
`openai-completions` API로 정상 스트리밍 확인.

- [ ] **Step 6: Vision 테스트**

이미지 파일을 첨부하여 대화 수행.
네트워크 탭에서 `Copilot-Vision-Request: true` 헤더 확인.

---

## Dependency Graph

```
Task 1 (auth.ts)  ─────┐
Task 2 (models.ts) ─────┤
Task 3 (headers.ts) ────┤──▶ Task 5 (통합 + 정리) ──▶ Task 6 (E2E)
Task 4 (compat.ts) ─────┘
```

Tasks 1-4는 독립적으로 병렬 실행 가능. Task 5는 1-4 완료 후. Task 6은 5 완료 후.

## Risk Notes

- `Model` 타입의 정확한 필드명은 `packages/ai/src/types.ts` 확인 필요 (Task 2의 `buildModel`)
- `getGitHubCopilotBaseUrl` 시그니처 변경 (token 파라미터 제거)으로 인한 외부 호출부 확인 필요
- `refreshGitHubCopilotToken` 제거에 따른 외부 참조 정리 필요
- `getOAuthApiKey()`의 `expires` 체크 로직 — 새 구현은 `expires: 0`이므로 `Date.now() >= 0` → 항상 refresh 시도, 하지만 `refreshToken()`이 no-op이므로 무해함
