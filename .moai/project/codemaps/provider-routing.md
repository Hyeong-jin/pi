# Pi Provider Routing — How LLM Selection Works

## Two-Layer Architecture

```
Model.api            →  apiProviderRegistry  →  Concrete stream fn
"anthropic-messages"    →  Map<string, …>    →  streamAnthropic()
"openai-completions"    →                    →  streamOpenAICompletions()
"openai-responses"      →                    →  streamOpenAIResponses()
"azure-openai-responses" →                   →  streamAzureOpenAIResponses()
"openai-codex-responses" →                   →  streamOpenAICodexResponses()
"mistral-conversations"  →                   →  streamMistral()
"google-generative-ai"   →                   →  streamGoogle()
"google-vertex"          →                   →  streamGoogleVertex()
"bedrock-converse-stream" →                  →  streamBedrock()
```

The `Api` union (`packages/ai/src/types.ts` L6–L16) defines 9 distinct wire formats.
Multiple LLM providers can share the same format: GitHub Copilot's GPT models map to
`"openai-completions"`, Copilot's Claude models map to `"anthropic-messages"`.

---

## Type System

### `KnownApi` — `packages/ai/src/types.ts` L6–L16

```typescript
export type KnownApi =
  | "openai-completions"
  | "mistral-conversations"
  | "openai-responses"
  | "azure-openai-responses"
  | "openai-codex-responses"
  | "anthropic-messages"
  | "bedrock-converse-stream"
  | "google-generative-ai"
  | "google-vertex";

export type Api = KnownApi | (string & {});   // extensible for custom providers
```

### `KnownProvider` — `packages/ai/src/types.ts` L19–L50

30+ known provider strings. Notable entries:

- `"anthropic"`, `"openai"`, `"github-copilot"`, `"amazon-bedrock"`, `"google"`,
  `"google-vertex"`, `"mistral"`, `"azure-openai-responses"`, `"openai-codex"`,
  `"deepseek"`, `"xai"`, `"groq"`, `"cerebras"`, `"openrouter"`, `"vercel-ai-gateway"`,
  `"zai"`, `"minimax"`, `"moonshotai"`, `"huggingface"`, `"fireworks"`, `"opencode"`,
  `"kimi-coding"`, `"cloudflare-workers-ai"`, `"cloudflare-ai-gateway"`,
  `"xiaomi"` (and token-plan variants)

### `Model<TApi>` — `packages/ai/src/types.ts` L434–L464

Key routing fields:

```typescript
export interface Model<TApi extends Api> {
  id: string;
  name: string;
  api: TApi;            // discriminant — selects the stream function
  provider: Provider;   // selects auth and baseUrl logic
  baseUrl: string;
  reasoning: boolean;
  input: ("text" | "image")[];
  cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
  contextWindow: number;
  maxTokens: number;
  headers?: Record<string, string>;
  compat?: AnthropicMessagesCompat | OpenAICompletionsCompat | OpenAIResponsesCompat;
}
```

---

## Registry Pattern

### `packages/ai/src/api-registry.ts`

```typescript
// Internal registry — keyed by Api string (L40)
const apiProviderRegistry = new Map<string, RegisteredApiProvider>();

// Public: register a provider for an Api format (L66–L78)
export function registerApiProvider<TApi extends Api, TOptions extends StreamOptions>(
  provider: ApiProvider<TApi, TOptions>,
  sourceId?: string,     // optional: for grouped unregistration (extensions)
): void

// Public: look up the stream fn for a given Api (L80–L82)
export function getApiProvider(api: Api): ApiProviderInternal | undefined

// Public: list all registered providers (L84–L86)
export function getApiProviders(): ApiProviderInternal[]

// Public: remove all providers registered with a sourceId (L88–L93)
export function unregisterApiProviders(sourceId: string): void

// Public: clear all providers (L96–L98)
export function clearApiProviders(): void
```

`ApiProvider<TApi, TOptions>` wraps two functions (L23–L27):

