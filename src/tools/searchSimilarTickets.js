import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const dataPath = fileURLToPath(
  new URL("../data/pastTickets.json", import.meta.url)
);

let cache = null;
async function loadTickets() {
  if (!cache) {
    cache = JSON.parse(await readFile(dataPath, "utf-8"));
  }
  return cache;
}

function score(ticket, terms) {
  const haystack = ticket.summary.toLowerCase();
  return terms.reduce(
    (acc, term) => acc + (haystack.includes(term) ? 1 : 0),
    0
  );
}

/**
 * Real function backing the `search_similar_tickets` tool.
 * Surfaces how similar past incidents were actually resolved and how long
 * they took, so the agent can ground priority/category decisions in precedent.
 */
export async function searchSimilarTickets({ description, category }) {
  const tickets = await loadTickets();
  const terms = description.toLowerCase().split(/\W+/).filter(Boolean);

  const matches = tickets
    .filter((t) => !category || t.category === category)
    .map((t) => ({ ticket: t, points: score(t, terms) }))
    .filter((m) => m.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((m) => ({
      id: m.ticket.id,
      category: m.ticket.category,
      summary: m.ticket.summary,
      resolution: m.ticket.resolution,
      resolved_in_minutes: m.ticket.resolved_in_minutes,
      relevance: m.points,
    }));

  return {
    description,
    category: category ?? null,
    matches,
    found: matches.length > 0,
  };
}

export const searchSimilarTicketsSchema = {
  type: "function",
  function: {
    name: "search_similar_tickets",
    description:
      "Search historical past tickets for similar incidents and see how they were resolved and how long resolution took.",
    parameters: {
      type: "object",
      properties: {
        description: {
          type: "string",
          description: "Free-text description of the current issue.",
        },
        category: {
          type: "string",
          description: "Optional category filter to narrow the search.",
        },
      },
      required: ["description"],
    },
  },
};
