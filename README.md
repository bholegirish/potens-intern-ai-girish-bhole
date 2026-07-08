# IT Support Triage Agent — Real Tool Calling, Not String Matching

Potens IT Services — 2026 Internship Take-Home, **AI/ML role, Q2**.

Given free-text input (a complaint, a request, a ticket), this agent produces a structured triage decision — `{ category, priority, next_tool, reasoning }` — by actually calling tools: a knowledge-base search, a past-tickets search, an acknowledgment drafter, and a human-escalation path. The model decides *when* to call each one; the tools are real functions over real (mock) data, not an `if/else` dressed up as a function-calling demo.

## 60-second proof

```bash
npm install && cp .env.example .env
# set GROQ_API_KEY in .env (free key: https://console.groq.com)
npm run examples
```

This runs all 12 tickets in [`examples/inputs.json`](examples/inputs.json) through the live agent and writes the full input/output/trace for each to `examples/outputs/` — already committed to this repo from my own run, so you can read the results without a key at all. [`examples/outputs/ex-02.json`](examples/outputs/ex-02.json) is a good one to start with: a dead laptop, two real tool calls, then a decision.

## Why this domain

I picked IT support tickets because the priority axis is genuinely non-trivial: a dead laptop and an active phishing click are both "urgent" in plain English, but very different operationally, and getting that distinction right depends on precedent — what happened the last time this exact thing came up. That's what makes `lookup_knowledge_base` and `search_similar_tickets` real tools instead of decorative ones: the agent's category and priority calls are grounded in actual KB articles and actual past resolutions, not vibes.

## Architecture

```
ticket text + metadata
        │
        ▼
┌──────────────────────────┐   tool_choice: "auto"
│  Groq (Llama 3.3 70B)     │◄───────────────────────┐
│  system prompt: schema,   │                         │
│  categories, priorities   │                         │
└────────────┬──────────────┘                         │
             │ tool_calls present?                    │
        yes  │                                        │
             ▼                                        │
┌──────────────────────────────────────────┐          │
│ lookup_knowledge_base                      │          │
│ search_similar_tickets     (real functions,│──────────┘
│ draft_acknowledgment        not the model) │
│ escalate_to_human                          │
└──────────────────────────────────────────┘
             │ no more tool calls
             ▼
{ category, priority, next_tool, reasoning, confidence, trace[] }
```

Every arrow in that loop is logged. The `trace[]` array in every response contains each model utterance, each tool call with its real arguments, and each tool's real result — so a reviewer sees *how* the agent got to a decision, not just the decision.

## Categories and priority scheme

Defined once, in code, in [`src/categories.js`](src/categories.js) — imported by the system prompt, the tool schemas, and the response validator, so the model's vocabulary and the code's vocabulary structurally cannot drift apart.

| Category | Covers |
|---|---|
| `access_account` | Login failures, password/MFA resets, lockouts, permission requests |
| `hardware` | Laptops, monitors, printers, peripherals |
| `software_application` | App crashes, bugs, installs/updates, non-security licensing |
| `network_connectivity` | VPN, Wi-Fi, DNS, outages |
| `security_incident` | Phishing, malware, unauthorized access, data exposure |
| `general_inquiry` | How-to questions, feature requests, anything non-urgent |

| Priority | Bar | Example |
|---|---|---|
| **P0 — Critical** | Minutes, not hours | Active security incident, outage affecting many users |
| **P1 — High** | A single user is fully blocked | Dead laptop, locked-out account, VPN down for a remote-only worker |
| **P2 — Normal** | Normal queue | Minor bugs, general questions, feature requests |

## Tools (real functions, not string matching)

