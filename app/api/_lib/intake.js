// Shared plumbing for the savings-estimator endpoints (read-bill, review-photos):
// access check, upload validation and the Claude call.
//
// Environment variables (Vercel -> eg-comfort-app -> Settings):
//   ANTHROPIC_API_KEY       Claude API key. Mark as Sensitive.
//   ANTHROPIC_MODEL         Model id to use. Must support vision and
//                           structured outputs.
//   ESTIMATOR_ACCESS_CODE   Staff access code, 12+ characters. The endpoints
//                           refuse every request until this is set, because
//                           they cost money and handle customer documents.
//
// Customer files are held in memory for the request only. Nothing here writes
// them to storage or logs, and logs never include file or model content.

const crypto = require("crypto");
const Anthropic = require("@anthropic-ai/sdk");
const { betaZodOutputFormat } = require("@anthropic-ai/sdk/helpers/beta/zod");

const MIN_CODE_LENGTH = 12;
const MAX_FILES = 10;
// Vercel rejects bodies over 4.5 MB before they reach us; stay under it.
const MAX_BASE64_CHARS = 4300000;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PDF = "application/pdf";

class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

function checkAccess(req, env) {
  const expected = env.ESTIMATOR_ACCESS_CODE || "";
  if (expected.length < MIN_CODE_LENGTH || !env.ANTHROPIC_API_KEY || !env.ANTHROPIC_MODEL) {
    throw new RequestError(503, "not_configured",
      "File reading isn't set up on this deployment yet. You can still type the bill numbers in by hand.");
  }
  const given = (req.headers && req.headers["x-access-code"]) || "";
  if (!crypto.timingSafeEqual(sha(given), sha(expected))) {
    throw new RequestError(401, "bad_access_code", "That access code isn't right.");
  }
}

function parseFiles(body, { allowPdf }) {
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
  if (total > MAX_BASE64_CHARS) throw new RequestError(413, "too_large", "Those files are too large together. Send fewer at a time.");
  return files;
}

const toBlock = (f) => ({
  type: f.mediaType === PDF ? "document" : "image",
  source: { type: "base64", media_type: f.mediaType, data: f.data },
});

// Sends the files plus one instruction and returns the schema-checked answer.
async function askClaude({ files, label, system, prompt, schema, env, client }) {
  const api = client || new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 100000, maxRetries: 1 });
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
    if (e && e.status === 402) throw new RequestError(503, "billing", "The file reader's Claude account needs attention (billing).");
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) {
      throw new RequestError(503, "not_configured", "The file reader's API key or model setting was rejected. Check the Vercel settings.");
    }
    if (e instanceof Anthropic.RateLimitError) throw new RequestError(429, "busy", "The file reader is busy. Try again in a minute.");
    if (e instanceof Anthropic.BadRequestError) {
      throw new RequestError(422, "rejected", "The file reader rejected that request. Try a different file. If every file fails, check the model setting in Vercel.");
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

// Wraps an endpoint: POST only, access check, consistent errors, no caching.
function endpoint(run) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ error: "method_not_allowed" });
      return;
    }
    try {
      checkAccess(req, process.env);
      res.status(200).json(await run(req.body, process.env));
    } catch (e) {
      if (!(e instanceof RequestError)) console.error(`intake: unexpected ${e && e.constructor && e.constructor.name}`);
      const known = e instanceof RequestError;
      res.status(known ? e.status : 500).json({
        error: known ? e.code : "failed",
        message: known ? e.message : "Something went wrong. Try again.",
      });
    }
  };
}

module.exports = { RequestError, checkAccess, parseFiles, askClaude, endpoint };
