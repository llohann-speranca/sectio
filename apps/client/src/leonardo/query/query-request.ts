import type { PropertyFilter } from "@/features/search/types/search.types";

export type QueryOp = PropertyFilter["op"];

export type QueryDraft = {
  spaceId?: string;
  key: string;
  op: QueryOp;
  value: string;
  sortKey: string;
  sortDir: "asc" | "desc";
};

/** The body POST /pages/query and a saved query both send. */
export function queryRequest(draft: QueryDraft) {
  const key = draft.key.trim();
  const filters: PropertyFilter[] = [];
  if (key) {
    if (draft.op === "exists" || draft.op === "missing") {
      filters.push({ key, op: draft.op });
    } else if (draft.op === "in") {
      filters.push({
        key,
        op: "in",
        value: draft.value
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean),
      });
    } else if (draft.op === "between") {
      const [from, to] = draft.value.split(",").map((part) => part.trim());
      filters.push({ key, op: "between", value: { from, to } });
    } else if (draft.op === "eq" && (draft.value === "true" || draft.value === "false")) {
      filters.push({ key, op: "eq", value: draft.value === "true" });
    } else {
      filters.push({
        key,
        op: draft.op as "eq" | "neq" | "contains",
        value: draft.value,
      });
    }
  }
  return {
    spaceId: draft.spaceId,
    filters,
    sort: { key: draft.sortKey || "updatedAt", dir: draft.sortDir },
    limit: 25,
  };
}
