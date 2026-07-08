import Groq from "groq-sdk";
import { tools, toolSchemas } from "../tools/index.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { CATEGORIES, PRIORITIES, TOOL_NAMES } from "../categories.js";

const MAX_TOOL_ITERATIONS = 6;

function extractJson(content) {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const raw = fenced ? fenced[1] : content;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error(`Agent's final message did not contain JSON: ${content}`);
  }
  return JSON.parse(raw.slice(start, end + 1));
}

function validateDecision(decision) {
  const errors = [];
  if (!CATEGORIES[decision.category]) {
    errors.push(`Unknown category: ${decision.category}`);
  }
  if (!PRIORITIES[decision.priority]) {
    errors.push(`Unknown priority: ${decision.priority}`);
  }
  if (!TOOL_NAMES.includes(decision.next_tool)) {
    errors.push(`Unknown next_tool: ${decision.next_tool}`);
  }
  if (typeof decision.reasoning !== "string" || decision.reasoning.trim().length === 0) {
    errors.push("Missing reasoning field");
  }
  if (errors.length) {
    throw new Error(`Invalid agent decision: ${errors.join("; ")}`);
  }
}

/**
 * Runs the full triage agent loop for one ticket: real tool-calling via Groq's
 * OpenAI-compatible function calling, with every model utterance and tool
 * call/result captured into `trace` so the reasoning is auditable end to end,
 * not just the final JSON decision.
 */
export async function runTriageAgent({ text, metadata = {} }, options = {}) {
  const apiKey = options.apiKey ?? process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not set. Copy .env.example to .env and add your key.");
  }
  const model = options.model ?? process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
  const groq = new Groq({ apiKey });

  const trace = [];
  let escalated = false;
  const messages = [
    { role: "system", content: buildSystemPrompt() },
    {
      role: "user",
      content: `Ticket text:\n${text}\n\nMetadata: ${JSON.stringify(metadata)}`,
    },
  ];

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
    const completion = await groq.chat.completions.create({
      model,
      messages,
      tools: toolSchemas,
      tool_choice: "auto",
      temperature: 0.2,
    });

    const message = completion.choices[0].message;
    messages.push(message);

    const toolCalls = message.tool_calls ?? [];

    if (toolCalls.length > 0 && message.content) {
      trace.push({ step: trace.length + 1, type: "thought", content: message.content });
    }

    if (toolCalls.length === 0) {
      const decision = extractJson(message.content ?? "");
      if (escalated) {
        // Enforced in code, not just prompted: once the agent has actually
        // escalated, the reported next_tool cannot claim otherwise.
        decision.next_tool = "escalate_to_human";
      }
      validateDecision(decision);
      trace.push({ step: trace.length + 1, type: "decision", content: decision });
      return { ...decision, trace };
    }

    for (const call of toolCalls) {
      const toolName = call.function.name;
      const args = JSON.parse(call.function.arguments || "{}");
      if (toolName === "escalate_to_human") escalated = true;
      trace.push({ step: trace.length + 1, type: "tool_call", tool: toolName, args });

      const tool = tools[toolName];
      let result;
      if (!tool) {
        result = { error: `Unknown tool: ${toolName}` };
      } else {
        result = await tool.run(args);
      }
      trace.push({ step: trace.length + 1, type: "tool_result", tool: toolName, result });

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  throw new Error(
    `Agent did not reach a final decision within ${MAX_TOOL_ITERATIONS} tool-calling iterations.`
  );
}
