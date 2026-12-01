import { Badge, Tooltip } from "@mantine/core";

type Props = {
  name?: string | null;
  commissionedBy?: string | null;
};

export function AgentBadge({ name, commissionedBy }: Props) {
  return (
    <Tooltip
      label={
        commissionedBy
          ? `Agent, commissioned by ${commissionedBy}`
          : "Agent account"
      }
    >
      <Badge size="xs" variant="light" color="teal" ml={4}>
        {name ? `${name} · agent` : "agent"}
      </Badge>
    </Tooltip>
  );
}
