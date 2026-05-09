import { describe, expect, it } from "vitest";
import {
	buildCopilotDynamicHeaders,
	buildCopilotRequestHeaders,
	hasCopilotVisionInput,
	inferCopilotInitiator,
} from "../src/providers/github-copilot/headers.js";
import type { Message } from "../src/types.js";

// 헬퍼: 간단한 user 메시지 생성
function userMsg(content: string | Message["content"]): Message {
	return { role: "user", content, timestamp: Date.now() } as Message;
}

// 헬퍼: assistant 메시지 생성
function assistantMsg(): Message {
	return {
		role: "assistant",
		content: [{ type: "text", text: "hello" }],
		api: "openai-completions",
		provider: "github-copilot",
		model: "gpt-4o",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: Date.now(),
	};
}

// 헬퍼: toolResult 메시지 생성
function toolResultMsg(content?: Message["content"]): Message {
	return {
		role: "toolResult",
		toolCallId: "call_1",
		toolName: "test",
		content: content ?? [{ type: "text", text: "result" }],
		isError: false,
		timestamp: Date.now(),
	} as Message;
}

describe("inferCopilotInitiator", () => {
	it("빈 메시지 배열 → user", () => {
		expect(inferCopilotInitiator([])).toBe("user");
	});

	it("마지막이 user 텍스트 메시지 → user", () => {
		expect(inferCopilotInitiator([userMsg("hello")])).toBe("user");
	});

	it("마지막이 user 배열 content (텍스트 포함) → user", () => {
		const msg = userMsg([{ type: "text", text: "hello" }]);
		expect(inferCopilotInitiator([msg])).toBe("user");
	});

	it("마지막이 assistant → agent", () => {
		expect(inferCopilotInitiator([userMsg("hi"), assistantMsg()])).toBe("agent");
	});

	it("마지막이 toolResult → agent", () => {
		expect(inferCopilotInitiator([userMsg("hi"), toolResultMsg()])).toBe("agent");
	});

	it("user 메시지 content가 빈 텍스트만 → agent (tool_result 전용 패턴)", () => {
		const msg = userMsg([{ type: "text", text: "" }]);
		expect(inferCopilotInitiator([msg])).toBe("agent");
	});

	it("user 메시지 content가 빈 배열 → agent", () => {
		const msg = userMsg([]);
		expect(inferCopilotInitiator([msg])).toBe("agent");
	});

	it("user 메시지 content에 이미지만 → user", () => {
		const msg = userMsg([{ type: "image", data: "base64data", mimeType: "image/png" }]);
		expect(inferCopilotInitiator([msg])).toBe("user");
	});
});

describe("hasCopilotVisionInput", () => {
	it("이미지 없는 메시지 → false", () => {
		expect(hasCopilotVisionInput([userMsg("hello")])).toBe(false);
	});

	it("user 메시지에 이미지 포함 → true", () => {
		const msg = userMsg([
			{ type: "text", text: "describe" },
			{ type: "image", data: "base64", mimeType: "image/png" },
		]);
		expect(hasCopilotVisionInput([msg])).toBe(true);
	});

	it("toolResult에 이미지 포함 → true", () => {
		const msg = toolResultMsg([{ type: "image", data: "base64", mimeType: "image/jpeg" }]);
		expect(hasCopilotVisionInput([msg])).toBe(true);
	});

	it("assistant 메시지의 이미지는 검사 안함 → false", () => {
		// assistant는 이미지 type이 없으므로 항상 false
		expect(hasCopilotVisionInput([assistantMsg()])).toBe(false);
	});
});

describe("buildCopilotDynamicHeaders", () => {
	it("기본 헤더: X-Initiator + Openai-Intent", () => {
		const headers = buildCopilotDynamicHeaders({
			messages: [userMsg("hello")],
			hasImages: false,
		});
		expect(headers["x-initiator"]).toBe("user");
		expect(headers["Openai-Intent"]).toBe("conversation-edits");
		expect(headers["Copilot-Vision-Request"]).toBeUndefined();
	});

	it("이미지 포함 시 Copilot-Vision-Request 추가", () => {
		const headers = buildCopilotDynamicHeaders({
			messages: [userMsg("hello")],
			hasImages: true,
		});
		expect(headers["Copilot-Vision-Request"]).toBe("true");
	});
});

describe("buildCopilotRequestHeaders", () => {
	it("Authorization: Bearer {token} 주입", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hello")],
			token: "gho_test123",
			modelId: "gpt-4o",
		});
		expect(headers.Authorization).toBe("Bearer gho_test123");
	});

	it("x-api-key와 소문자 authorization 삭제 (null)", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hello")],
			token: "gho_test",
			modelId: "gpt-4o",
		});
		expect(headers["x-api-key"]).toBeNull();
		expect(headers["authorization"]).toBeNull();
	});

	it("비-Anthropic 모델: anthropic-beta 없음", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hello")],
			token: "gho_test",
			modelId: "gpt-4o",
		});
		expect(headers["anthropic-beta"]).toBeUndefined();
	});

	it("Anthropic 모델 (claude-): anthropic-beta 주입", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hello")],
			token: "gho_test",
			modelId: "claude-3.5-sonnet",
		});
		expect(headers["anthropic-beta"]).toBe("interleaved-thinking-2025-05-14");
	});

	it("Anthropic 모델 (anthropic 포함): anthropic-beta 주입", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hello")],
			token: "gho_test",
			modelId: "anthropic/claude-3-opus",
		});
		expect(headers["anthropic-beta"]).toBe("interleaved-thinking-2025-05-14");
	});

	it("이미지 포함 시 Copilot-Vision-Request 추가", () => {
		const msg = userMsg([
			{ type: "text", text: "describe" },
			{ type: "image", data: "base64", mimeType: "image/png" },
		]);
		const headers = buildCopilotRequestHeaders({
			messages: [msg],
			token: "gho_test",
			modelId: "gpt-4o",
		});
		expect(headers["Copilot-Vision-Request"]).toBe("true");
	});

	it("X-Initiator와 Openai-Intent 포함", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hello")],
			token: "gho_test",
			modelId: "gpt-4o",
		});
		expect(headers["x-initiator"]).toBe("user");
		expect(headers["Openai-Intent"]).toBe("conversation-edits");
	});

	it("agent initiator: assistant 뒤 호출", () => {
		const headers = buildCopilotRequestHeaders({
			messages: [userMsg("hi"), assistantMsg()],
			token: "gho_test",
			modelId: "gpt-4o",
		});
		expect(headers["x-initiator"]).toBe("agent");
	});
});
