import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearModelCache, copilotModelsSchema, discoverModels } from "../src/providers/github-copilot/models.js";

// 정적 폴백 모델 모킹
vi.mock("../src/models.js", () => ({
	getModels: vi.fn(() => [
		{
			id: "fallback-model",
			name: "Fallback Model",
			api: "openai-completions",
			provider: "github-copilot",
			baseUrl: "https://api.githubcopilot.com",
			reasoning: false,
			input: ["text"],
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
			contextWindow: 128000,
			maxTokens: 4096,
		},
	]),
}));

const BASE_URL = "https://api.githubcopilot.com";

function makeApiResponse(items: Record<string, unknown>[]) {
	return { data: items };
}

function makeModelItem(overrides: Record<string, unknown> = {}) {
	return {
		model_picker_enabled: true,
		id: "claude-sonnet-4",
		name: "Claude Sonnet 4",
		version: "claude-sonnet-4-2025-01-01",
		supported_endpoints: ["/v1/messages"],
		policy: { state: "enabled" },
		capabilities: {
			family: "claude",
			limits: {
				max_context_window_tokens: 200000,
				max_output_tokens: 16000,
				max_prompt_tokens: 180000,
				vision: {
					max_prompt_image_size: 5000000,
					max_prompt_images: 10,
					supported_media_types: ["image/jpeg", "image/png"],
				},
			},
			supports: {
				adaptive_thinking: true,
				streaming: true,
				structured_outputs: true,
				tool_calls: true,
				vision: true,
			},
		},
		...overrides,
	};
}

function makeOpenAIModelItem(overrides: Record<string, unknown> = {}) {
	return {
		model_picker_enabled: true,
		id: "gpt-4o",
		name: "GPT-4o",
		version: "gpt-4o-2025-01-01",
		supported_endpoints: ["/v1/chat/completions"],
		policy: { state: "enabled" },
		capabilities: {
			family: "gpt-4",
			limits: {
				max_context_window_tokens: 128000,
				max_output_tokens: 4096,
				max_prompt_tokens: 120000,
			},
			supports: {
				streaming: true,
				structured_outputs: true,
				tool_calls: true,
				vision: false,
			},
		},
		...overrides,
	};
}

