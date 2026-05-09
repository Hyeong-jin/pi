import { afterEach, describe, expect, it, vi } from "vitest";
import {
	getGitHubCopilotBaseUrl,
	githubCopilotOAuthProvider,
	loginGitHubCopilot,
	normalizeDomain,
} from "../src/providers/github-copilot/auth.js";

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

// ============================================================================
// normalizeDomain
// ============================================================================

describe("normalizeDomain", () => {
	it("extracts hostname from full URL", () => {
		expect(normalizeDomain("https://company.ghe.com")).toBe("company.ghe.com");
	});

	it("treats bare domain as hostname", () => {
		expect(normalizeDomain("company.ghe.com")).toBe("company.ghe.com");
	});

	it("returns null for empty input", () => {
		expect(normalizeDomain("")).toBeNull();
		expect(normalizeDomain("  ")).toBeNull();
	});
});

// ============================================================================
// getGitHubCopilotBaseUrl
// ============================================================================

describe("getGitHubCopilotBaseUrl", () => {
	it("returns api.githubcopilot.com for public GitHub", () => {
		expect(getGitHubCopilotBaseUrl()).toBe("https://api.githubcopilot.com");
		expect(getGitHubCopilotBaseUrl(undefined)).toBe("https://api.githubcopilot.com");
	});

	it("returns copilot-api.{domain} for enterprise", () => {
		expect(getGitHubCopilotBaseUrl("company.ghe.com")).toBe("https://copilot-api.company.ghe.com");
	});
});

// ============================================================================
// githubCopilotOAuthProvider interface
// ============================================================================

describe("githubCopilotOAuthProvider", () => {
	it("has correct id and name", () => {
		expect(githubCopilotOAuthProvider.id).toBe("github-copilot");
		expect(githubCopilotOAuthProvider.name).toBe("GitHub Copilot");
	});

	it("getApiKey returns empty string", () => {
		const creds = { refresh: "tok", access: "tok", expires: 0 };
		expect(githubCopilotOAuthProvider.getApiKey(creds)).toBe("");
	});

	it("refreshToken is a no-op that returns same credentials", async () => {
		const creds = { refresh: "tok", access: "tok", expires: 0 };
		const result = await githubCopilotOAuthProvider.refreshToken(creds);
		expect(result).toBe(creds);
	});

	it("modifyModels injects baseUrl for github-copilot models", () => {
		const models = [
			{ provider: "github-copilot", id: "gpt-4o", baseUrl: "" },
			{ provider: "openai", id: "gpt-4o", baseUrl: "https://api.openai.com" },
		] as any[];
		const creds = { refresh: "tok", access: "tok", expires: 0 };
		const result = githubCopilotOAuthProvider.modifyModels!(models, creds);
		expect(result[0].baseUrl).toBe("https://api.githubcopilot.com");
		expect(result[1].baseUrl).toBe("https://api.openai.com");
	});

	it("modifyModels uses enterprise URL when set", () => {
		const models = [{ provider: "github-copilot", id: "gpt-4o", baseUrl: "" }] as any[];
		const creds = { refresh: "tok", access: "tok", expires: 0, enterpriseUrl: "company.ghe.com" };
		const result = githubCopilotOAuthProvider.modifyModels!(models, creds);
		expect(result[0].baseUrl).toBe("https://copilot-api.company.ghe.com");
	});
});

// ============================================================================
// loginGitHubCopilot — Device Code Flow
// ============================================================================

