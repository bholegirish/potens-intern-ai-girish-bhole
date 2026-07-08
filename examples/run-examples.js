import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { runTriageAgent } from "../src/agent/triageAgent.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const inputsPath = path.join(here, "inputs.json");
const outputsDir = path.join(here, "outputs");

async function main() {
  const inputs = JSON.parse(await readFile(inputsPath, "utf-8"));
  await mkdir(outputsDir, { recursive: true });

  const summary = [];
  for (const example of inputs) {
    process.stdout.write(`Running ${example.id}... `);
    try {
      const result = await runTriageAgent({ text: example.text, metadata: example.metadata });
      await writeFile(
        path.join(outputsDir, `${example.id}.json`),
        JSON.stringify({ input: example, output: result }, null, 2),
        "utf-8"
      );
      summary.push({
        id: example.id,
        category: result.category,
        priority: result.priority,
        next_tool: result.next_tool,
        confidence: result.confidence,
      });
      console.log(`ok -> ${result.category} / ${result.priority} / ${result.next_tool}`);
    } catch (err) {
      console.log(`FAILED: ${err.message}`);
      summary.push({ id: example.id, error: err.message });
    }
  }

  await writeFile(
    path.join(outputsDir, "_summary.json"),
    JSON.stringify(summary, null, 2),
    "utf-8"
  );
  console.log(`\nDone. Wrote ${summary.length} results to examples/outputs/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
