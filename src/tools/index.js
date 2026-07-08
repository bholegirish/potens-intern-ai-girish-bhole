import { lookupKnowledgeBase, lookupKnowledgeBaseSchema } from "./lookupKnowledgeBase.js";
import { searchSimilarTickets, searchSimilarTicketsSchema } from "./searchSimilarTickets.js";
import { draftAcknowledgment, draftAcknowledgmentSchema } from "./draftAcknowledgment.js";
import { escalateToHuman, escalateToHumanSchema } from "./escalateToHuman.js";

// Wiring in one place: schema (what the model sees) + implementation
// (what actually runs) for every tool the agent is allowed to call.
export const tools = {
  lookup_knowledge_base: {
    schema: lookupKnowledgeBaseSchema,
    run: lookupKnowledgeBase,
  },
  search_similar_tickets: {
    schema: searchSimilarTicketsSchema,
    run: searchSimilarTickets,
  },
  draft_acknowledgment: {
    schema: draftAcknowledgmentSchema,
    run: draftAcknowledgment,
  },
  escalate_to_human: {
    schema: escalateToHumanSchema,
    run: escalateToHuman,
  },
};

export const toolSchemas = Object.values(tools).map((t) => t.schema);