describe("loginGitHubCopilot device code flow", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it("uses opencode Client ID (Ov23li8tweQw6odWQebz)", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-03-09T00:00:00Z"));

		const fetchMock = vi.fn(async (input: unknown, init?: RequestInit): Promise<Response> => {
			const url = getUrl(input);

			if (url.endsWith("/login/device/code")) {
				const body = String(init?.body);
				expect(body).toContain("client_id=Ov23li8tweQw6odWQebz");
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD-EFGH",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				const body = String(init?.body);
				expect(body).toContain("client_id=Ov23li8tweQw6odWQebz");
				return jsonResponse({ access_token: "ghu_test_token" });
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		// interval * 1000 + 3000 = 8000ms
		await vi.advanceTimersByTimeAsync(8000);
		const result = await loginPromise;

		expect(result.refresh).toBe("ghu_test_token");
		expect(result.access).toBe("ghu_test_token");
		expect(result.expires).toBe(0);
	});

	it("uses pi User-Agent header", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-03-09T00:00:00Z"));

		let capturedUserAgent: string | undefined;

		const fetchMock = vi.fn(async (input: unknown, init?: RequestInit): Promise<Response> => {
			const url = getUrl(input);

			if (url.endsWith("/login/device/code")) {
				capturedUserAgent = (init?.headers as Record<string, string>)?.["User-Agent"];
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD-EFGH",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				return jsonResponse({ access_token: "ghu_test" });
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		await vi.advanceTimersByTimeAsync(8000);
		await loginPromise;

		expect(capturedUserAgent).toMatch(/^pi\//);
	});

	it("stores GitHub access token directly with expires: 0 (no 2nd token exchange)", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-03-09T00:00:00Z"));

		const fetchedUrls: string[] = [];

		const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
			const url = getUrl(input);
			fetchedUrls.push(url);

			if (url.endsWith("/login/device/code")) {
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				return jsonResponse({ access_token: "ghu_direct_token" });
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		await vi.advanceTimersByTimeAsync(8000);
		const result = await loginPromise;

		// access token을 직접 저장
		expect(result.refresh).toBe("ghu_direct_token");
		expect(result.access).toBe("ghu_direct_token");
		expect(result.expires).toBe(0);

		// copilot_internal/v2/token 호출 없음
		expect(fetchedUrls.some((u) => u.includes("copilot_internal"))).toBe(false);
		// enableAllGitHubCopilotModels 호출 없음 (models/*/policy)
		expect(fetchedUrls.some((u) => u.includes("/models/") && u.includes("/policy"))).toBe(false);
	});

	it("polls with interval * 1000 + 3000ms safety margin (opencode pattern)", async () => {
		vi.useFakeTimers();
		const startTime = new Date("2026-03-09T00:00:00Z");
		vi.setSystemTime(startTime);

		const pollTimes: number[] = [];

		const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
			const url = getUrl(input);

			if (url.endsWith("/login/device/code")) {
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				pollTimes.push(Date.now());
				if (pollTimes.length < 2) {
					return jsonResponse({ error: "authorization_pending" });
				}
				return jsonResponse({ access_token: "ghu_tok" });
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		// interval=5 -> 5*1000+3000 = 8000ms
		await vi.advanceTimersByTimeAsync(7999);
		expect(pollTimes).toHaveLength(0);

		await vi.advanceTimersByTimeAsync(1);
		expect(pollTimes).toHaveLength(1);
		expect(pollTimes[0]).toBe(startTime.getTime() + 8000);

		await vi.advanceTimersByTimeAsync(8000);
		expect(pollTimes).toHaveLength(2);

		await loginPromise;
	});

	it("handles slow_down: uses server interval if provided, otherwise adds 5s", async () => {
		vi.useFakeTimers();
		const startTime = new Date("2026-03-09T00:00:00Z");
		vi.setSystemTime(startTime);

		const pollTimes: number[] = [];
		const responses = [
			jsonResponse({ error: "authorization_pending" }),
			jsonResponse({ error: "slow_down", interval: 10 }),
			jsonResponse({ access_token: "ghu_tok" }),
		];

		const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
			const url = getUrl(input);

			if (url.endsWith("/login/device/code")) {
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				pollTimes.push(Date.now());
				return responses.shift()!;
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		// 1st poll: 8000ms (5*1000+3000)
		await vi.advanceTimersByTimeAsync(8000);
		expect(pollTimes).toHaveLength(1);

		// 2nd poll: still at original interval 8000ms
		await vi.advanceTimersByTimeAsync(8000);
		expect(pollTimes).toHaveLength(2);

		// 3rd poll: slow_down with interval=10 -> 10*1000+3000 = 13000ms
		await vi.advanceTimersByTimeAsync(12999);
		expect(pollTimes).toHaveLength(2);

		await vi.advanceTimersByTimeAsync(1);
		expect(pollTimes).toHaveLength(3);

		await loginPromise;
	});

	it("handles slow_down without server interval: adds 5000ms", async () => {
		vi.useFakeTimers();
		const startTime = new Date("2026-03-09T00:00:00Z");
		vi.setSystemTime(startTime);

		const pollTimes: number[] = [];
		const responses = [
			jsonResponse({ error: "slow_down" }), // no interval field
			jsonResponse({ access_token: "ghu_tok" }),
		];

		const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
			const url = getUrl(input);

			if (url.endsWith("/login/device/code")) {
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				pollTimes.push(Date.now());
				return responses.shift()!;
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		// 1st poll: 8000ms
		await vi.advanceTimersByTimeAsync(8000);
		expect(pollTimes).toHaveLength(1);

		// slow_down without interval: 8000 + 5000 = 13000ms
		await vi.advanceTimersByTimeAsync(12999);
		expect(pollTimes).toHaveLength(1);

		await vi.advanceTimersByTimeAsync(1);
		expect(pollTimes).toHaveLength(2);

		await loginPromise;
	});

	it("uses enterprise domain for device flow URLs", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-03-09T00:00:00Z"));

		const fetchedUrls: string[] = [];

		const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
			const url = getUrl(input);
			fetchedUrls.push(url);

			if (url.endsWith("/login/device/code")) {
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD",
					verification_uri: "https://company.ghe.com/login/device",
					interval: 5,
					expires_in: 900,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				return jsonResponse({ access_token: "ghu_ent_tok" });
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "company.ghe.com",
		});

		await vi.advanceTimersByTimeAsync(8000);
		const result = await loginPromise;

		expect(fetchedUrls[0]).toContain("company.ghe.com/login/device/code");
		expect(fetchedUrls[1]).toContain("company.ghe.com/login/oauth/access_token");
		expect((result as any).enterpriseUrl).toBe("company.ghe.com");
	});

	it("times out with slow_down message after repeated slow_down responses", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-03-09T00:00:00Z"));

		const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
			const url = getUrl(input);

			if (url.endsWith("/login/device/code")) {
				return jsonResponse({
					device_code: "dc",
					user_code: "ABCD",
					verification_uri: "https://github.com/login/device",
					interval: 5,
					expires_in: 20,
				});
			}

			if (url.endsWith("/login/oauth/access_token")) {
				return jsonResponse({ error: "slow_down", interval: 15 });
			}

			throw new Error(`Unexpected URL: ${url}`);
		});

		vi.stubGlobal("fetch", fetchMock);

		const loginPromise = loginGitHubCopilot({
			onAuth: () => {},
			onPrompt: async () => "",
		});

		// Set up the rejection expectation before advancing timers
		const rejection = expect(loginPromise).rejects.toThrow(/slow_down/);

		await vi.advanceTimersByTimeAsync(30000);

		await rejection;
	});
});
