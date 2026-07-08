import "dotenv/config";
import express from "express";
import cors from "cors";
import { runTriageAgent } from "./agent/triageAgent.js";

const app = express();
app.use(cors());
app.use(express.json());

function requireApiKey(req, res, next) {
  const expected = process.env.TRIAGE_API_KEY;
  if (!expected) return next(); // no key configured -> auth disabled for local dev
  const provided = req.header("x-api-key");
  if (provided !== expected) {
    return res.status(401).json({ error: "Missing or invalid x-api-key header" });
  }
  next();
}

app.get("/health", (req, res) => res.json({ ok: true }));

app.post("/triage", requireApiKey, async (req, res) => {
  const { text, metadata } = req.body ?? {};
  if (typeof text !== "string" || text.trim().length === 0) {
    return res.status(400).json({ error: "Request body must include a non-empty 'text' string." });
  }

  try {
    const result = await runTriageAgent({ text, metadata });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Triage agent API listening on http://localhost:${port}`);
});
