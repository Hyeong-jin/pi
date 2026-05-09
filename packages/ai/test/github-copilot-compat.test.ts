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
	it("GPT 모델: maxOutputTokens 제거", () => {
		const model = makeModel({ id: "gpt-4o", api: "openai-completions" });
		const result = applyCopilotCompat(model, { maxOutputTokens: 4096 });
		expect(result.maxOutputTokens).toBeUndefined();
	});

	it("비-GPT 모델: maxOutputTokens 유지", () => {
		const model = makeModel({ id: "claude-sonnet-4-20250514", api: "anthropic-messages" });
		const result = applyCopilotCompat(model, { maxOutputTokens: 4096 });
		expect(result.maxOutputTokens).toBe(4096);
	});

	it("Anthropic 모델: toolStreaming=false", () => {
		const model = makeModel({ id: "claude-sonnet-4-20250514", api: "anthropic-messages" });
		const result = applyCopilotCompat(model, { toolStreaming: true });
		expect(result.toolStreaming).toBe(false);
	});

	it("비-Anthropic 모델: toolStreaming 유지", () => {
		const model = makeModel({ id: "gpt-4o", api: "openai-completions" });
		const result = applyCopilotCompat(model, { toolStreaming: true });
		expect(result.toolStreaming).toBe(true);
	});

	it("비-Copilot 프로바이더: 옵션 변경 없음", () => {
		const model = makeModel({ provider: "openai" as Model<Api>["provider"] });
		const opts = { maxOutputTokens: 4096, toolStreaming: true };
		const result = applyCopilotCompat(model, opts);
		expect(result).toEqual(opts);
	});

	it("GPT + Copilot: maxOutputTokens만 제거, toolStreaming 유지", () => {
		const model = makeModel({ id: "gpt-4o", api: "openai-completions" });
		const result = applyCopilotCompat(model, { maxOutputTokens: 8192, toolStreaming: true });
		expect(result.maxOutputTokens).toBeUndefined();
		expect(result.toolStreaming).toBe(true);
	});

	it("Anthropic + Copilot: toolStreaming만 비활성화, maxOutputTokens 유지", () => {
		const model = makeModel({ id: "claude-sonnet-4-20250514", api: "anthropic-messages" });
		const result = applyCopilotCompat(model, { maxOutputTokens: 8192, toolStreaming: true });
		expect(result.maxOutputTokens).toBe(8192);
		expect(result.toolStreaming).toBe(false);
	});

	it("옵션이 없어도 에러 없이 동작", () => {
		const model = makeModel({ id: "gpt-4o", api: "openai-completions" });
		const result = applyCopilotCompat(model, {});
		expect(result.maxOutputTokens).toBeUndefined();
	});
});
