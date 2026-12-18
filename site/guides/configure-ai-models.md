# Configure AI Models

## Switch an agent model

Open the Agent and model selector beside the AI Chat input. Choose a model under Claude Code, Codex, OpenCode, or Pi. The next message uses that model. Choose **Agent default** to use the model set in the agent's own configuration.

OpenCode and Pi show the models reported by their installed CLI. Settings → AI Agents shows which agents are installed and lets you choose the default target.

## Configured direct models

Direct model targets support chat over note context without giving an agent vault-write tools.

## Local Models

Local model targets are for tools such as Ollama and LM Studio. They usually need a base URL and model ID, and they usually do not need an API key.

## API Models

API model targets are for hosted providers such as OpenAI, Anthropic, Gemini, OpenRouter, or another OpenAI-compatible endpoint.

Tolaria does not store provider API keys in vault settings. Choose one of the supported key paths:

- Save the key locally on this device.
- Read the key from an environment variable.
- Use no key for local providers that do not require one.

Previously configured direct models are available in the AI Chat selector and the default target picker.
