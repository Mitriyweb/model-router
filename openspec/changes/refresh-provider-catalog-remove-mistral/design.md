## Context

The project derives configuration, adapters, provider discovery, and the default fallback sequence from `src/providers/definitions.ts`. There is no existing `openspec/specs/` capability baseline in this checkout, so this change introduces the first provider-registry capability specification.

The provider model IDs below were checked against current provider documentation:
- Cerebras: [Choose a Model](https://inference-docs.cerebras.ai/models/choose-a-model) and [API authentication example](https://inference-docs.cerebras.ai/api-reference/authentication).
- Groq: [Supported Models](https://console.groq.com/docs/models).
- Gemini: [Gemini model versions](https://docs.cloud.google.com/gemini/platform/models/model-versions).
- NVIDIA: [Nemotron 3.5 Super VL model card](https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b/modelcard).
- Cloudflare: [Workers AI model catalog](https://developers.cloudflare.com/workers-ai/models/) and [November 2026 deprecation notice](https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/).
- Cohere: [Model overview](https://docs.cohere.com/docs/models).

## Goals / Non-Goals

**Goals:**
- Keep one authoritative nine-provider registry.
- Remove Mistral provider support completely from runtime-visible surfaces.
- Set defaults to current published model IDs and preserve providers whose model is dynamic or user-selected.
- Keep generated environment examples and all public documentation consistent with runtime behavior.

**Non-Goals:**
- Remove references to Mistral as a model family from generic Local/Ollama examples.
- Change provider adapters, protocol translation, rate limits, credentials, or public HTTP contracts beyond removal of the Mistral tier.
- Add automatic upstream model discovery or periodic model-catalog synchronization.

## Decisions

1. **Use one registry as the source of truth.** Remove the Mistral definition from `PROVIDERS`; derive the nine-tier config, adapter map, and generated `.env.example` from the remaining entries as before.
2. **Refresh only verified static defaults.** Use current public IDs for Cerebras, Groq, Gemini, NVIDIA, Cloudflare, and Cohere. Retain OpenRouter's dynamic alias, Hugging Face's required user-specified model, and Local's existing Ollama tag because those have different selection semantics.
3. **Remove stale Mistral-only model discovery.** Delete the Mistral extra model from `GET /v1/models`; registered model defaults continue to be exposed through the normal registry path.
4. **Preserve user configuration except for Mistral.** Remove only `MISTRAL_*` entries and remove `mistral` from `FALLBACK_ORDER` in the developer's local `.env`. Do not rewrite any unrelated values.

## Risks / Trade-offs

- [A provider may change a public model catalog after this change] → Keep defaults centralized and covered by tests; users can override each model through its environment variable.
- [Existing deployments may still specify Mistral] → Document that Mistral is no longer a valid tier; permissive fallback parsing already warns and ignores unknown tiers, while strict mode fails clearly.
- [NVIDIA hosted model availability can vary by account or region] → Treat the selected ID as a valid catalog default, not a guarantee of account entitlement; retain the normal fallback mechanism.

## Migration Plan

1. Remove Mistral-specific entries from local `.env` and generated `.env.example`.
2. Deploy the new registry and refreshed defaults.
3. If an existing custom `FALLBACK_ORDER` contains `mistral`, remove that entry. Replace any explicit Mistral model/tier selection with one of the remaining providers.
4. Roll back by reverting the commit if a provider's upstream endpoint rejects its new model ID; users can temporarily override a model via its `*_MODEL` variable.
