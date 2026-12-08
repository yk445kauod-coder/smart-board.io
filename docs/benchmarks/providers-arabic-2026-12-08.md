# Arabic lesson benchmark — configured providers (2026-12-08)

Prompt: «اشرح دورة الماء لطالب في الصف الخامس في ثلاث دقائق. ارسم مخططاً مبسطاً بثلاث خطوات على الأقل، واستخدم كتابة وأشكالاً وأسهماً.»

Command: `pnpm ai:bench:providers <id>` (new script: `scripts/provider-benchmark.ts`).
Scoring (0–100): valid JSON/schema 25, ≥3 steps 15, ≥8 ops 15, ≥2 visual op types 10,
≥3 topic keywords 15, Arabic ratio ≥0.5 10, latency ≤30 s 10 (≤60 s 5).

| Provider | Model | Status | ms | Steps | Ops | Visual types | Keywords | Arabic | Score |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| blockrun | `nvidia/nemotron-3.5-bolt` | ok | 12,271 | 8 | 15 | 7 | 6 | 1.00 | **100** |
| pollinations | `openai-fast` | invalid lesson JSON | 9,029 | 0 | 0 | 0 | 0 | 0 | 0 |
| freeai | `qwen7b` (keyless) | invalid lesson JSON | 22,577 | 0 | 0 | 0 | 0 | 0 | 0 |
| kilo | `particle-ai/particle-1:free` | timeout 90 s | 90,005 | 0 | 0 | 0 | 0 | 0 | 0 |
| ovhcloud | `Qwen3.5-9B` | HTTP 429 (2/min/IP) | 513 | 0 | 0 | 0 | 0 | 0 | 0 |
| openrouter | `particle-ai/particle-1:free` | HTTP 429 | 8,303 | 0 | 0 | 0 | 0 | 0 | 0 |
| workers-ai | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | HTTP 429: daily 10,000 neurons exhausted | 246 | 0 | 0 | 0 | 0 | 0 | 0 |
| codecraft | `claude-opus-4.8` | not run (development-only provider) | — | — | — | — | — | — | — |

## What this proves
- BlockRun produced a schema-valid, Arabic, visual lesson on the first try and is the only
  provider that passed this run.
- The current primary (`workers-ai`) is unavailable for the rest of the UTC day after the free
  neuron allocation is exhausted. Fallback ordering must therefore put a working provider first
  when Workers AI returns 429, which the router already does through `isRetryableProviderError`.
- Keyless limits are real: OVH is 2 requests/min/IP, and this machine shared an IP that had
  already used the allowance.
- Pollinations and Free.ai returned text that failed the lesson schema; they must not be
  treated as drawing providers without a stronger repair step.

## Limits
- One prompt, one run per provider, no blind human review. This is a smoke ranking, not a
  statistical benchmark.
- The machine IP is shared; keyless 429s may differ from a deployed Worker's egress.
- No image/vision quality scoring; only op types and Arabic text were measured.
