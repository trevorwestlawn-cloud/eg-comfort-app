// A copy of the visit kept in its own CRM note, so the advisor can open what
// the setter saved. Encoded so the CRM's note editor can't change it.
const TITLE = "Visit data for the EG Comfort app. Please don't edit.";
const MAX = 60000; // the CRM's limit for a note is 65,000 characters

function writeAppData(visit) {
  const note = TITLE + "\nEGVISIT:" + Buffer.from(JSON.stringify(visit)).toString("base64url") + ":END";
  return note.length <= MAX ? note : null;
}
function readAppData(note) {
  const m = /EGVISIT:([\w-]+):END/.exec(String(note).replace(/\s+/g, ""));
  if (!m) return null;
  try { return JSON.parse(Buffer.from(m[1], "base64url").toString()); } catch (e) { return null; }
}
module.exports = { TITLE, writeAppData, readAppData };
