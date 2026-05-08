/**
 * GitHub Copilot 동적 요청 헤더.
 *
 * opencode의 요청 헤더 주입 로직을 Pi의 Message 타입에 맞게 포팅.
 * x-initiator, Copilot-Vision-Request, anthropic-beta 동적 주입 및
 * 기존 x-api-key, 소문자 authorization 헤더 정리.
 */

import type { Message } from "../../types.js";

/**
 * Pi의 Message[] 기반으로 initiator를 판별한다.
 *
 * opencode 패턴:
 * - 마지막 메시지가 user가 아니면 → "agent"
 * - 마지막 메시지가 user이지만 content가 모두 toolResult용(텍스트 없음)이면 → "agent"
 * - 그 외 → "user"
 */
export function inferCopilotInitiator(messages: Message[]): "user" | "agent" {
	const last = messages[messages.length - 1];
	if (!last) return "user";

	// assistant나 toolResult → agent
	if (last.role !== "user") return "agent";

	// user 메시지인데 content가 배열이면, 실제 텍스트/이미지가 있는지 확인
	// 텍스트나 이미지가 하나도 없으면 agent-initiated (tool_result 전용)
	if (Array.isArray(last.content)) {
		const hasNonToolContent = last.content.some(
			(c) => (c.type === "text" && c.text.trim() !== "") || c.type === "image",
		);
		if (!hasNonToolContent) return "agent";
	}

	return "user";
}

/**
 * 메시지에 이미지가 포함되어 있는지 확인한다.
 *
 * opencode 패턴: user 메시지의 content와 toolResult content 모두 검사.
 */
export function hasCopilotVisionInput(messages: Message[]): boolean {
	return messages.some((msg) => {
		if (msg.role === "user" && Array.isArray(msg.content)) {
			return msg.content.some((c) => c.type === "image");
		}
		if (msg.role === "toolResult" && Array.isArray(msg.content)) {
			return msg.content.some((c) => c.type === "image");
		}
		return false;
	});
}

/**
 * 기존 호환용 동적 헤더 빌더.
 * X-Initiator, Openai-Intent, Copilot-Vision-Request를 반환한다.
 */
export function buildCopilotDynamicHeaders(params: {
	messages: Message[];
	hasImages: boolean;
}): Record<string, string> {
	const headers: Record<string, string> = {
		"x-initiator": inferCopilotInitiator(params.messages),
		"Openai-Intent": "conversation-edits",
	};

	if (params.hasImages) {
		headers["Copilot-Vision-Request"] = "true";
	}

	return headers;
}

/**
 * 모델 ID가 Anthropic 계열인지 확인한다.
 */
function isAnthropicModel(modelId: string): boolean {
	return modelId.startsWith("claude-") || modelId.includes("anthropic");
}

/**
 * 전체 Copilot 요청 헤더를 구성한다.
 *
 * buildCopilotDynamicHeaders의 결과에 추가로:
 * - Authorization: Bearer {token}
 * - anthropic-beta: Anthropic 모델일 때만
 * - x-api-key, 소문자 authorization 헤더 제거 (null 값으로 삭제)
 */
export function buildCopilotRequestHeaders(params: {
	messages: Message[];
	token: string;
	modelId: string;
}): Record<string, string | null> {
	const hasImages = hasCopilotVisionInput(params.messages);
	const dynamicHeaders = buildCopilotDynamicHeaders({
		messages: params.messages,
		hasImages,
	});

	const headers: Record<string, string | null> = {
		...dynamicHeaders,
		Authorization: `Bearer ${params.token}`,
	};

	// Anthropic 모델일 때 interleaved thinking beta 헤더 추가
	if (isAnthropicModel(params.modelId)) {
		headers["anthropic-beta"] = "interleaved-thinking-2025-05-14";
	}

	// opencode 패턴: 기존 x-api-key, 소문자 authorization 삭제
	headers["x-api-key"] = null;
	headers["authorization"] = null;

	return headers;
}
