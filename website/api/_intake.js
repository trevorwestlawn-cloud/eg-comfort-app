// Shared plumbing for the savings-estimate file readers (read-bill,
// review-photos): request checks, upload validation and the Claude call.
// Not a route: Vercel skips files in api/ whose names start with "_".
//
// Environment variables (Vercel -> eg-comfort-website -> Settings):
//   ANTHROPIC_API_KEY       Claude API key. Mark as Sensitive.
//   ANTHROPIC_MODEL         Model id. Must support vision, structured outputs
//                           and effort.
// Until both are set the page hides uploads and visitors type their numbers.
//
// PRIVACY: savings-estimate.html and privacy.html promise that we don't save
// these files. They are held in memory for the request only and sent to the
// Claude API to be read. Never store them, and never log file or model content.
//
// COST: anyone can call these. The limits below are per server instance, so
// they slow abuse but can't cap it. The real caps are a Vercel Firewall rate
// limit on /api/read-bill and /api/review-photos and a monthly spend limit in
// the Claude Console.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

const MAX_FILES = 10;
// Vercel rejects bodies over 4.5 MB before they reach us; stay under it.
const MAX_BASE64_CHARS = 4300000;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PDF = "application/pdf";

export class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const configured = (env = process.env) => Boolean(env.ANTHROPIC_API_KEY && env.ANTHROPIC_MODEL);

const HOUR = 60 * 60 * 1000;
const PER_VISITOR_HOUR = 12;
const PER_INSTANCE_HOUR = 150;
const recent = new Map(); // visitor -> request times in the last hour

export function checkRate(visitor, now = Date.now()) {
  let total = 0;
  for (const [k, times] of recent) {
    const kept = times.filter((t) => now - t < HOUR);
    if (kept.length) recent.set(k, kept); else recent.delete(k);
    total += kept.length;
  }
  const mine = recent.get(visitor) || [];
  if (mine.length >= PER_VISITOR_HOUR || total >= PER_INSTANCE_HOUR) {
    throw new RequestError(429, "busy", "Too many files have been read in the last hour. Type your numbers in instead, or try again later.");
  }
  recent.set(visitor, mine.concat(now));
}

// Browsers send Origin on every POST, so this stops other sites from using us.
export function checkOrigin(headers) {
  let host = "";
  try { host = new URL(headers.origin).host; } catch { /* missing or malformed */ }
  if (!host || host !== headers.host) throw new RequestError(403, "forbidden", "Open this page on egcomfort.com to read files.");
}

export function parseFiles(body, { allowPdf }) {
  const files = body && Array.isArray(body.files) ? body.files : [];
  if (!files.length) throw new RequestError(400, "no_files", "No files were sent.");
  if (files.length > MAX_FILES) throw new RequestError(400, "too_many_files", `Send at most ${MAX_FILES} files at a time.`);
  const allowed = allowPdf ? IMAGE_TYPES.concat(PDF) : IMAGE_TYPES;
  let total = 0;
  for (const f of files) {
    if (!f || !allowed.includes(f.mediaType) || typeof f.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(f.data)) {
      throw new RequestError(400, "bad_file", `Only JPEG, PNG or WebP photos${allowPdf ? " and PDFs" : ""} can be read.`);
    }
    total += f.data.length;
  }
  if (total > MAX_BASE64_CHARS) throw new RequestError(413, "too_large", "Those files are too large together. Add fewer at a time.");
  return files;
}

const toBlock = (f) => ({
  type: f.mediaType === PDF ? "document" : "image",
  source: { type: "base64", media_type: f.mediaType, data: f.data },
});

// Sends the files plus one instruction and returns the schema-checked answer.
export async function askClaude({ files, label, system, prompt, schema, env, client }) {
  const api = client || new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 55000, maxRetries: 1 });
  const content = [];
  files.forEach((f, i) => {
    content.push({ type: "text", text: `${label} ${i + 1}:` }, toBlock(f));
  });
  content.push({ type: "text", text: prompt });

  let response;
  try {
    response = await api.beta.messages.parse({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content }],
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
    });
  } catch (e) {
    // Error type and request id only: messages can quote the request.
    if (e instanceof Anthropic.APIError) console.error(`intake: Claude ${e.status} ${e.type || ""} ${e.requestID || ""}`);
    if (e && e.status === 402) throw new RequestError(503, "billing", "Reading files isn't available right now. Type your numbers in instead.");
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) {
      throw new RequestError(503, "not_configured", "Reading files isn't available right now. Type your numbers in instead.");
    }
    if (e instanceof Anthropic.RateLimitError) throw new RequestError(429, "busy", "The file reader is busy. Try again in a minute.");
    if (e instanceof Anthropic.BadRequestError) {
      throw new RequestError(422, "rejected", "That file couldn't be read. Try another file, or type your numbers in.");
    }
    // Class name only: parse errors can quote model output.
    console.error(`intake: Claude call failed (${e && e.constructor && e.constructor.name})`);
    throw new RequestError(502, "failed", "The file reader didn't answer. Try again.");
  }
  if (response.stop_reason !== "end_turn" || !response.parsed_output) {
    console.error(`intake: no usable answer (${response.stop_reason})`);
    throw new RequestError(502, "failed", "The file reader couldn't finish that one. Try again, or type the numbers in.");
  }
  return response.parsed_output;
}

// Wraps a reader. GET says whether file reading is switched on; POST reads.
export function endpoint(run) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET") return res.status(200).json({ enabled: configured() });
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "method_not_allowed" });
    }
    try {
      if (!configured()) throw new RequestError(503, "not_configured", "Reading files isn't available right now. Type your numbers in instead.");
      checkOrigin(req.headers);
      checkRate(String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim());
      return res.status(200).json(await run(req.body, process.env));
    } catch (e) {
      const known = e instanceof RequestError;
      if (!known) console.error(`intake: unexpected ${e && e.constructor && e.constructor.name}`);
      return res.status(known ? e.status : 500).json({
        error: known ? e.code : "failed",
        message: known ? e.message : "Something went wrong. Try again.",
      });
    }
  };
}
