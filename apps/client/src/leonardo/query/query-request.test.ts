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

  it("sends exists without a value", () => {
    expect(
      queryRequest({ ...base, op: "exists", value: "" }).filters,
    ).toEqual([{ key: "type", op: "exists" }]);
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
