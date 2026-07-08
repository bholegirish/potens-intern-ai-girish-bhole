import { CATEGORIES, PRIORITIES } from "../categories.js";

const ETA_BY_PRIORITY = {
  P0: "within the next 15-30 minutes",
  P1: "within the next few hours",
  P2: "within 1-2 business days",
};

/**
 * Real function backing the `draft_acknowledgment` tool.
 * Deterministic templating (not another LLM call) so the drafted message
 * is guaranteed to reflect the category/priority the agent has already decided.
 */
export function draftAcknowledgment({ category, priority, summary, userName }) {
  const categoryLabel = CATEGORIES[category]?.label ?? category;
  const priorityLabel = PRIORITIES[priority]?.label ?? priority;
  const eta = ETA_BY_PRIORITY[priority] ?? "as soon as possible";
  const greeting = userName ? `Hi ${userName},` : "Hi,";

  const message =
    `${greeting}\n\n` +
    `Thanks for reaching out. We've logged your issue ("${summary}") under ${categoryLabel} ` +
    `with ${priorityLabel} priority, and our team will follow up ${eta}.\n\n` +
    `We'll keep you posted on progress. Reply to this message if anything changes on your end.\n\n` +
    `— IT Support`;

  return { category, priority, message };
}

export const draftAcknowledgmentSchema = {
  type: "function",
  function: {
    name: "draft_acknowledgment",
    description:
      "Draft a short acknowledgment message to send back to the ticket submitter, reflecting the assigned category and priority.",
    parameters: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description: "The category assigned to this ticket.",
        },
        priority: {
          type: "string",
          description: "The priority assigned to this ticket (P0, P1, or P2).",
        },
        summary: {
          type: "string",
          description: "A short one-line summary of the issue.",
        },
        userName: {
          type: "string",
          description: "Optional name of the ticket submitter, for personalization.",
        },
      },
      required: ["category", "priority", "summary"],
    },
  },
};
