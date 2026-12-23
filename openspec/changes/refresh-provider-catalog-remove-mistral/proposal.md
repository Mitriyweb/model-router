## Why

The provider registry still exposes Mistral as a first-class upstream even though the project is moving to a smaller, refreshed provider set. Several configured model defaults are also stale or no longer representative of the providers' current public catalogs, which makes fresh installations prone to upstream model errors.

## What Changes

- **BREAKING**: Remove Mistral from the supported provider registry, generated configuration, routing order, CLI help, model discovery, tests, and public documentation.
- Refresh the default model IDs for Cerebras, Groq, Gemini, NVIDIA NIM, Cloudflare Workers AI, and Cohere using each provider's current published catalog.
- Keep OpenRouter's dynamic `openrouter/free` alias, Hugging Face's user-selected model behavior, and the local Ollama default unchanged.
- Remove Mistral-specific credentials from the local `.env` without changing any other credentials or settings.
- Add OpenSpec capability requirements and regression coverage for the supported provider set and model defaults.

## Capabilities

### New Capabilities
- `provider-registry`: Defines the supported provider catalog, provider model defaults, and provider removal behavior.

### Modified Capabilities
- None. This checkout had no existing OpenSpec capability specifications; this change establishes the first capability specification.

## Impact

- Provider registry and routing: `src/providers/definitions.ts`, `src/routing/planner.ts`, `src/server/handlers.ts`, and CLI configuration help.
- Tests: provider defaults, routing order, model listing, and E2E adapter coverage.
- Generated and user configuration: `.env.example` and only Mistral-specific lines in the local `.env`.
- Documentation: README, AGENTS.md, and GitHub Pages.
- No new runtime dependencies or API endpoint changes.
