import "./App.testUtils";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";
import {
	AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME,
	CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME,
	createSettings,
	mockCommandResults,
	render,
	SLOW_APP_READY_TIMEOUT_MS,
} from "./App.testUtils";
import type { Settings } from "./types";
import { streamAiAgent } from "./utils/streamAiAgent";

describe("App.integrations", () => {
	it("opens the Add Remote dialog from a desktop menu command", async () => {
		mockCommandResults.git_remote_status = { hasRemote: false };
		render(<App />);
		await screen.findByTestId("sidebar-sync");

		act(() => {
			window.__laputaTest?.dispatchBrowserMenuCommand?.("vault-add-remote");
		});

		expect(await screen.findByTestId("add-remote-modal")).toBeVisible();
	});

	it("omits the community banner from the desktop workspace", async () => {
		render(<App />);
		await screen.findByTestId("sidebar-sync");
		expect(screen.queryByTestId("community-banner")).not.toBeInTheDocument();
	});

	it("omits the Contribute and Discord buttons from the desktop sidebar", async () => {
		render(<App />);
		const sidebar = within(await screen.findByTestId("sidebar-utilities"));
		expect(sidebar.queryByRole("button", { name: "Contribute to notebook" })).not.toBeInTheDocument();
		expect(sidebar.queryByTestId("sidebar-discord")).not.toBeInTheDocument();
	});

	it("shows the external AI setup dialog from the menu when AI onboarding is active", async () => {
		localStorage.removeItem(AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME);
		localStorage.removeItem(CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME);
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};
		mockCommandResults.check_mcp_status = "installed";

		render(<App />);

		await waitFor(
			() => {
				expect(screen.getByText("AI is ready")).toBeInTheDocument();
			},
			{ timeout: SLOW_APP_READY_TIMEOUT_MS },
		);

		await waitFor(() => {
			expect(typeof window.__laputaTest?.dispatchBrowserMenuCommand).toBe(
				"function",
			);
		});

		act(() => {
			window.__laputaTest?.dispatchBrowserMenuCommand?.("vault-install-mcp");
		});

		await waitFor(() => {
			expect(screen.getByText("Manage External AI Tools")).toBeInTheDocument();
		});
		expect(screen.getByTestId("mcp-setup-dialog")).toBeInTheDocument();
		expect(screen.queryByText("AI is ready")).not.toBeInTheDocument();
	});

	it("routes right-panel AI chat messages to the selected default agent", async () => {
		mockCommandResults.get_settings = createSettings({
			auto_advance_inbox_after_organize: null,
			default_ai_agent: "codex",
		});
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};

		render(<App />);

		await screen.findByText("All Notes");
		fireEvent.keyDown(window, {
			key: "l",
			code: "KeyL",
			metaKey: true,
			shiftKey: true,
		});

		const input = await screen.findByTestId("agent-input");
		await waitFor(() => {
			expect(input).toHaveAttribute("aria-placeholder", "Ask Codex");
		});

		input.textContent = "Summarize the active vault";
		fireEvent.input(input);
		fireEvent.click(screen.getByTestId("agent-send"));

		await waitFor(() => {
			expect(streamAiAgent).toHaveBeenCalledWith(
				expect.objectContaining({
					agent: "codex",
				}),
			);
		});
	});

	it("waits for saved AI agent settings before sending right-panel messages", async () => {
		let resolveSettings: ((settings: Settings) => void) | null = null;
		mockCommandResults.get_settings = () =>
			new Promise((resolve) => {
				resolveSettings = resolve;
			});
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};

		render(<App />);

		await screen.findByText("All Notes");
		fireEvent.keyDown(window, {
			key: "l",
			code: "KeyL",
			metaKey: true,
			shiftKey: true,
		});

		const input = await screen.findByTestId("agent-input");
		fireEvent.click(screen.getByTestId("agent-send"));

		await act(async () => {
			await Promise.resolve();
		});
		expect(streamAiAgent).not.toHaveBeenCalled();

		await act(async () => {
			resolveSettings?.(
				createSettings({
					auto_advance_inbox_after_organize: null,
					default_ai_agent: "codex",
				}),
			);
		});

		await waitFor(() => {
			expect(input).toHaveAttribute("aria-placeholder", "Ask Codex");
		});

		input.textContent = "Summarize the active vault";
		fireEvent.input(input);
		fireEvent.click(screen.getByTestId("agent-send"));

		await waitFor(() => {
			expect(streamAiAgent).toHaveBeenCalledWith(
				expect.objectContaining({
					agent: "codex",
				}),
			);
		});
	});
});
