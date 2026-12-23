## 1. Provider registry and routing

- [x] 1.1 Remove Mistral from the provider registry and large-context fallback order.
- [x] 1.2 Remove Mistral-only model discovery and CLI credential/help references.
- [x] 1.3 Refresh verified static model defaults for Cerebras, Groq, Gemini, NVIDIA, Cloudflare, and Cohere.

## 2. Configuration and tests

- [x] 2.1 Regenerate `.env.example` and remove only Mistral-specific entries from local `.env`, preserving unrelated values.
- [x] 2.2 Update provider default, fallback-order, and adapter tests; add assertions that Mistral is absent.
- [x] 2.3 Run typecheck, lint, unit tests, environment drift check, and build.

## 3. Documentation and verification

- [x] 3.1 Update README, AGENTS.md, and GitHub Pages provider counts, model examples, provider lists, and fallback examples.
- [x] 3.2 Validate the OpenSpec change and confirm no runtime Mistral-provider references remain.
- [x] 3.3 Run Codex review, fix findings, then execute the repository review-and-commit skill workflow.
- [x] 3.4 Align Groq default rate limits with the published Free Plan and document the Preview-model caveat.
