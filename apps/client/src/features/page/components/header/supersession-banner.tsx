import { useQuery } from "@tanstack/react-query";
import { Text } from "@mantine/core";
import api from "@/lib/api-client";

type ChainItem = {
  pageId: string;
  title: string;
  endedOn?: string;
};

function linked(properties?: Record<string, unknown>): boolean {
  if (!properties) return false;
  const by = properties.supersededBy;
  const replaces = properties.supersedes;
  const hasBy = Array.isArray(by) ? by.length > 0 : Boolean(by);
  const hasReplaces = Array.isArray(replaces) ? replaces.length > 0 : Boolean(replaces);
  return hasBy || hasReplaces;
}

export function SupersessionBanner({
  page,
}: {
  page?: { id: string; properties?: Record<string, unknown> };
}) {
  const enabled = !!page?.id && linked(page.properties);
  const chain = useQuery({
    queryKey: ["supersession-chain", page?.id],
    enabled,
    queryFn: async () => {
      const res = await api.post<{ items: ChainItem[] }>(
        "/pages/supersession-chain",
        { pageId: page!.id },
      );
      return res.data.items ?? [];
    },
  });
  if (!enabled || !chain.data?.length || !page) return null;
  const index = chain.data.findIndex((item) => item.pageId === page.id);
  if (index < 0) return null;
  const successor = chain.data[index + 1];
  const predecessor = index > 0 ? chain.data[index - 1] : undefined;
  const current = chain.data[index];
  return (
    <div data-supersession-banner style={{ padding: "8px 24px 0" }}>
      {successor && (
        <Text size="sm">
          Superseded by <strong>{successor.title}</strong>
          {current.endedOn ? ` on ${current.endedOn}` : ""}
        </Text>
      )}
      {predecessor && (
        <Text size="sm">
          Replaces <strong>{predecessor.title}</strong>
        </Text>
      )}
    </div>
  );
}
