/** Leonardo v4 classes. Used when the type definition carries no options. */
export const TYPE_OPTIONS = [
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
].map((typeName) => ({ value: typeName, label: typeName }));

/** Class `<Select>` data: property-definition options, else the Leonardo list. */
export function classSelectData(
  definitionOptions: readonly string[] | null | undefined,
): { value: string; label: string }[] {
  const fromDefinitions = (definitionOptions ?? [])
    .filter((option) => option.length > 0)
    .map((option) => ({ value: option, label: option }));
  if (fromDefinitions.length > 0) return fromDefinitions;
  return TYPE_OPTIONS;
}
