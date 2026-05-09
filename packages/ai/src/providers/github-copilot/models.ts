/**
 * GitHub Copilot 동적 모델 디스커버리.
 *
 * GET {baseURL}/models 엔드포인트에서 사용 가능한 모델 목록을 가져오고,
 * Zod로 응답을 검증한 뒤 Pi의 Model<Api> 타입으로 변환한다.
 * 인메모리 캐시(TTL 5분)를 적용하고, 실패 시 정적 모델 목록으로 폴백한다.
 */

import { z } from "zod";
import { getModels } from "../../models.js";
import type { Api, Model } from "../../types.js";

// Zod 스키마 — opencode와 동일 구조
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

type CopilotModelItem = z.infer<typeof copilotModelsSchema>["data"][number];

// 캐시
let cachedModels: Model<Api>[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5분

export function clearModelCache(): void {
	cachedModels = null;
	cacheTimestamp = 0;
}

function buildModel(item: CopilotModelItem, baseUrl: string): Model<Api> {
	const isMsgApi = item.supported_endpoints?.includes("/v1/messages") ?? false;
	const api: Api = isMsgApi ? "anthropic-messages" : "openai-completions";
	const modelBaseUrl = isMsgApi ? `${baseUrl}/v1` : baseUrl;

	const supportsVision =
		(item.capabilities.supports.vision ?? false) ||
		(item.capabilities.limits.vision?.supported_media_types ?? []).some((t) => t.startsWith("image/"));

	const reasoning =
		!!item.capabilities.supports.adaptive_thinking ||
		!!item.capabilities.supports.reasoning_effort?.length ||
		item.capabilities.supports.max_thinking_budget !== undefined ||
		item.capabilities.supports.min_thinking_budget !== undefined;

	const input: ("text" | "image")[] = supportsVision ? ["text", "image"] : ["text"];

	return {
		id: item.id,
		name: item.name,
		api,
		provider: "github-copilot",
		baseUrl: modelBaseUrl,
		reasoning,
		input,
		cost: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
		},
		contextWindow: item.capabilities.limits.max_context_window_tokens,
		maxTokens: item.capabilities.limits.max_output_tokens,
	};
}

/**
 * Copilot /models API에서 사용 가능한 모델을 동적으로 가져온다.
 *
 * - 5초 타임아웃
 * - Zod 스키마 검증
 * - model_picker_enabled === true && policy.state !== "disabled" 필터
 * - 인메모리 캐시 (TTL 5분)
 * - 실패 시 정적 모델 폴백
 */
export async function discoverModels(baseUrl: string, headers: Record<string, string> = {}): Promise<Model<Api>[]> {
	// 캐시 확인
	const now = Date.now();
	if (cachedModels && now - cacheTimestamp < CACHE_TTL_MS) {
		return cachedModels;
	}

	try {
		const response = await fetch(`${baseUrl}/models`, {
			headers,
			signal: AbortSignal.timeout(5_000),
		});

		if (!response.ok) {
			throw new Error(`Failed to fetch models: ${response.status}`);
		}

		const json = await response.json();
		const parsed = copilotModelsSchema.parse(json);

		const filtered = parsed.data.filter((m) => m.model_picker_enabled && m.policy?.state !== "disabled");

		const models = filtered.map((m) => buildModel(m, baseUrl));

		// 캐시 저장
		cachedModels = models;
		cacheTimestamp = Date.now();

		return models;
	} catch {
		// 실패 시 정적 모델 폴백
		return getModels("github-copilot");
	}
}