```typescript
export interface ApiProvider<TApi extends Api, TOptions extends StreamOptions> {
  api: TApi;
  stream: StreamFunction<TApi, TOptions>;
  streamSimple: StreamFunction<TApi, SimpleStreamOptions>;
}
```

`streamSimple` is the normalized entry point that accepts `ThinkingLevel` reasoning
preference and translates it to provider-specific parameters before delegating to `stream`.

---

## Provider Selection Flow

When the user requests a model:

1. **Model resolution** — `getModel(provider, modelId)` from the model registry returns
   `Model<Api>` with `api`, `provider`, and `baseUrl` fields populated.

2. **Registry lookup** — `getApiProvider(model.api)` returns the matching `ApiProviderInternal`
   (holds the `stream` and `streamSimple` functions).

3. **Stream invocation** — The chosen function is called with `(model, context, options?)`:

   ```typescript
   export type StreamFunction<TApi extends Api, TOptions extends StreamOptions> = (
     model: Model<TApi>,
     context: Context,
     options?: TOptions,
   ) => AssistantMessageEventStream;
   ```

4. **Lazy loading** — `register-builtins.ts` wraps every concrete provider in
   `createLazyStream()` / `createLazySimpleStream()`. The actual module (`anthropic.js`,
   `openai-completions.js`, etc.) is `import()`-ed on first call, not at startup (L159–L201).

---

## Built-in Providers

Registered at module load time via `registerBuiltInApiProviders()` in
`packages/ai/src/providers/register-builtins.ts` (L342–L396):

| Api format               | Concrete fn                    | Auth         | Notes |
|--------------------------|-------------------------------|--------------|-------|
| `anthropic-messages`     | `streamAnthropic()`           | API key or OAuth (`sk-ant-oat…` prefix → Bearer) | Adaptive thinking for Opus 4.6+/Sonnet 4.6; budget-based for older models |
| `openai-completions`     | `streamOpenAICompletions()`   | API key      | Used by GPT-based Copilot models |
| `openai-responses`       | `streamOpenAIResponses()`     | API key      | OpenAI native Responses API |
| `azure-openai-responses` | `streamAzureOpenAIResponses()`| API key      | Azure OpenAI Responses endpoint |
| `openai-codex-responses` | `streamOpenAICodexResponses()`| OAuth        | OpenAI Codex (ChatGPT subscription) |
| `mistral-conversations`  | `streamMistral()`             | API key      | Mistral Chat format |
| `google-generative-ai`   | `streamGoogle()`              | API key      | Google Gemini |
| `google-vertex`          | `streamGoogleVertex()`        | ADC (gcloud) | Google Vertex AI |
| `bedrock-converse-stream`| `streamBedrock()`             | AWS creds    | Can be overridden via `setBedrockProviderModule()` (L122–L127) |

Note: `github-copilot` is not a separate `Api` format. Copilot models use either
`"anthropic-messages"` or `"openai-completions"` depending on the model family.
The `model.provider === "github-copilot"` check inside `streamAnthropic()` (L458–L465)
adds Copilot-specific headers.

---

## GitHub Copilot: Per-Provider Specialization

GitHub Copilot shares the `anthropic-messages` and `openai-completions` wire formats but
requires special handling at three layers.

### Dynamic Model Discovery — `packages/ai/src/providers/github-copilot/models.ts`

```typescript
export async function discoverModels(baseUrl: string, headers = {}): Promise<Model<Api>[]>
```

- Calls `GET {baseUrl}/models` with a 5-second timeout (L121)
- Validates response with Zod schema `copilotModelsSchema` (L14–L54)
- Filters: `model_picker_enabled === true && policy?.state !== "disabled"` (L133)
- API format selection (L69–L71):

  ```typescript
  const isMsgApi = item.supported_endpoints?.includes("/v1/messages") ?? false;
  const api: Api = isMsgApi ? "anthropic-messages" : "openai-completions";
  const modelBaseUrl = isMsgApi ? `${baseUrl}/v1` : baseUrl;
  ```

- In-memory cache with 5-minute TTL (L59–L62)
- Falls back to static model list on any failure (L143)

### Auth Flow — `packages/ai/src/providers/github-copilot/auth.ts`

