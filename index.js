import "dotenv/config";
import readline from "node:readline";
import chalk from "chalk";
import { runTurn, freshConversation } from "./src/agent.js";

function banner() {
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  console.log(chalk.cyan.bold("\n┌──────────────────────────────────────────────┐"));
  console.log(chalk.cyan.bold("│  ") + chalk.white.bold("AI Agent CLI") + chalk.cyan("  ·  Cursor-style chat in your terminal") + chalk.cyan.bold("  │"));
  console.log(chalk.cyan.bold("└──────────────────────────────────────────────┘"));
  console.log(chalk.dim(`  model: ${model}`));
  console.log(chalk.dim("  slash commands:  /reset  /exit  /help"));
  console.log(chalk.dim("  try:  Clone the Scaler Academy website into scaler_clone with header, hero and footer.\n"));
}

function help() {
  console.log(chalk.dim("\n  /reset   wipe conversation memory"));
  console.log(chalk.dim("  /help    show this message"));
  console.log(chalk.dim("  /exit    quit (or press Ctrl-C)\n"));
}

async function main() {
  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "your_groq_api_key_here") {
    console.log(chalk.red("\nMissing GROQ_API_KEY."));
    console.log(chalk.dim("  1. cp .env.example .env"));
    console.log(chalk.dim("  2. Paste your key from https://console.groq.com/keys"));
    console.log(chalk.dim("  3. npm start\n"));
    process.exit(1);
  }

  banner();

  let messages = freshConversation();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: chalk.bold.magenta("you › "),
  });

  rl.prompt();

  rl.on("line", async (raw) => {
    const line = raw.trim();
    if (!line) return rl.prompt();

    if (line === "/exit" || line === "/quit") {
      console.log(chalk.dim("bye 👋"));
      rl.close();
      return;
    }
    if (line === "/help") {
      help();
      return rl.prompt();
    }
    if (line === "/reset" || line === "/clear") {
      messages = freshConversation();
      console.log(chalk.dim("conversation reset."));
      return rl.prompt();
    }

    messages.push({ role: "user", content: line });
    rl.pause();
    const result = await runTurn(messages);
    messages = result.messages;
    rl.resume();
    rl.prompt();
  });

  rl.on("close", () => process.exit(0));
}

main().catch((err) => {
  console.error(chalk.red("Fatal: " + (err.stack || err.message || err)));
  process.exit(1);
});
