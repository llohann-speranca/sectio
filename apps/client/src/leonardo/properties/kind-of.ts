/** Client-side mirror of schema query_kinds (keep in sync with Sectio schema). */
export function kindOfClient(type: string): "page" | "decision" | "log" | "" {
  if (!type) return "";
  if (type === "Determination" || type === "Agreement") return "decision";
  if (type === "Event") return "log";
  return "page";
}