```typescript
const CLIENT_ID = "Ov23li8tweQw6odWQebz";   // opencode's official registered app (L16)
```

OAuth Device Code Flow:

1. `startDeviceFlow(domain)` — POST to `https://{domain}/login/device/code` with `scope: "read:user"` (L79–L121)
2. `pollForGitHubAccessToken()` — polls `https://{domain}/login/oauth/access_token` at
   `(interval * 1000 + 3000ms)` intervals with RFC 8628 `slow_down` backoff (L146–L211)
3. Stored credentials (L254–L259):

   ```typescript
   return {
     refresh: githubAccessToken,   // GitHub access token stored directly
     access: githubAccessToken,    // same value — no 2nd token exchange
     expires: 0,                   // never expires
     enterpriseUrl: enterpriseDomain ?? undefined,
   };
   ```

`getApiKey()` returns `""` (L281–L283) — authorization is injected at the headers layer.

Enterprise support (L55–L58):

```typescript
export function getGitHubCopilotBaseUrl(enterpriseDomain?: string): string {
  if (enterpriseDomain) return `https://copilot-api.${enterpriseDomain}`;
  return "https://api.githubcopilot.com";
}
```

`modifyModels()` (L285–L290) rewrites every `"github-copilot"` model's `baseUrl` using
the stored enterprise domain after login.

### Compat Layer — `packages/ai/src/providers/github-copilot/compat.ts`

```typescript
export function applyCopilotCompat(model: Model<Api>, options: CopilotCompatOptions): CopilotCompatOptions {
  if (model.provider !== "github-copilot") return options;

  const result = { ...options };

  // GPT models: Copilot rejects maxOutputTokens (L14–L16)
  if (model.id.includes("gpt")) {
    result.maxOutputTokens = undefined;
  }

  // Anthropic models: eager_input_streaming rejected by Copilot (L19–L21)
  if (model.api === "anthropic-messages") {
    result.toolStreaming = false;
  }

  return result;
}
```

### Dynamic Headers — `packages/ai/src/providers/github-copilot/headers.ts`

Built per-request in `streamAnthropic()` (L458–L465):

```typescript
buildCopilotDynamicHeaders({ messages, hasImages })
// Returns:
{
  "x-initiator": "user" | "agent",    // last message role heuristic (L19–L36)
  "Openai-Intent": "conversation-edits",
  "Copilot-Vision-Request": "true",   // only when images present
}
```

### Auth Injection in `streamAnthropic()` — `packages/ai/src/providers/anthropic.ts` L804–L824

When `model.provider === "github-copilot"`, the Anthropic client is constructed with:
- `apiKey: null`, `authToken: apiKey` (Bearer token from `getApiKey()`)
- Dynamic headers merged from `buildCopilotDynamicHeaders()`
- No `x-api-key` header (removed by the header builder)

---

## OAuth Provider Interface

`packages/ai/src/utils/oauth/types.ts`:

```typescript
export type OAuthCredentials = {
  refresh: string;
  access: string;
  expires: number;
  [key: string]: unknown;   // extensible for provider-specific fields (e.g., enterpriseUrl)
};