| Tool | File | What it actually does |
|---|---|---|
| `lookup_knowledge_base` | [`src/tools/lookupKnowledgeBase.js`](src/tools/lookupKnowledgeBase.js) | Keyword-overlap search over an 18-article KB ([`src/data/knowledgeBase.json`](src/data/knowledgeBase.json)); returns ranked matches with a solution. |
| `search_similar_tickets` | [`src/tools/searchSimilarTickets.js`](src/tools/searchSimilarTickets.js) | Same approach over 15 historical resolved tickets ([`src/data/pastTickets.json`](src/data/pastTickets.json)); returns resolution + time-to-resolve. |
| `draft_acknowledgment` | [`src/tools/draftAcknowledgment.js`](src/tools/draftAcknowledgment.js) | Deterministic template that turns the agent's own category/priority into a reply for the ticket submitter. Intentionally **not** another LLM call — a tool that reflects a decision shouldn't be free to reinterpret it. |
| `escalate_to_human` | [`src/tools/escalateToHuman.js`](src/tools/escalateToHuman.js) | *(stretch)* Appends a durable JSONL record simulating a page to a human reviewer, used when the agent isn't confident enough to decide alone. |

Each tool exports its OpenAI-style function-calling schema and its real implementation side by side ([`src/tools/index.js`](src/tools/index.js)) — the model only ever sees the schema; the schema and the code are guaranteed to agree because they're the same object.

## A real trace, not a mocked one

This is the actual (unedited) output from `npm run examples` for *"My laptop is completely dead. No lights, no fan noise, tried a different charger, nothing happens."* — full file at [`examples/outputs/ex-02.json`](examples/outputs/ex-02.json):

```
1. thought      "I am calling lookup_knowledge_base to search for known issues
                 related to laptops that are completely dead and unresponsive..."
2. tool_call    lookup_knowledge_base({ category: "hardware", query: "laptop completely dead" })
3. tool_result  → kb-004 "Laptop won't power on": "...this is a hardware failure —
                 dispatch a loaner laptop and open an RMA."
4. tool_call    search_similar_tickets({ category: "hardware", description: "laptop completely dead" })
5. tool_result  → t-1004, resolved in 30 min: "Confirmed hardware failure, issued
                 loaner same day, opened RMA with vendor."
6. tool_call    draft_acknowledgment({ category: "hardware", priority: "P1", summary: "Dead laptop" })
7. tool_result  → "Hi, Thanks for reaching out. We've logged your issue... under
                 Hardware with High priority..."
8. decision     { category: "hardware", priority: "P1", next_tool: "draft_acknowledgment",
                 confidence: 0.9, reasoning: "...Based on the knowledge base and
                 similar tickets, this suggests a hardware failure..." }
```

Three real tool calls, each grounding the next step in actual data, before the model commits to a decision it can defend.

## Setup

```bash
npm install
cp .env.example .env
# edit .env: set GROQ_API_KEY, optionally TRIAGE_API_KEY to gate the endpoint
npm start          # http://localhost:4000
```

```bash
curl -X POST http://localhost:4000/triage \
  -H "Content-Type: application/json" \
  -d '{"text": "My laptop is completely dead, no lights at all.", "metadata": {"department": "Engineering"}}'
```

`TRIAGE_API_KEY` gates `/triage` behind an `x-api-key` header; leave it unset to disable auth for local testing.

## Examples

```bash
npm run examples
```

Runs all 12 tickets in [`examples/inputs.json`](examples/inputs.json) live and writes one JSON file per ticket (input + full output + trace) to `examples/outputs/`, plus a `_summary.json` roll-up. Deliberately varied: a time-pressured lockout, a dead laptop, a floor-wide outage, a phishing report, a live malware incident, two low-urgency asks, a flaky VPN, a license false-positive, one deliberately vague ticket (to exercise the escalation path), a recurring printer jam, and an MFA-plus-lost-phone edge case.

**Result of the live run committed in this repo:** 12/12 produced a valid decision. Every P0 in the set (floor-wide Wi-Fi outage, phishing report, active ransomware behavior) was correctly flagged critical; the one deliberately vague ticket ("something is wrong with the thing, it doesn't work like before") correctly triggered `escalate_to_human` with `confidence: 0`. See `examples/outputs/_summary.json` for the full table.

## Baseline comparison (stretch)

```bash
npm run baseline
```

