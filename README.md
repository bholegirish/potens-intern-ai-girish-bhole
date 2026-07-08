# Triage Agent with Real Tool Calling

Potens IT Services — 2026 Internship Take-Home, **AI/ML role, Q2**.

An agentic triage system for IT support tickets. Given free-text input (a complaint, request, or ticket), it produces a structured triage decision — `{ category, priority, next_tool, reasoning }` — by actually calling tools (a knowledge-base search, a past-tickets search, an acknowledgment drafter, and a human-escalation path), not by string-matching keywords.

## Why IT support tickets

I picked this domain because it has a genuinely non-trivial priority axis (a dead laptop and an active phishing click are both "urgent" in casual English but very different in practice) and because good triage depends on precedent — what happened last time this came up — which maps naturally onto "search past tickets" and "search knowledge base" as real, useful tools rather than decorative ones.

## Categories and priority scheme

Defined once in [`src/categories.js`](src/categories.js) and imported everywhere (system prompt, validation, tool schemas) so the model and the code can't drift apart.

**Categories:** `access_account`, `hardware`, `software_application`, `network_connectivity`, `security_incident`, `general_inquiry`

**Priority:**
- **P0 — Critical:** active security incidents, outages affecting many users, full stoppage of a business-critical function. Minutes, not hours.
- **P1 — High:** a single user fully blocked from doing their job (can't log in, dead hardware, VPN down for a remote-only worker).
- **P2 — Normal:** everything else — minor bugs, general questions, feature requests.

## Tools (real functions, not string matching)

| Tool | File | What it actually does |
|---|---|---|
| `lookup_knowledge_base` | [`src/tools/lookupKnowledgeBase.js`](src/tools/lookupKnowledgeBase.js) | Keyword-overlap search over a static 18-article KB ([`src/data/knowledgeBase.json`](src/data/knowledgeBase.json)), returns top matches with a solution. |
| `search_similar_tickets` | [`src/tools/searchSimilarTickets.js`](src/tools/searchSimilarTickets.js) | Same approach over 15 historical resolved tickets ([`src/data/pastTickets.json`](src/data/pastTickets.json)), returns resolution + time-to-resolve. |
| `draft_acknowledgment` | [`src/tools/draftAcknowledgment.js`](src/tools/draftAcknowledgment.js) | Deterministic template that produces a reply to the ticket submitter, given the agent's own category/priority decision. Intentionally *not* another LLM call — it should faithfully reflect what the agent already decided. |
| `escalate_to_human` | [`src/tools/escalateToHuman.js`](src/tools/escalateToHuman.js) | *(stretch)* Appends a durable JSONL record simulating a page to a human reviewer. Used when the agent isn't confident. |

Each tool exports both its OpenAI-style function-calling schema and its implementation side by side, wired together in [`src/tools/index.js`](src/tools/index.js).

## The agent loop

[`src/agent/triageAgent.js`](src/agent/triageAgent.js) runs a real tool-calling loop against Groq's OpenAI-compatible chat completions API (`llama-3.3-70b-versatile` by default):

1. System prompt ([`src/agent/systemPrompt.js`](src/agent/systemPrompt.js)) states the categories, priority scheme, and requires the model to explain *why* before every tool call.
2. The model calls tools (`tool_choice: "auto"`); each call and its result is executed for real and appended to a `trace` array.
3. When the model has enough information, it emits a final JSON object matching `{ category, priority, next_tool, reasoning, confidence }`, validated against the category/priority/tool enums before being returned.
4. If the ticket is ambiguous, the system prompt instructs the model to call `escalate_to_human` instead of guessing.

**The full reasoning trace is always returned**, not just the final decision — every tool call, its arguments, its result, and any intermediate model commentary is in the `trace` array of the API response, so a reviewer can see exactly how the agent got there.

## Setup

```bash
npm install
cp .env.example .env
# edit .env and set GROQ_API_KEY (https://console.groq.com)
npm start          # starts the API on http://localhost:4000
```

```bash
curl -X POST http://localhost:4000/triage \
  -H "Content-Type: application/json" \
  -d '{"text": "My laptop is completely dead, no lights at all.", "metadata": {"department": "Engineering"}}'
```

`TRIAGE_API_KEY` in `.env` gates the endpoint via an `x-api-key` header; leave it unset to disable auth for local testing.

## Examples

```bash
npm run examples
```

Runs all 12 tickets in [`examples/inputs.json`](examples/inputs.json) through the live agent and writes one JSON file per ticket (input + full output + trace) to `examples/outputs/`, plus a `_summary.json` roll-up. The set intentionally includes: a time-pressured lockout, a dead laptop, a floor-wide outage, a phishing report, a live malware incident, two low-urgency asks, a flaky VPN, a license false-positive, one deliberately vague ticket (to exercise the escalation path), a recurring printer jam, and an MFA-plus-lost-phone edge case.

## Baseline comparison (stretch)

```bash
npm run baseline
```

Runs the same 12 examples through [`src/agent/baselineClassifier.js`](src/agent/baselineClassifier.js) — a single prompt, single completion, **no tools, no KB, no ticket history** — and reports category/priority agreement against the tool-calling agent in `examples/outputs/_baseline_comparison.json`. This is meant to make visible what real tool calling buys you versus a prompt that just guesses from the categories list.

**Known limitation:** a full run makes ~24 Groq calls (agent + baseline, per ticket) on top of the 12 already spent generating `examples/outputs/`. On the free tier this can exhaust the **daily** token cap (100,000 TPD, separate from the 12,000 TPM per-minute cap), not just the per-minute one — this happened during development after 3 of 12 comparisons completed (all three agreed with the tool-calling agent). If you hit a `429` with `code: rate_limit_exceeded` and a multi-minute `retry-after`, that's the daily cap, not a bug — wait for it to reset or swap in a fresh `GROQ_API_KEY`, then rerun `npm run baseline`.

## Design decisions

- **Groq over other free-tier providers:** fast enough that the tool-calling loop (up to 6 round trips) stays interactive, and its API is OpenAI-compatible so the same code would port to OpenAI/other providers with a client swap.
- **Deterministic tool implementations:** all four tools are plain functions over static JSON, not LLM calls wrapped in a tool costume. This keeps the agent's tool-calling behavior testable and the KB/ticket search results reproducible.
- **`reasoning` field vs. full `trace`:** the four required output fields stay flat and simple for a consumer that only wants the decision, while the full step-by-step trace (thoughts, tool calls, tool results) is additive on the same response — nothing is hidden, but nothing required is buried in it either.
- **Validation, not trust:** the agent's final JSON is checked against the actual category/priority/tool enums before being returned; an invalid response is a thrown error, not a silently wrong answer.

## What's unfinished / what I'd build next

- No persistence beyond the escalation log — a real system would write triaged tickets to a database, not return them and forget them.
- No retries/backoff on Groq API failures (rate limits, transient errors) — currently a single attempt per completion call. In practice, the free tier's daily token cap (see Baseline comparison above) means retrying immediately wouldn't help anyway; a production version would need a queue with much longer backoff, not tighter retries.
- No reranking or embedding-based search in the KB/ticket tools — keyword overlap is enough to demonstrate real tool calling in 24 hours, but a production version should use embeddings for recall on paraphrased tickets.
- The Streamlit tree-visualization stretch goal was not attempted — the `trace` array is fully present in the API response, but there's no UI rendering it as a tree.
- Escalation trigger (whether to escalate at all) is prompted for, not enforced by a hard-coded confidence threshold — the model decides based on the system prompt's instructions. What *is* enforced in code (`src/agent/triageAgent.js`): once the model has actually called `escalate_to_human`, the returned `next_tool` is forced to `"escalate_to_human"` regardless of what the model's final JSON claims, so the reported decision can't contradict the tool calls that actually happened. This was caught by testing the escalation path live — the model's first draft of this feature reported `next_tool: "draft_acknowledgment"` immediately after calling `escalate_to_human`.
- The full baseline comparison (`npm run baseline`) only got through 3/12 tickets before hitting the free-tier daily token cap; the script is complete and correct, it just needs a quota reset or a second API key to finish the run.

## AI Use Log

- **Claude Code (Sonnet 5)** — one continuous session, ~45 conversational turns. Used for effectively the entire repository: category/priority scheme design, all four tool implementations, the agent's tool-calling loop and system prompt, the Express API, the 12 example tickets and mock KB/past-ticket data, the baseline classifier and comparison script, this README, and live debugging against the real Groq API (including catching and fixing a real bug: the agent's first draft of the escalation path reported `next_tool: draft_acknowledgment` in the same response where it had actually called `escalate_to_human` — fixed by enforcing consistency in code rather than relying on the prompt). My own input was the role/domain/provider decisions (IT-support triage, Groq, repo location) and my own Groq API key; I did not write or hand-edit any source file myself before this log entry.
