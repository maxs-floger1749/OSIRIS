import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const host = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const model = process.env.OSIRIS_OLLAMA_MODEL || "qwen2.5:3b";
const autoStart = process.env.OSIRIS_AUTOSTART_OLLAMA !== "0";
const root = process.cwd();
let ollamaProcess;
let nextProcess;
let stopping = false;

async function ollamaReady() {
  try {
    const response = await fetch(new URL("/api/tags", host), {
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function stop(child, signal = "SIGTERM") {
  if (child && child.exitCode === null && !child.killed) child.kill(signal);
}

async function shutdown(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  stop(nextProcess, signal);
  stop(ollamaProcess, signal);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

console.log("\n⬡ OSIRIS — unified local launcher");
console.log(`Checking Ollama at ${host} ...`);

let tags = await ollamaReady();
if (!tags && autoStart) {
  console.log("Ollama is not responding; attempting to start 'ollama serve'...");
  try {
    ollamaProcess = spawn("ollama", ["serve"], {
      cwd: root,
      env: process.env,
      stdio: "inherit",
    });
    ollamaProcess.on("error", (error) => {
      console.warn(`Ollama could not be started: ${error.message}`);
    });
    for (let attempt = 0; attempt < 30 && !tags; attempt += 1) {
      await delay(1000);
      tags = await ollamaReady();
      if (ollamaProcess.exitCode !== null) break;
    }
  } catch (error) {
    console.warn(`Ollama start failed: ${error.message}`);
  }
}

if (tags) {
  const models = Array.isArray(tags.models) ? tags.models : [];
  const found = models.some((item) => item.name === model || item.name?.startsWith(`${model}:`));
  console.log(`✓ Ollama is online; ${models.length} model(s) available.`);
  if (!found) console.warn(`Model ${model} is not listed. Download it separately with: ollama pull ${model}`);
} else {
  console.warn("⚠ Ollama is unavailable. OSIRIS will still start; local AI requests may fail.");
  console.warn("Check that Ollama is installed and that OLLAMA_HOST points to its server.");
}

console.log("\nStarting the OSIRIS web application...");
nextProcess = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack"], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});

nextProcess.on("error", (error) => {
  console.error(`Could not start Next.js: ${error.message}`);
  void shutdown();
  process.exitCode = 1;
});

nextProcess.on("exit", (code, signal) => {
  if (!stopping) void shutdown();
  if (signal) console.log(`Next.js stopped by ${signal}.`);
  process.exitCode = code ?? (signal ? 1 : 0);
});
