import { Badge, Code, Group, Text } from "@mantine/core";

type Props = {
  value: string;
};

/** Display a Sectio ref id exactly as stored (stable id string). */
export function RefChip({ value }: Props) {
  if (!value) {
    return (
      <Text size="sm" c="dimmed">
        —
      </Text>
    );
  }
  return (
    <Group gap={6}>
      <Badge size="sm" variant="light">
        ref
      </Badge>
      <Code>{value}</Code>
    </Group>
  );
}
