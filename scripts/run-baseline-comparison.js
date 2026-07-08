import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { runTriageAgent } from "../src/agent/triageAgent.js";
import { runBaselineClassifier } from "../src/agent/baselineClassifier.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const inputsPath = path.join(here, "..", "examples", "inputs.json");
const outputPath = path.join(here, "..", "examples", "outputs", "_baseline_comparison.json");

async function main() {
  const inputs = JSON.parse(await readFile(inputsPath, "utf-8"));
  const rows = [];
  let agree = 0;

  for (const example of inputs) {
    process.stdout.write(`Comparing ${example.id}... `);
    const [agentResult, baselineResult] = await Promise.all([
      runTriageAgent({ text: example.text, metadata: example.metadata }),
      runBaselineClassifier({ text: example.text, metadata: example.metadata }),
    ]);

    const sameCategory = agentResult.category === baselineResult.category;
    const samePriority = agentResult.priority === baselineResult.priority;
    if (sameCategory && samePriority) agree++;

    rows.push({
      id: example.id,
      agent: {
        category: agentResult.category,
        priority: agentResult.priority,
        next_tool: agentResult.next_tool,
        confidence: agentResult.confidence,
      },
      baseline: {
        category: baselineResult.category,
        priority: baselineResult.priority,
        next_tool: baselineResult.next_tool,
        confidence: baselineResult.confidence,
      },
      agrees: sameCategory && samePriority,
    });
    console.log(sameCategory && samePriority ? "agree" : "DIFFER");
  }

  const report = {
    total: rows.length,
    agreement_count: agree,
    agreement_rate: rows.length ? agree / rows.length : 0,
    rows,
  };
  await writeFile(outputPath, JSON.stringify(report, null, 2), "utf-8");
  console.log(
    `\nAgent and baseline agreed on category+priority for ${agree}/${rows.length} tickets.`
  );
  console.log(`Full report written to examples/outputs/_baseline_comparison.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
