// Server-side helper for the Freebuff Developer API (OpenAI-compatible Chat Completions).
// Reads FREEBUFF_API_KEY and FREEBUFF_BASE_URL from the environment or the project .env.
// Do not import this file from browser code in src/.
import OpenAI from 'openai';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FREEBUFF_MODEL = 'claude-opus-5-5';

// Chat Completions on Freebuff rejects unknown request fields with 400.
// Only these optional fields are allowed besides model and messages.
const ALLOWED_OPTIONS = new Set([
  'temperature',
  'top_p',
  'max_tokens',
  'max_completion_tokens',
  'stop',
  'frequency_penalty',
  'presence_penalty',
  'seed',
]);

const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (existsSync(envPath)) {
  // Variables already set in the shell win over values in .env.
  process.loadEnvFile(envPath);
}

export function createFreebuffClient() {
  const apiKey = process.env.FREEBUFF_API_KEY;
  const baseURL = process.env.FREEBUFF_BASE_URL;
  if (!apiKey) {
    throw new Error('FREEBUFF_API_KEY is missing. Add it to .env (it starts with fb_live_).');
  }
  if (!baseURL) {
    throw new Error('FREEBUFF_BASE_URL is missing. Add it to .env.');
  }
  // Explicit base URL and key. Never falls back to OPENAI_API_KEY or the OpenAI base URL.
  return new OpenAI({ apiKey, baseURL, maxRetries: 2 });
}

// Send text-only chat messages (system, user, assistant, tool) and return the reply text.
export async function chat(messages, options = {}) {
  const { model = FREEBUFF_MODEL, ...rest } = options;
  const unknown = Object.keys(rest).filter((key) => !ALLOWED_OPTIONS.has(key));
  if (unknown.length > 0) {
    throw new Error(`Unsupported chat option(s): ${unknown.join(', ')}`);
  }
  const client = createFreebuffClient();
  const response = await client.chat.completions.create({ model, messages, ...rest });
  return response.choices[0]?.message?.content ?? '';
}

function describeError(err) {
  const status = err?.status;
  if (status === 401) return 'The API key is wrong or inactive (401).';
  if (status === 402) return 'The Freebuff account is out of credits (402).';
  if (status === 429) {
    const wait = err?.headers?.['retry-after'];
    return `Rate limited (429).${wait ? ` Wait ${wait} seconds before you retry.` : ' Wait for Retry-After, then retry.'}`;
  }
  return err?.message ?? String(err);
}

// CLI: node server/freebuff-chat.mjs "Your short prompt"
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const prompt = process.argv.slice(2).join(' ') || 'Reply with one short sentence to confirm the connection works.';
  try {
    const reply = await chat([{ role: 'user', content: prompt }]);
    console.log(reply);
  } catch (err) {
    const status = err?.status ? ` (HTTP ${err.status})` : '';
    console.error(`Freebuff API error${status}: ${describeError(err)}`);
    process.exitCode = 1;
  }
}
