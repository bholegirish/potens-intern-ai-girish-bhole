import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dataPath = fileURLToPath(
  new URL("../data/knowledgeBase.json", import.meta.url)
);

let cache = null;
async function loadArticles() {
  if (!cache) {
    cache = JSON.parse(await readFile(dataPath, "utf-8"));
  }
  return cache;
}

function score(article, terms) {
  const haystack = [article.title, ...article.keywords]
    .join(" ")
    .toLowerCase();
  return terms.reduce(
    (acc, term) => acc + (haystack.includes(term) ? 1 : 0),
    0
  );
}

/**
 * Real function backing the `lookup_knowledge_base` tool.
 * Keyword-overlap search over a static KB — no LLM call inside the tool itself,
 * so the agent's tool-calling loop stays testable and deterministic.
 */
export async function lookupKnowledgeBase({ query, category }) {
  const articles = await loadArticles();
  const terms = query.toLowerCase().split(/\W+/).filter(Boolean);

  const matches = articles
    .filter((a) => !category || a.category === category)
    .map((a) => ({ article: a, points: score(a, terms) }))
    .filter((m) => m.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((m) => ({
      id: m.article.id,
      title: m.article.title,
      category: m.article.category,
      solution: m.article.solution,
      relevance: m.points,
    }));

  return {
    query,
    category: category ?? null,
    matches,
    found: matches.length > 0,
  };
}

export const lookupKnowledgeBaseSchema = {
  type: "function",
  function: {
    name: "lookup_knowledge_base",
    description:
      "Search the internal IT knowledge base for known issues and their standard solutions, using a free-text query and an optional category filter.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Free-text description of the problem to search for.",
        },
        category: {
          type: "string",
          description: "Optional category filter to narrow the search.",
        },
      },
      required: ["query"],
    },
  },
};
