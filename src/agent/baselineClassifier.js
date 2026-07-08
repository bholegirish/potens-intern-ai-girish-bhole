import Groq from "groq-sdk";
import { CATEGORIES, PRIORITIES, TOOL_NAMES } from "../categories.js";

function formatSection(record) {
  return Object.entries(record)
    .map(([key, { label, description }]) => `- ${key} (${label}): ${description}`)
    .join("\n");
}

function buildBaselinePrompt() {
  return `You are an IT support ticket classifier. Given a free-text ticket, classify it directly — you have no tools and no access to a knowledge base or ticket history, so rely only on the text itself.

## Categories
${formatSection(CATEGORIES)}

## Priority scheme
${formatSection(PRIORITIES)}

Respond with ONLY a single JSON object, no markdown fences, no extra text:
{"category": "<category key>", "priority": "P0" | "P1" | "P2", "next_tool": "<one of: ${TOOL_NAMES.join(", ")}>", "reasoning": "<one sentence>", "confidence": <number between 0 and 1>}`;
}

function extractJson(content) {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const raw = fenced ? fenced[1] : content;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  return JSON.parse(raw.slice(start, end + 1));
}

/**
 * Baseline for comparison against the tool-calling agent (src/agent/triageAgent.js):
 * a single prompt, single completion, no tool calls, no grounding in KB or past
 * tickets. Used to quantify what real tool calling actually buys us.
 */
export async function runBaselineClassifier({ text, metadata = {} }, options = {}) {
  const apiKey = options.apiKey ?? process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not set. Copy .env.example to .env and add your key.");
  }
  const model = options.model ?? process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
  const groq = new Groq({ apiKey });

  const completion = await groq.chat.completions.create({
    model,
    messages: [
      { role: "system", content: buildBaselinePrompt() },
      { role: "user", content: `Ticket text:\n${text}\n\nMetadata: ${JSON.stringify(metadata)}` },
    ],
    temperature: 0.2,
  });

  return extractJson(completion.choices[0].message.content ?? "");
}
