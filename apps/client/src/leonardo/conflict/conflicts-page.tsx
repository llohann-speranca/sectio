import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Checkbox, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api-client";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query";
import { buildPageUrl } from "@/features/page/page.utils";

type Conflict = {
  id: string;
  title: string | null;
  slugId: string;
  spaceSlug?: string;
  between: string[];
  resolvedOn?: string | null;
  owner?: string | null;
};

export function ConflictsPage() {
  const { spaceSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug ?? "");
  const [includeResolved, setIncludeResolved] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["conflicts", space?.id, includeResolved],
    enabled: !!space?.id,
    queryFn: async () => {
      const res = await api.post<{ items: Conflict[] }>("/pages/conflicts/list", {
        spaceId: space!.id,
        includeResolved,
      });
      return res.data.items;
    },
  });

  async function resolve(pageId: string) {
    const text = reason.trim();
    if (!text) return;
    setBusy(pageId);
    try {
      await api.post("/pages/conflicts/resolve", { pageId, reason: text });
      setReason("");
      await client.invalidateQueries({ queryKey: ["conflicts"] });
    } finally {
      setBusy("");
    }
  }

  return (
    <Stack p="lg" maw={720}>
      <Title order={2}>Conflicts</Title>
      <Text c="dimmed">
        A conflict page records that two pages disagree. It does not say which one is right.
        The space needs a Hub titled Conflicts, or a hub with id hub:conflicts.
      </Text>
      {!space && <Text>Open this list from a space.</Text>}
      <Checkbox
        label="Include resolved"
        checked={includeResolved}
        onChange={(event) => setIncludeResolved(event.currentTarget.checked)}
      />
      <TextInput
        label="Reason"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        placeholder="Who confirmed this, and what they said"
      />
      <Stack gap="xs">
        {(query.data ?? []).map((item) => (
          <Group key={item.id} justify="space-between" wrap="nowrap">
            <div>
              <Link to={buildPageUrl(item.spaceSlug ?? spaceSlug ?? "", item.slugId, item.title ?? "")}>
                {item.title}
              </Link>
              <Text size="sm" c="dimmed">
                {(item.between ?? []).join(" · ")}
                {item.resolvedOn ? ` · resolved ${item.resolvedOn}` : ""}
              </Text>
            </div>
            {!item.resolvedOn && (
              <Button
                size="xs"
                variant="light"
                loading={busy === item.id}
                disabled={!reason.trim()}
                onClick={() => resolve(item.id)}
              >
                Resolve
              </Button>
            )}
          </Group>
        ))}
        {space && query.data && query.data.length === 0 && <Text>No conflicts.</Text>}
      </Stack>
    </Stack>
  );
}
