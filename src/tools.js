import { promises as fs } from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import axios from "axios";

function resolveSafe(p) {
  if (typeof p !== "string" || !p.trim()) {
    throw new Error("path must be a non-empty string");
  }
  return path.resolve(process.cwd(), p);
}

async function createFile({ path: filePath, content }) {
  if (typeof content !== "string") {
    throw new Error("content must be a string");
  }
  const abs = resolveSafe(filePath);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, "utf8");
  return `Wrote ${content.length} bytes to ${filePath}`;
}

async function readFile({ path: filePath }) {
  const abs = resolveSafe(filePath);
  const data = await fs.readFile(abs, "utf8");
  if (data.length > 4000) {
    return data.slice(0, 4000) + `\n…[truncated ${data.length - 4000} bytes]`;
  }
  return data;
}

async function listDirectory({ path: dirPath = "." } = {}) {
  const abs = resolveSafe(dirPath);
  const entries = await fs.readdir(abs, { withFileTypes: true });
  return entries
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
    .join("\n");
}

async function createFolder({ path: dirPath }) {
  const abs = resolveSafe(dirPath);
  await fs.mkdir(abs, { recursive: true });
  return `Created directory ${dirPath}`;
}

function executeCommand({ cmd }) {
  return new Promise((resolve) => {
    if (typeof cmd !== "string" || !cmd.trim()) {
      return resolve({ stdout: "", stderr: "cmd must be a non-empty string", code: 1 });
    }
    exec(cmd, { windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({
        stdout: (stdout || "").toString().trim(),
        stderr: (stderr || "").toString().trim(),
        code: err ? err.code ?? 1 : 0,
      });
    });
  });
}

function uniq(arr) {
  return [...new Set(arr)];
}

async function getWebPageContent({ url }) {
  const { data: html } = await axios.get(url, {
    responseType: "text",
    timeout: 15000,
    headers: { "User-Agent": "ai-agent-cli/1.0 (structural-analysis)" },
  });
  const src = typeof html === "string" ? html : "";

  const titleMatch = src.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim().slice(0, 120) : "";

  const headings = [];
  const hRe = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m;
  while ((m = hRe.exec(src)) && headings.length < 20) {
    const text = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (text) headings.push({ level: Number(m[1]), wordCount: text.split(/\s+/).length });
  }

  const navLabels = [];
  const navRe = /<nav[^>]*>([\s\S]*?)<\/nav>/i;
  const navMatch = src.match(navRe);
  if (navMatch) {
    const linkRe = /<a[^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = linkRe.exec(navMatch[1])) && navLabels.length < 10) {
      const text = lm[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (text && text.length < 30) navLabels.push(text);
    }
  }

  const hexes = uniq((src.match(/#[0-9a-fA-F]{6}\b/g) || []).map((c) => c.toLowerCase())).slice(0, 12);
  const fonts = uniq(
    (src.match(/font-family\s*:\s*([^;"}<]+)/gi) || [])
      .map((s) => s.replace(/font-family\s*:\s*/i, "").trim())
      .filter((s) => s.length < 80)
  ).slice(0, 4);

  const sectionTags = uniq(
    (src.match(/<(header|nav|main|section|article|aside|footer)\b/gi) || []).map((s) => s.toLowerCase().replace(/[<\s]/g, ""))
  );

  const summary = {
    url,
    title,
    sectionsFound: sectionTags,
    headingShape: headings,
    navLabelCount: navLabels.length,
    navLabels,
    designTokens: { colors: hexes, fonts },
    note: "STRUCTURAL summary only — for layout, token, and shape reference. Do NOT copy any text from this object verbatim into generated files. Write original copy.",
  };

  return JSON.stringify(summary, null, 2);
}

async function fetchUrl({ url }) {
  const { data } = await axios.get(url, {
    responseType: "text",
    timeout: 15000,
    headers: { "User-Agent": "ai-agent-cli/1.0" },
  });
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return text.length > 4000 ? text.slice(0, 4000) + `\n…[truncated]` : text;
}

export const tools = {
  createFile,
  createFolder,
  readFile,
  listDirectory,
  executeCommand,
  fetchUrl,
  getWebPageContent,
  writeFile: createFile,
  makeDirectory: createFolder,
};

export const toolDocs = [
  { name: "getWebPageContent", args: "{ url: string }",                   desc: "Scrape a URL and return a STRUCTURAL summary: title, heading shape (level + word count), nav labels, design tokens (colors, fonts), section tags. Use this for layout/token reference — do NOT copy its text verbatim." },
  { name: "createFolder",      args: "{ path: string }",                  desc: "Create a directory recursively (cross-platform)." },
  { name: "createFile",        args: "{ path: string, content: string }", desc: "Create or overwrite a file. Parent dirs auto-created." },
  { name: "readFile",          args: "{ path: string }",                  desc: "Read a UTF-8 file (output truncated past 4 KB)." },
  { name: "listDirectory",     args: "{ path?: string }",                 desc: "List entries in a directory. Defaults to '.'" },
  { name: "executeCommand",    args: "{ cmd: string }",                   desc: "Run a shell command. Returns { stdout, stderr, code }." },
  { name: "fetchUrl",          args: "{ url: string }",                   desc: "GET a URL and return the raw body as text (4 KB cap)." },
];