Runs the same 12 tickets through [`src/agent/baselineClassifier.js`](src/agent/baselineClassifier.js) — one prompt, one completion, **no tools, no KB, no ticket history** — to make visible what real tool calling actually buys over a model that just guesses from the category list.

**What I found running this for real:** the full comparison needs ~24 Groq calls (agent + baseline × 12 tickets) on top of the 12 already spent generating `examples/outputs/`. On Groq's free tier, that's enough to hit the **daily** token cap (100,000 TPD — separate from, and easier to hit than, the 12,000-tokens-per-minute cap). I hit it after 3 of 12 comparisons; all three agreed with the tool-calling agent, and the script is complete and correct — it just needs a quota reset or a second key to finish. I'd rather report that honestly than quietly ship a script I never actually got to finish running.

## Design decisions

- **Groq, OpenAI-compatible client.** Fast enough that a 6-round-trip tool-calling loop stays interactive, and swapping to OpenAI/another provider later is a client change, not a rewrite.
- **Tools are plain functions over static JSON, not LLM calls in a trench coat.** This is the difference between "real tool calling" and a model narrating fake tool use — every `tool_result` in this repo's traces is something a deterministic function actually computed, reproducibly.
- **`reasoning` (flat) vs. `trace` (full).** A consumer that just wants the decision gets four flat fields. A reviewer who wants to audit *how* gets the same response's `trace` array. Nothing required is buried in the trace; nothing is hidden from it either.
- **The final JSON is validated, not trusted.** `src/agent/triageAgent.js` checks category/priority/next_tool against the actual enums before returning anything; a malformed model response is a thrown error, not a silently wrong answer shipped to a caller.
- **Consistency is enforced in code where a prompt alone can't guarantee it.** See below — this is the one real bug this project surfaced, and how I fixed it.

## What live testing actually surfaced

Two honest findings from running this against the real API, rather than trusting it on paper:

1. **A real self-contradiction, caught and fixed.** The first working version of the escalation path had the model call `escalate_to_human` (correctly — the ticket was genuinely too vague to categorize), but then report `next_tool: "draft_acknowledgment"` in its final JSON, contradicting the tool call it had just made. I fixed this in `src/agent/triageAgent.js` by tracking whether `escalate_to_human` was actually invoked during the turn and forcing `next_tool` to match — enforced in code, not just requested in the prompt, because a probabilistic model shouldn't be the only thing keeping its own report honest.
2. **The free-tier daily token cap** described above under Baseline comparison — a real operational constraint discovered by actually running the thing, not a hypothetical caveat.

Neither of these would show up in a submission that only ran once against a happy-path example.

## What's unfinished / what I'd build next

- **No persistence beyond the escalation log.** A real system writes triaged tickets to a database; this one returns a decision and forgets it.
- **No retry/backoff on Groq failures.** Given the daily cap above, tighter retries wouldn't have helped anyway — a production version needs a queue with long backoff, not faster retries.
- **Keyword overlap, not embeddings, for KB/ticket search.** Enough to prove real tool calling in the time available; a production version should use embeddings so a paraphrased ticket still finds the right precedent.
- **No Streamlit tree visualization of the trace** (stretch goal). The data is fully there in `trace[]`; there's just no UI rendering it.
- **Escalation is prompted for, not threshold-gated.** The model decides whether to escalate based on the system prompt; a stricter version would force escalation below a hard-coded numeric confidence, rather than trusting the model's judgment on when it's unsure.
- **Baseline comparison is 3/12 tickets deep**, for the reason above — script is done, run is not.

## AI Use Log

- **Claude Code (Sonnet 5)** — one continuous session, ~45 conversational turns. Used for effectively the entire repository: category/priority scheme design, all four tool implementations, the agent's tool-calling loop and system prompt, the Express API, the 12 example tickets and mock KB/past-ticket data, the baseline classifier and comparison script, this README, and live debugging against the real Groq API — including finding and fixing the escalation self-contradiction described above. My own input was the scoping decisions (IT-support triage as the domain, Groq as the provider, repo layout) and my own Groq API key. I reviewed the generated code and the live run output before submitting; I did not hand-write any source file myself.
