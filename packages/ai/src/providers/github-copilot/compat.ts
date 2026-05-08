import type { Api, Model } from "../../types.js";

export interface CopilotCompatOptions {
	maxOutputTokens?: number;
	toolStreaming?: boolean;
}

export function applyCopilotCompat(model: Model<Api>, options: CopilotCompatOptions): CopilotCompatOptions {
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