describe("GitHub Copilot Dynamic Model Discovery", () => {
	beforeEach(() => {
		clearModelCache();
		vi.restoreAllMocks();
	});

	afterEach(() => {
		clearModelCache();
	});

	describe("Zod 스키마 검증", () => {
		it("유효한 응답을 파싱한다", () => {
			const response = makeApiResponse([makeModelItem()]);
			const result = copilotModelsSchema.parse(response);
			expect(result.data).toHaveLength(1);
			expect(result.data[0].id).toBe("claude-sonnet-4");
		});

		it("잘못된 응답에서 에러를 던진다", () => {
			expect(() => copilotModelsSchema.parse({ data: [{ id: 123 }] })).toThrow();
		});

		it("vision 필드가 optional이다", () => {
			const item = makeModelItem();
			// vision 제거
			const { vision: _v, ...limitsWithoutVision } = (item.capabilities as Record<string, unknown>).limits as Record<
				string,
				unknown
			>;
			const modified = {
				...item,
				capabilities: {
					...(item.capabilities as Record<string, unknown>),
					limits: limitsWithoutVision,
				},
			};
			const response = makeApiResponse([modified]);
			const result = copilotModelsSchema.parse(response);
			expect(result.data[0].capabilities.limits.vision).toBeUndefined();
		});
	});

	describe("모델 필터링", () => {
		it("model_picker_enabled === false인 모델을 필터링한다", async () => {
			const items = [makeModelItem(), makeModelItem({ id: "disabled-picker", model_picker_enabled: false })];
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse(items)), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models).toHaveLength(1);
			expect(models[0].id).toBe("claude-sonnet-4");
		});

		it("policy.state === 'disabled'인 모델을 필터링한다", async () => {
			const items = [makeModelItem(), makeModelItem({ id: "disabled-policy", policy: { state: "disabled" } })];
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse(items)), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models).toHaveLength(1);
			expect(models[0].id).toBe("claude-sonnet-4");
		});
	});

	describe("Pi Model 타입 변환", () => {
		it("Anthropic 모델: /v1/messages → api: anthropic-messages, baseUrl에 /v1 추가", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].api).toBe("anthropic-messages");
			expect(models[0].baseUrl).toBe(`${BASE_URL}/v1`);
		});

		it("OpenAI 모델: /v1/messages 미포함 → api: openai-completions, baseUrl 그대로", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeOpenAIModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].api).toBe("openai-completions");
			expect(models[0].baseUrl).toBe(BASE_URL);
		});

		it("contextWindow과 maxTokens를 올바르게 매핑한다", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].contextWindow).toBe(200000);
			expect(models[0].maxTokens).toBe(16000);
		});

		it("vision 지원 시 input에 image를 포함한다", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].input).toEqual(["text", "image"]);
		});

		it("vision 미지원 시 input은 text만", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeOpenAIModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].input).toEqual(["text"]);
		});

		it("supported_media_types에 image/*가 있으면 vision 지원", async () => {
			const item = makeOpenAIModelItem();
			// vision: false이지만 supported_media_types에 image/* 존재
			(item.capabilities as Record<string, unknown>).limits = {
				...((item.capabilities as Record<string, unknown>).limits as object),
				vision: {
					max_prompt_image_size: 5000000,
					max_prompt_images: 5,
					supported_media_types: ["image/png"],
				},
			};
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([item])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].input).toEqual(["text", "image"]);
		});

		it("adaptive_thinking → reasoning: true", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].reasoning).toBe(true);
		});

		it("reasoning_effort 배열 존재 → reasoning: true", async () => {
			const item = makeOpenAIModelItem();
			(item.capabilities as Record<string, unknown>).supports = {
				...((item.capabilities as Record<string, unknown>).supports as object),
				reasoning_effort: ["low", "medium", "high"],
			};
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([item])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].reasoning).toBe(true);
		});

		it("max_thinking_budget 존재 → reasoning: true", async () => {
			const item = makeOpenAIModelItem();
			(item.capabilities as Record<string, unknown>).supports = {
				...((item.capabilities as Record<string, unknown>).supports as object),
				max_thinking_budget: 100000,
			};
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([item])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].reasoning).toBe(true);
		});

		it("reasoning 관련 필드 없음 → reasoning: false", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeOpenAIModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].reasoning).toBe(false);
		});

		it("cost는 모두 0으로 고정", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].cost).toEqual({
				input: 0,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
			});
		});

		it("provider는 항상 github-copilot", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].provider).toBe("github-copilot");
		});
	});

	describe("인메모리 캐시", () => {
		it("TTL 내에서 캐시된 결과를 반환한다", async () => {
			const fetchSpy = vi
				.spyOn(globalThis, "fetch")
				.mockResolvedValue(new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }));

			const first = await discoverModels(BASE_URL);
			const second = await discoverModels(BASE_URL);

			expect(fetchSpy).toHaveBeenCalledTimes(1);
			expect(first).toEqual(second);
		});

		it("TTL 만료 후 다시 fetch한다", async () => {
			const fetchSpy = vi
				.spyOn(globalThis, "fetch")
				.mockResolvedValue(new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }));

			await discoverModels(BASE_URL);

			// TTL 만료 시뮬레이션
			vi.spyOn(Date, "now")
				.mockReturnValueOnce(Date.now() + 6 * 60 * 1000) // 캐시 확인: 6분 후
				.mockReturnValueOnce(Date.now() + 6 * 60 * 1000); // 캐시 저장

			await discoverModels(BASE_URL);

			expect(fetchSpy).toHaveBeenCalledTimes(2);
		});

		it("clearModelCache로 캐시를 초기화한다", async () => {
			const fetchSpy = vi
				.spyOn(globalThis, "fetch")
				.mockResolvedValue(new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }));

			await discoverModels(BASE_URL);
			clearModelCache();
			await discoverModels(BASE_URL);

			expect(fetchSpy).toHaveBeenCalledTimes(2);
		});
	});

	describe("폴백", () => {
		it("네트워크 에러 시 정적 모델로 폴백한다", async () => {
			vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Network error"));

			const models = await discoverModels(BASE_URL);
			expect(models).toHaveLength(1);
			expect(models[0].id).toBe("fallback-model");
		});

		it("HTTP 에러 시 정적 모델로 폴백한다", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("Internal Server Error", { status: 500 }));

			const models = await discoverModels(BASE_URL);
			expect(models[0].id).toBe("fallback-model");
		});

		it("Zod 검증 실패 시 정적 모델로 폴백한다", async () => {
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify({ invalid: "response" }), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models[0].id).toBe("fallback-model");
		});
	});

	describe("fetch 호출", () => {
		it("올바른 URL로 GET 요청을 보낸다", async () => {
			const fetchSpy = vi
				.spyOn(globalThis, "fetch")
				.mockResolvedValueOnce(new Response(JSON.stringify(makeApiResponse([makeModelItem()])), { status: 200 }));

			await discoverModels(BASE_URL, { Authorization: "Bearer token" });

			expect(fetchSpy).toHaveBeenCalledWith(
				`${BASE_URL}/models`,
				expect.objectContaining({
					headers: { Authorization: "Bearer token" },
					signal: expect.any(AbortSignal),
				}),
			);
		});
	});

	describe("복합 시나리오", () => {
		it("여러 모델을 동시에 변환한다", async () => {
			const items = [makeModelItem(), makeOpenAIModelItem()];
			vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
				new Response(JSON.stringify(makeApiResponse(items)), { status: 200 }),
			);

			const models = await discoverModels(BASE_URL);
			expect(models).toHaveLength(2);

			const anthropic = models.find((m) => m.id === "claude-sonnet-4");
			const openai = models.find((m) => m.id === "gpt-4o");

			expect(anthropic?.api).toBe("anthropic-messages");
			expect(anthropic?.baseUrl).toBe(`${BASE_URL}/v1`);
			expect(openai?.api).toBe("openai-completions");
			expect(openai?.baseUrl).toBe(BASE_URL);
		});
	});
});