export interface OAuthProviderInterface {
  readonly id: OAuthProviderId;
  readonly name: string;
  login(callbacks: OAuthLoginCallbacks): Promise<OAuthCredentials>;
  usesCallbackServer?: boolean;
  refreshToken(credentials: OAuthCredentials): Promise<OAuthCredentials>;
  getApiKey(credentials: OAuthCredentials): string;
  modifyModels?(models: Model<Api>[], credentials: OAuthCredentials): Model<Api>[];
}
```

OAuth providers: `anthropic` (Claude Pro/Max), `openai-codex` (ChatGPT), `github-copilot`.

`OAuthLoginCallbacks` (L36–L44):

```typescript
export interface OAuthLoginCallbacks {
  onAuth: (info: OAuthAuthInfo) => void;       // show URL + instructions to user
  onPrompt: (prompt: OAuthPrompt) => Promise<string>;
  onProgress?: (message: string) => void;
  onManualCodeInput?: () => Promise<string>;
  onSelect?: (prompt: OAuthSelectPrompt) => Promise<string | undefined>;
  signal?: AbortSignal;
}
```

---

## Message Transformation Layer

`packages/ai/src/providers/transform-messages.ts`

```typescript
export function transformMessages<TApi extends Api>(
  messages: Message[],
  model: Model<TApi>,
  normalizeToolCallId?: (id: string, model: Model<TApi>, source: AssistantMessage) => string,
): Message[]
```

Called by every provider before constructing the wire payload. Handles four scenarios:

1. **Image downgrade** (L35–L57) — `downgradeUnsupportedImages()` replaces image blocks
   with placeholder text when `!model.input.includes("image")`.

2. **Thinking block normalization** (L97–L113) — cross-model replay:
   - Redacted thinking: kept only for the same model (opaque encrypted payload)
   - Thinking with signature: kept for same model, stripped for cross-model
   - Empty thinking blocks: dropped
   - Cross-model thinking: converted to plain text block

3. **Tool call ID normalization** (L124–L140) — builds `toolCallIdMap` for subsequent
   `toolResult` message updates. OpenAI Responses API generates 450+ char IDs with `|`
   separators; Anthropic requires `^[a-zA-Z0-9_-]+$` max 64 chars.

4. **Synthetic orphan tool results** (L155–L218) — second pass inserts
   `{ role: "toolResult", content: "No result provided", isError: true }` for any
   tool call whose result was never received (e.g., aborted stream).

---

## Lazy Loading Pattern

All built-in providers use `createLazyStream()` from `register-builtins.ts` (L159–L178):

```typescript
function createLazyStream<TApi extends Api, TOptions extends StreamOptions, TSimpleOptions>(
  loadModule: () => Promise<LazyProviderModule<TApi, TOptions, TSimpleOptions>>,
): StreamFunction<TApi, TOptions>
```

The module promise is cached in a module-level variable (e.g., `anthropicProviderModulePromise`)
so the `import()` fires only once per process. Amazon Bedrock additionally supports an
override via `setBedrockProviderModule()` for environments where native AWS SDK is
unavailable (L122–L127).

---

## Custom Provider (Extension)

Third-party providers can be registered with `sourceId` for grouped unregistration:

```typescript
registerApiProvider(myProvider, "my-extension-id");
// Later, when the extension is unloaded:
unregisterApiProviders("my-extension-id");
```

Extensions that need custom OAuth flows implement `OAuthProviderInterface` and register
via the extension API. See `packages/coding-agent/docs/providers.md` § Custom Providers
and `packages/coding-agent/examples/extensions/custom-provider-gitlab-duo/`.

---

## Credential Resolution Order

From `packages/coding-agent/docs/providers.md` § Resolution Order:

1. CLI `--api-key` flag
2. `auth.json` entry (`~/.pi/agent/auth.json`) — API key or OAuth token
3. Environment variable (e.g., `ANTHROPIC_API_KEY`)
4. Custom provider keys from `models.json`

Auth file takes priority over environment variables. The `key` field supports three formats:
- Literal string (used directly)
- Environment variable name (resolved at runtime)
- Shell command prefixed with `!` (stdout cached for process lifetime)

---

## Cross-References

- Type definitions: `packages/ai/src/types.ts`
- Registry implementation: `packages/ai/src/api-registry.ts`
- Provider registration: `packages/ai/src/providers/register-builtins.ts`
- Anthropic provider (reference implementation): `packages/ai/src/providers/anthropic.ts`
- Message normalization: `packages/ai/src/providers/transform-messages.ts`
- OAuth interface: `packages/ai/src/utils/oauth/types.ts`
- Copilot auth: `packages/ai/src/providers/github-copilot/auth.ts`
- Copilot models: `packages/ai/src/providers/github-copilot/models.ts`
- Copilot compat: `packages/ai/src/providers/github-copilot/compat.ts`
- Copilot headers: `packages/ai/src/providers/github-copilot/headers.ts`
- User-facing docs: `packages/coding-agent/docs/providers.md`
