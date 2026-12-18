# AI

Tolaria has two AI paths: coding agents that can use tools to inspect and edit a vault, and direct model targets that answer in chat mode from note context.

## Coding Agents

The AI panel can stream supported local CLI agents through Tolaria's normalized event layer. Current targets include:

- Claude Code
- Codex
- GitHub Copilot
- OpenCode
- Pi
- Antigravity CLI
- Kiro
- Hermes Agent

Tolaria detects agents installed on the machine. Each agent still owns its authentication, available tools, and runtime behavior.

Coding agents can run in:

- **Vault Safe** mode, limited to file, search, and edit tools.
- **Power User** mode, which can allow local shell commands scoped to the active vault for agents that support shell access.

## Agent Models

AI Chat lists models from the Codex, OpenCode, and Pi CLIs and includes the documented Claude Code aliases. Type an agent, provider, or model name to filter the list.

Model preferences are stored per agent on the current device. Switching agents restores that agent's previous choice, and selecting **Agent default** lets the CLI decide.

Send `/clear` in AI Chat to empty the current conversation. Its agent and model selection stay available for the next message.

## Write and rename notes

Open a Markdown note and press `Ctrl+I` to open the writing dialog. Submit a request to insert the answer at the cursor once generation finishes.

Select text in the note and click the sparkle icon. Submit a request to replace that range once generation finishes.

In an empty note, the first AI insertion adds a title. Notebook saves the content and uses the title to name the file. To rename an existing note, choose **Rename with AI** from the note menu, review the suggested filename, and confirm. The note rename flow also updates wikilinks.

## Direct Models

Direct model targets run in chat mode. They receive the active note, linked context, and conversation history, but they do not receive vault-write tools or shell access.

Supported provider shapes include:

- Local models through Ollama or LM Studio.
- Hosted providers such as OpenAI, Anthropic, Gemini, and OpenRouter.
- Custom OpenAI-compatible endpoints.

## External MCP Setup

Tolaria exposes an MCP server for external tools. The setup flow can write Tolaria's MCP entry into Claude Code, Antigravity CLI, Cursor, and a generic MCP config path, and it can also copy the exact JSON snippet for manual setup.

MCP setup is explicit. Closing the dialog leaves third-party config files untouched.

The MCP server can search and read vault content, create notes, update a complete note, or append content to an existing note. `update_note` supports an optional modification-time guard for safer read-modify-write workflows, and both write operations refresh Tolaria after the file changes.

## Why Git Matters For AI

AI-generated changes should be inspectable. Git gives you diffs, history, rollback, and a clear boundary between suggestions and committed work.
