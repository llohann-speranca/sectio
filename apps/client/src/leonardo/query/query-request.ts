import type { PropertyFilter } from "@/features/search/types/search.types";

export type QueryOp = PropertyFilter["op"];

export type QueryJoin = "all" | "any" | "none";

/** A list is AND. `any` is OR. `not` excludes pages that match every leaf inside it. */
export type PropertyClause =
  | PropertyFilter
  | { any: PropertyFilter[] }
  | { not: PropertyFilter[] };

export type QueryDraft = {
  spaceId?: string;
  key: string;
  op: QueryOp;
  value: string;
  alsoKey?: string;
  alsoOp?: QueryOp;
  alsoValue?: string;
  join?: QueryJoin;
  sortKey: string;
  sortDir: "asc" | "desc";
  includeSuperseded?: boolean;
  includeEnded?: boolean;
  kinds?: Array<"page" | "decision" | "log">;
  scopes?: Array<"own" | "learned">;
};

function oneFilter(keyRaw: string, op: QueryOp, value: string): PropertyFilter | null {
  const key = keyRaw.trim();
  if (!key) return null;
  if (op === "exists" || op === "missing") return { key, op };
  if (op === "in") {
    return {
      key,
      op: "in",
      value: value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    };
  }
  if (op === "between") {
    const [from, to] = value.split(",").map((part) => part.trim());
    return { key, op: "between", value: { from, to } };
  }
  if (op === "eq" && (value === "true" || value === "false")) {
    return { key, op: "eq", value: value === "true" };
  }
  return { key, op: op as "eq" | "neq" | "contains", value };
}

/** The body POST /pages/query and a saved query both send. */
export function queryRequest(draft: QueryDraft) {
  const leaves = [
    oneFilter(draft.key, draft.op, draft.value),
    oneFilter(draft.alsoKey ?? "", draft.alsoOp ?? "eq", draft.alsoValue ?? ""),
  ].filter((leaf): leaf is PropertyFilter => leaf !== null);
  const join = draft.join ?? "all";
  let filters: PropertyClause[];
  if (join === "any" && leaves.length > 1) filters = [{ any: leaves }];
  else if (join === "none" && leaves.length > 0) filters = [{ not: leaves }];
  else filters = leaves;
  return {
    spaceId: draft.spaceId,
    filters,
    sort: { key: draft.sortKey || "updatedAt", dir: draft.sortDir },
    limit: 25,
    ...(draft.includeSuperseded ? { includeSuperseded: true } : {}),
    ...(draft.includeEnded ? { includeEnded: true } : {}),
    ...(draft.kinds &&
    !(draft.kinds.length === 1 && draft.kinds[0] === "page")
      ? { kinds: draft.kinds }
      : {}),
    ...(draft.scopes &&
    !(draft.scopes.length === 1 && draft.scopes[0] === "own")
      ? { scopes: draft.scopes }
      : {}),
  };
}
