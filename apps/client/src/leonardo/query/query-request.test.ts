import { describe, expect, it } from "vitest";
import { queryRequest } from "./query-request";

const base = {
  key: "type",
  op: "eq" as const,
  value: "Hub",
  sortKey: "title",
  sortDir: "asc" as const,
  spaceId: "space-1",
};

describe("queryRequest", () => {
  it("builds the same filter body a saved query stores", () => {
    expect(queryRequest(base)).toEqual({
      spaceId: "space-1",
      filters: [{ key: "type", op: "eq", value: "Hub" }],
      sort: { key: "title", dir: "asc" },
      limit: 25,
    });
  });

  it("asks for superseded pages only when the toggle is on", () => {
    expect(queryRequest(base).includeSuperseded).toBeUndefined();
    expect(queryRequest({ ...base, includeSuperseded: true }).includeSuperseded).toBe(
      true,
    );
    expect(queryRequest(base).includeEnded).toBeUndefined();
    expect(queryRequest({ ...base, includeEnded: true }).includeEnded).toBe(true);
    expect(queryRequest({ ...base, kinds: ["page"] }).kinds).toBeUndefined();
    expect(queryRequest({ ...base, kinds: ["page", "decision"] }).kinds).toEqual([
      "page",
      "decision",
    ]);
    expect(queryRequest({ ...base, scopes: ["own", "learned"] }).scopes).toEqual([
      "own",
      "learned",
    ]);
  });

  it("sends exists without a value", () => {
    expect(
      queryRequest({ ...base, op: "exists", value: "" }).filters,
    ).toEqual([{ key: "type", op: "exists" }]);
  });

  it("ORs two filters and can negate the set", () => {
    expect(
      queryRequest({
        ...base,
        alsoKey: "status",
        alsoOp: "eq",
        alsoValue: "Done",
        join: "any",
      }).filters,
    ).toEqual([
      {
        any: [
          { key: "type", op: "eq", value: "Hub" },
          { key: "status", op: "eq", value: "Done" },
        ],
      },
    ]);
    expect(queryRequest({ ...base, join: "none" }).filters).toEqual([
      { not: [{ key: "type", op: "eq", value: "Hub" }] },
    ]);
  });

  it("splits a comma list and treats true as a boolean", () => {
    expect(queryRequest({ ...base, op: "in", value: "Hub, Project" }).filters).toEqual([
      { key: "type", op: "in", value: ["Hub", "Project"] },
    ]);
    expect(queryRequest({ ...base, key: "ended", op: "eq", value: "true" }).filters).toEqual([
      { key: "ended", op: "eq", value: true },
    ]);
  });
});
