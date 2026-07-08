import { appendFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { nanoid } from "nanoid";

const escalationsDir = fileURLToPath(new URL("../../data-runtime/", import.meta.url));
const escalationsFile = path.join(escalationsDir, "escalations.log.jsonl");

/**
 * Real function backing the `escalate_to_human` tool (stretch goal: low-confidence
 * escalation path). Simulates paging a human reviewer by appending a durable record
 * that a real on-call dashboard could tail.
 */
export async function escalateToHuman({ reason, ticketSummary, confidence }) {
  await mkdir(escalationsDir, { recursive: true });
  const record = {
    escalation_id: `esc-${nanoid(8)}`,
    reason,
    ticketSummary,
    confidence: confidence ?? null,
    escalated_at: new Date().toISOString(),
  };
  await appendFile(escalationsFile, JSON.stringify(record) + "\n", "utf-8");
  return {
    escalated: true,
    escalation_id: record.escalation_id,
    message:
      "A human reviewer has been notified and will review this ticket before any automated action is taken.",
  };
}

export const escalateToHumanSchema = {
  type: "function",
  function: {
    name: "escalate_to_human",
    description:
      "Escalate the ticket to a human reviewer when the agent is not confident about the correct category, priority, or action. Use this instead of guessing.",
    parameters: {
      type: "object",
      properties: {
        reason: {
          type: "string",
          description: "Why the agent is not confident enough to decide alone.",
        },
        ticketSummary: {
          type: "string",
          description: "A short one-line summary of the ticket being escalated.",
        },
        confidence: {
          type: "number",
          description: "The agent's self-rated confidence from 0 to 1.",
        },
      },
      required: ["reason", "ticketSummary"],
    },
  },
};
