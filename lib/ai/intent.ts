export type StudioIntent = "research" | "draft" | "publish" | "schedule" | "update" | "media" | "lead";

export function studioIntent(instruction: string, mode: string): StudioIntent {
  const text = instruction.trim().toLowerCase().replace(/^please\s+/, "");
  if (/\b(?:do not|don't|never|without)\s+publish\b/.test(text)) return mode === "research" ? "research" : "draft";
  if (mode === "research" || mode === "draft" || mode === "publish" || mode === "schedule") return mode;
  if (/^update\b/.test(text)) return "update";
  if (/^(?:add|attach)\b[^.\n]*\b(?:photo(?:graph)?s?|images?)\b/i.test(text)) return "media";
  if (/^make\b[^.\n]*\bhomepage lead\b/.test(text)) return "lead";
  if (/^schedule\b/.test(text)) return "schedule";
  if (/^publish\b|^(?:find|check|research)\b[^.!?\n]*\band publish(?:\b|$)/.test(text)) return "publish";
  if (/^research\b/.test(text) && !/\b(?:and|then)\s+(?:draft|write|prepare)\b/.test(text)) return "research";
  return "draft";
}

export function scheduledTime(input: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;
  const date = new Date(input + ":00+03:00");
  return Number.isFinite(date.valueOf()) && date.valueOf() > Date.now() ? date.toISOString() : null;
}
