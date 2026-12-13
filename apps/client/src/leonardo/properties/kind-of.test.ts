import { describe, expect, it } from "vitest";
import { kindOfClient } from "./kind-of";

describe("kindOfClient", () => {
  it("treats Log as a log class", () => {
    expect(kindOfClient("Log")).toBe("log");
  });

  it("keeps the Leonardo decision and log classes", () => {
    expect(kindOfClient("Decision")).toBe("decision");
    expect(kindOfClient("Determination")).toBe("decision");
    expect(kindOfClient("Agreement")).toBe("decision");
    expect(kindOfClient("Event")).toBe("log");
    expect(kindOfClient("Task")).toBe("log");
    expect(kindOfClient("Reference")).toBe("page");
    expect(kindOfClient("")).toBe("");
  });
});
