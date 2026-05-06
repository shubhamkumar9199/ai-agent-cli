import { OpenAI } from "openai";
import chalk from "chalk";
import { tools } from "./tools.js";
import { systemPrompt } from "./prompts.js";

const MAX_STEPS = 30;
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

let _client;
function getClient() {
  if (!_client) {
    _client = new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
    });
  }
  return _client;
}

function tryParseJSON(raw) {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return { ok: true, value: JSON.parse(raw.slice(start, end + 1)) };
      } catch {}
    }
    return { ok: false, error: "invalid JSON", raw };
  }
}

function printStep(parsed, elapsedMs) {
  const t = elapsedMs ? chalk.dim(` [${(elapsedMs / 1000).toFixed(1)}s]`) : "";
  const content = parsed.content || chalk.dim("(no content)");
  switch (parsed.step) {
    case "START":
      console.log(chalk.cyan.bold("\n▶ START") + t);
      console.log(chalk.cyan("  ") + content);
      break;
    case "THINK":
      console.log(chalk.gray("🧠 THINK") + t);
      console.log(chalk.gray("  ") + (parsed.content ? chalk.gray(parsed.content) : content));
      break;
    case "TOOL": {
      const argsPreview = JSON.stringify(parsed.tool_args ?? {});
      const short = argsPreview.length > 120 ? argsPreview.slice(0, 117) + "..." : argsPreview;
      console.log(chalk.yellow.bold("🔧 TOOL ") + chalk.yellow(parsed.tool_name ?? "(no name)") + t);
      console.log(chalk.yellow.dim("  args: " + short));
      break;
    }
    case "OUTPUT":
      console.log(chalk.green.bold("\n✅ OUTPUT") + t);
      console.log(chalk.green("  ") + (parsed.content ? chalk.green(parsed.content) : content) + "\n");
      break;
    default:
      console.log(chalk.magenta(`? ${parsed.step}`) + t, parsed.content ?? "");
  }
}

function printObserve(content) {
  const text = typeof content === "string" ? content : JSON.stringify(content);
  const short = text.length > 200 ? text.slice(0, 197) + "..." : text;
  console.log(chalk.dim("👁  OBSERVE  " + short));
}

function compactHistory(messages) {
  const last = messages.length - 1;
  return messages.map((m, i) => {
    if (i === 0 || i >= last - 1) return m;
    if (typeof m.content !== "string" || m.content.length < 500) return m;
    try {
      const obj = JSON.parse(m.content);
      if (obj.step === "TOOL" && obj.tool_args && typeof obj.tool_args.content === "string") {
        obj.tool_args = { ...obj.tool_args, content: `[${obj.tool_args.content.length} chars elided]` };
        return { ...m, content: JSON.stringify(obj) };
      }
    } catch {}
    return m;
  });
}

const VALID_STEPS = new Set(["START", "THINK", "TOOL", "OBSERVE", "OUTPUT"]);

function normaliseStep(obj) {
  if (!obj || typeof obj !== "object") return obj;
  if (VALID_STEPS.has(obj.step)) return obj;
  if (obj.tool_name && tools[obj.tool_name]) {
    return { ...obj, step: "TOOL" };
  }
  if (typeof obj.step === "string" && tools[obj.step]) {
    return { ...obj, step: "TOOL", tool_name: obj.step };
  }
  return obj;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseRetryDelayMs(err) {
  const msg = (err && err.message) || "";
  const m1 = msg.match(/try again in\s+(\d+)\s*m?s/i);
  if (m1) {
    const n = Number(m1[1]);
    return msg.toLowerCase().includes("ms") ? n : n * 1000;
  }
  const m2 = msg.match(/try again in\s+([\d.]+)\s*s/i);
  if (m2) return Math.ceil(Number(m2[1]) * 1000);
  return 1500;
}

async function callWithRetry(payload, maxAttempts = 4) {
  let attempt = 0;
  for (;;) {
    try {
      return await getClient().chat.completions.create(payload);
    } catch (err) {
      const status = err && (err.status || err.statusCode);
      if (status === 429 && attempt < maxAttempts) {
        const wait = Math.min(parseRetryDelayMs(err) + 250, 8000);
        console.log(chalk.dim(`(rate-limited, waiting ${wait}ms…)`));
        await sleep(wait);
        attempt += 1;
        continue;
      }
      throw err;
    }
  }
}

export async function runTurn(messages) {
  for (let step = 0; step < MAX_STEPS; step++) {
    const t0 = Date.now();
    let response;
    try {
      response = await callWithRetry({
        model: MODEL,
        messages: compactHistory(messages),
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: 2500,
      });
    } catch (err) {
      console.log(chalk.red("API error: " + (err.message || err)));
      return { messages, ended: true };
    }

    const raw = response.choices[0]?.message?.content ?? "";
    const parsed = tryParseJSON(raw);

    if (!parsed.ok) {
      console.log(chalk.red("Model returned invalid JSON, asking it to retry."));
      messages.push({ role: "assistant", content: raw });
      messages.push({
        role: "user",
        content:
          "Your previous reply was not valid JSON. Reply with a single JSON object matching the schema. Do not include markdown or commentary.",
      });
      continue;
    }

    const obj = normaliseStep(parsed.value);
    if (!VALID_STEPS.has(obj.step)) {
      console.log(chalk.red(`Model emitted invalid step "${obj.step}" with no recoverable tool name. Asking it to retry.`));
      messages.push({ role: "assistant", content: JSON.stringify(parsed.value) });
      messages.push({
        role: "user",
        content:
          'Your "step" field must be exactly one of: "START", "THINK", "TOOL", "OBSERVE", "OUTPUT". For tool calls use {"step":"TOOL","tool_name":"<name>","tool_args":{...}}. Retry with the correct schema.',
      });
      continue;
    }
    messages.push({ role: "assistant", content: JSON.stringify(obj) });
    printStep(obj, Date.now() - t0);

    if (obj.step === "OUTPUT") {
      return { messages, ended: false };
    }

    if (obj.step === "TOOL") {
      const fn = tools[obj.tool_name];
      let result;
      if (!fn) {
        result = `No tool named "${obj.tool_name}". Available: ${Object.keys(tools).join(", ")}`;
      } else {
        try {
          const args =
            typeof obj.tool_args === "string"
              ? { value: obj.tool_args }
              : obj.tool_args ?? {};
          result = await fn(args);
        } catch (err) {
          result = `Tool error: ${err.message || err}`;
        }
      }
      printObserve(result);
      messages.push({
        role: "user",
        content: JSON.stringify({ step: "OBSERVE", content: result }),
      });
      continue;
    }
  }

  console.log(chalk.red(`\nReached ${MAX_STEPS}-step safety cap. Stopping this turn.`));
  return { messages, ended: false };
}

export function freshConversation() {
  return [{ role: "system", content: systemPrompt }];
}
