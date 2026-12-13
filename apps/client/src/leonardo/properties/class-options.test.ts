import { describe, expect, it } from "vitest";
import { classSelectData, TYPE_OPTIONS } from "./class-options";

describe("classSelectData", () => {
  it("reads the class list from the type property options", () => {
    expect(classSelectData(["Hub", "Log"])).toEqual([
      { value: "Hub", label: "Hub" },
      { value: "Log", label: "Log" },
    ]);
  });

  it("falls back to the Leonardo class list when the definition has no options", () => {
    expect(classSelectData(undefined)).toBe(TYPE_OPTIONS);
    expect(classSelectData(null)).toBe(TYPE_OPTIONS);
    expect(classSelectData([])).toBe(TYPE_OPTIONS);
    expect(classSelectData([""])).toBe(TYPE_OPTIONS);
    expect(TYPE_OPTIONS.map((option) => option.value)).toEqual([
      "Event",
      "Decision",
      "Person",
      "Team",
      "Task",
      "Project",
      "Programme",
      "Service",
      "Hub",
      "Proposal",
      "Reference",
    ]);
  });
});
