# AI Agent CLI

A conversational, Cursor / Windsurf-style AI agent that runs in your terminal. You type a goal in plain English, and the agent reasons step-by-step (START → THINK → TOOL → OBSERVE → OUTPUT), calling tools to write files, read code, run commands, and fetch URLs. The headline demo: **clone the Scaler Academy landing page into a working folder of HTML / CSS / JS** that you can open in any browser.

---

## Features

- **Conversational REPL** — keep chatting in the same session, the agent remembers prior turns.
- **Visible reasoning** — every THINK / TOOL / OBSERVE step is pretty-printed with timing.
- **6 cross-platform tools** — `writeFile`, `readFile`, `listDirectory`, `makeDirectory`, `executeCommand`, `fetchUrl`. Works on Windows, macOS, and Linux without `mkdir -p` hacks.
- **Groq-powered** — uses the free Groq API (`llama-3.3-70b-versatile`) via the OpenAI-compatible endpoint, so reasoning loops finish in seconds.
- **JSON-mode loop** — the model is forced to emit valid JSON each turn, eliminating parse retries.
- **Slash commands** — `/reset`, `/help`, `/exit`.

---

## Quick start

```bash
git clone <your-fork-url> ai-agent-cli
cd ai-agent-cli
npm install
cp .env.example .env          # then paste your Groq key from https://console.groq.com/keys
npm start
```

You'll get a prompt:

```
you › Clone the Scaler Academy website into scaler_clone with header, hero and footer.
```

The agent will think, create the folder, write `index.html`, `style.css`, `script.js`, list the folder to confirm, and tell you how to open it.

```bash
# macOS / Linux
open scaler_clone/index.html
# Windows (PowerShell)
start scaler_clone/index.html
```

---

## Architecture

```
agent cli/
├── index.js              REPL entry — readline + slash commands
├── src/
│   ├── agent.js          core THINK → TOOL → OBSERVE → OUTPUT loop
│   ├── tools.js          tool implementations + tool docs
│   └── prompts.js        system prompt + design brief
├── .env.example          GROQ_API_KEY placeholder
├── .gitignore
├── package.json
└── README.md
```

The loop in `src/agent.js`:

1. Push the user's message into `messages`.
2. Call Groq with `response_format: { type: "json_object" }`.
3. Parse the reply as `{ step, content, tool_name?, tool_args? }`.
4. If `step === "TOOL"` — run it, append the result as a `OBSERVE` message, loop.
5. If `step === "OUTPUT"` — print and hand control back to the REPL.
6. Safety cap: 30 steps per user turn.

---

## Tool reference

| Tool | Args | Description |
|---|---|---|
| `getWebPageContent` | `{ url }` | Scrape a URL and return a structural summary — title, heading shape, nav labels, design tokens (colors, fonts), section tags. Used for layout/token reference. |
| `createFolder` | `{ path }` | Create a directory recursively (cross-platform). |
| `createFile` | `{ path, content }` | Create or overwrite a file. Parent dirs auto-created. |
| `readFile` | `{ path }` | Read a UTF-8 file (output truncated past 4 KB). |
| `listDirectory` | `{ path? }` | List entries; defaults to `.` |
| `executeCommand` | `{ cmd }` | Shell exec. Returns `{ stdout, stderr, code }`. |
| `fetchUrl` | `{ url }` | HTTP GET, body returned as text (4 KB cap). |

`writeFile` and `makeDirectory` are kept as aliases for `createFile` / `createFolder`.

---

## Example session

```
you › Clone the Scaler Academy website into scaler_clone with header, hero and footer.

▶ START [0.4s]
  User wants a Scaler-style landing page in a folder called scaler_clone.
🧠 THINK [0.3s]
  I'll start by creating the scaler_clone directory.
🔧 TOOL makeDirectory [0.2s]
  args: {"path":"scaler_clone"}
👁  OBSERVE  Created directory scaler_clone
🧠 THINK [0.4s]
  Now I'll write index.html with semantic header, hero, footer.
🔧 TOOL writeFile [0.6s]
  args: {"path":"scaler_clone/index.html","content":"<!doctype html>..."}
👁  OBSERVE  Wrote 4821 bytes to scaler_clone/index.html
... (style.css and script.js follow) ...
✅ OUTPUT [0.3s]
  Built scaler_clone/. Open scaler_clone/index.html in any browser.
```

---

## Trying other tasks

The agent is general-purpose — try things like:

- `Make a folder called todo_app and build a vanilla JS todo list with localStorage.`
- `What is the weather of Bangalore?` (uses `fetchUrl` to hit `wttr.in`).
- `List the files in src and tell me what each one does.`
- `Add a testimonials section between the hero and footer of scaler_clone.`

The conversation has memory across turns, so follow-up edits work naturally.

---

## Configuration

| Env var | Default | Notes |
|---|---|---|
| `GROQ_API_KEY` | _(required)_ | Get a free key at https://console.groq.com/keys |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Any Groq chat model with JSON mode. |

---

## Submission checklist

- [ ] Replace `<your-fork-url>` in this README with your actual GitHub URL.
- [ ] Push to a **public** GitHub repo.
- [ ] Record a 2–3 minute YouTube demo: show `npm start`, paste the Scaler prompt, scroll the loop, open the generated page in the browser, optionally a follow-up edit. Make the video public or unlisted.
- [ ] Submit both links on the course portal.

---

## License

MIT.
