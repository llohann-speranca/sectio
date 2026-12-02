import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Group, Stack, Table, Text, Title } from "@mantine/core";
import api from "@/lib/api-client";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query";

type Row = {
  id: string;
  pageId: string;
  slugId?: string | null;
  title?: string | null;
  reason?: string | null;
  createdAt: string;
};

export function AmendmentsPage() {
  const { spaceSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug ?? "");
  const [rows, setRows] = useState<Row[]>([]);
  const [missingOnly, setMissingOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (hasReason?: boolean) => {
    try {
      const { data } = await api.post<{ items: Row[] }>("/amendments/list", {
        spaceId: space?.id,
        hasReason,
        limit: 50,
      });
      setRows(data.items ?? []);
      setError(null);
    } catch (err: unknown) {
      const body = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setError(body?.response?.data?.message ?? body?.message ?? "List failed");
    }
  };

  return (
    <Stack p="md" maw={880}>
      <Title order={2}>Amendments</Title>
      <Text size="sm" c="dimmed">
        Versions and the reason for each one. A page you cannot open is left out.
        The reason is not part of the page.
      </Text>
      {error && (
        <Text c="red" size="sm">
          {error}
        </Text>
      )}
      <Group>
        <Button onClick={() => void load(missingOnly ? false : undefined)}>
          {missingOnly ? "Missing reason" : "Recent versions"}
        </Button>
        <Button
          variant="default"
          onClick={() => {
            const next = !missingOnly;
            setMissingOnly(next);
            void load(next ? false : undefined);
          }}
        >
          {missingOnly ? "Show all" : "Only missing"}
        </Button>
      </Group>
      <Table>
        <Table.Tbody>
          {rows.map((row) => (
            <Table.Tr key={row.id}>
              <Table.Td>
                {row.slugId ? (
                  <Link to={`/p/${row.slugId}`}>{row.title || "Untitled"}</Link>
                ) : (
                  row.title || "Untitled"
                )}
                <Text size="xs" c="dimmed">
                  {row.reason?.trim() || "no reason"} · {row.createdAt}
                </Text>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}
