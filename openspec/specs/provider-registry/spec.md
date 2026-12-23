# Provider Registry Specification

## Purpose

Defines the supported upstream provider catalog and its default model selection so new installations and automatic routing use currently supported provider identities and model IDs.

## Requirements

### Requirement: Supported provider catalog

The system SHALL expose exactly these nine provider tiers in its registry: Cerebras, Groq, Gemini, OpenRouter, NVIDIA NIM, Hugging Face, Cloudflare AI, Cohere, and Local.

#### Scenario: Provider discovery lists supported tiers

- **WHEN** a client requests the provider list or model list
- **THEN** the system SHALL expose only the nine registered provider tiers and SHALL NOT expose Mistral as a provider

#### Scenario: Removed provider is rejected as a tier

- **WHEN** a client configures Mistral in the fallback order or requests a Mistral tier override
- **THEN** the system SHALL treat Mistral as an unknown provider tier and SHALL NOT attempt a Mistral upstream request

### Requirement: Current provider model defaults

The system SHALL use these provider model defaults: Cerebras `qwen-3.8-27b`, Groq `qwen/qwen3.8-27b`, Gemini `gemini-3.8-flash`, NVIDIA NIM `nvidia/nemotron-3.5-super-vl-120b-a12b`, Cloudflare AI `@cf/qwen/qwen3.8-27b`, and Cohere `command-a-plus-05-2026`. OpenRouter SHALL retain `openrouter/free`; Hugging Face SHALL require a user-selected model; Local SHALL retain `qwen2.5-coder:7b`.

#### Scenario: Fresh configuration uses current defaults

- **WHEN** the application loads configuration without explicit provider model overrides
- **THEN** each provider SHALL resolve to the model default specified for that provider in this requirement

#### Scenario: User-selected model overrides the default

- **WHEN** a user configures a provider-specific model value
- **THEN** the system SHALL use that configured model instead of the provider's default

#### Scenario: Dynamic and user-selected providers preserve their model behavior

- **WHEN** a fresh configuration is generated
- **THEN** OpenRouter SHALL use its free-model alias, Hugging Face SHALL leave the model unset and require explicit selection, and Local SHALL retain its Ollama-compatible default

### Requirement: Groq free-tier default limits

The system SHALL default Groq rate limits to 10 requests per minute, 8,000 tokens per minute, and 100 requests per day, matching the published Groq Free Plan limits for the configured model.

#### Scenario: Fresh configuration uses Groq Free Plan limits

- **WHEN** the application loads configuration without explicit Groq rate-limit overrides
- **THEN** Groq SHALL resolve to 10 RPM, 8,000 TPM, and 100 RPD
