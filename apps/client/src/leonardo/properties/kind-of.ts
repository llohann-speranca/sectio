/** Client-side mirror of schema class kind (keep in sync with schema.yaml). */
const DECISION = new Set(["Decision", "Determination", "Agreement"]);
// Log is the Golden Ratio running-record class (kind: log). Leonardo v4 has none.
const LOG = new Set(["Event", "Task", "Log"]);

export function kindOfClient(type: string): "page" | "decision" | "log" | "" {
  if (!type) return "";
  if (DECISION.has(type)) return "decision";
  if (LOG.has(type)) return "log";
  return "page";
}
