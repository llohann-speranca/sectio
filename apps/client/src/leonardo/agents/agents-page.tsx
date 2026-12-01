import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Group,
  Stack,
  Text,
  TextInput,
  Title,
  Code,
  Paper,
} from "@mantine/core";
import api from "@/lib/api-client";

type AgentRow = {
  userId: string;
  name: string;
  email: string;
  description?: string;
  retiredAt?: string | null;
};

export function AgentsPage() {
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [name, setName] = useState("Lian");
  const [description, setDescription] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.post("/agents/list", {});
      setAgents((data as AgentRow[]) ?? []);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? "Failed");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    try {
      await api.post("/agents/create", { name, description });
      setDescription("");
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? "Create failed");
    }
  };

  const mint = async (agentUserId: string) => {
    try {
      const { data } = await api.post("/agents/mint-key", {
        agentUserId,
        name: `${name}-key`,
        access: "write",
      });
      setToken((data as any)?.token ?? null);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? "Mint failed");
    }
  };

  const retire = async (agentUserId: string) => {
    await api.post("/agents/retire", { agentUserId });
    await load();
  };

  return (
    <Stack p="md" maw={720}>
      <Title order={2}>Agents</Title>
      <Text size="sm" c="dimmed">
        Commissioned accounts that own API keys. Their name appears on edits.
      </Text>
      {error && (
        <Text c="red" size="sm">
          {error}
        </Text>
      )}
      <Paper withBorder p="md">
        <Group align="flex-end">
          <TextInput
            label="Name"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <TextInput
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
            style={{ flex: 1 }}
          />
          <Button onClick={() => void create()}>Create agent</Button>
        </Group>
      </Paper>
      {token && (
        <Paper withBorder p="md">
          <Text size="sm" fw={600}>
            API token (shown once)
          </Text>
          <Code block>{token}</Code>
        </Paper>
      )}
      <Stack gap="sm">
        {agents.map((a) => (
          <Paper key={a.userId} withBorder p="sm">
            <Group justify="space-between">
              <div>
                <Text fw={600}>
                  {a.name} {a.retiredAt ? "(retired)" : ""}
                </Text>
                <Text size="xs" c="dimmed">
                  {a.email}
                </Text>
              </div>
              <Group>
                <Button
                  size="xs"
                  variant="light"
                  disabled={!!a.retiredAt}
                  onClick={() => void mint(a.userId)}
                >
                  Mint key
                </Button>
                <Button
                  size="xs"
                  color="red"
                  variant="subtle"
                  disabled={!!a.retiredAt}
                  onClick={() => void retire(a.userId)}
                >
                  Retire
                </Button>
              </Group>
            </Group>
          </Paper>
        ))}
      </Stack>
    </Stack>
  );
}
