import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Select, Stack, Table, Text } from "@mantine/core";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { normalizeQueryBlockId } from "@docmost/editor-ext";
import api from "@/lib/api-client";
import { buildPageUrl } from "@/features/page/page.utils";

type Hit = {
  id: string;
  title?: string | null;
  slugId?: string;
  space?: { slug?: string; name?: string };
};

type Saved = { id: string; name: string };

export function QueryBlockView({
  node,
  editor,
  updateAttributes,
}: NodeViewProps) {
  const { pathname } = useLocation();
  const savedQueryId = normalizeQueryBlockId(node.attrs.savedQueryId);
  const [hits, setHits] = useState<Hit[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!savedQueryId) {
      setHits([]);
      return;
    }
    let cancelled = false;
    api
      .post<{ items: Hit[] }>("/saved-queries/run", { id: savedQueryId })
      .then(({ data }) => {
        if (!cancelled) {
          setHits(data.items ?? []);
          setError(null);
        }
      })
      .catch((err: { response?: { data?: { message?: string } }; message?: string }) => {
        if (!cancelled) {
          setHits([]);
          setError(err?.response?.data?.message ?? err?.message ?? "Query failed");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [savedQueryId]);

  useEffect(() => {
    if (!editor.isEditable || savedQueryId) return;
    let cancelled = false;
    api
      .post<{ items: Saved[] }>("/saved-queries/list", {})
      .then(({ data }) => {
        if (!cancelled) setSaved(data.items ?? []);
      })
      .catch(() => {
        if (!cancelled) setSaved([]);
      });
    return () => {
      cancelled = true;
    };
  }, [editor.isEditable, savedQueryId]);

  if (/^\/(share|docs)(\/|$)/i.test(pathname)) {
    return <NodeViewWrapper />;
  }

  return (
    <NodeViewWrapper>
      <Stack gap="xs" my="sm">
        <Text size="sm" fw={600}>
          Saved query
        </Text>
        {editor.isEditable && !savedQueryId && (
          <Select
            placeholder="Choose a saved query"
            data={saved.map((item) => ({ value: item.id, label: item.name }))}
            onChange={(id) => {
              const next = normalizeQueryBlockId(id);
              if (next) updateAttributes({ savedQueryId: next });
            }}
            nothingFoundMessage="Save a query on the Query page first."
          />
        )}
        {error && (
          <Text size="sm" c="red">
            {error}
          </Text>
        )}
        {savedQueryId && !error && (
          <Table>
            <Table.Tbody>
              {hits.map((hit) => {
                const title = hit.title || "Untitled";
                const href =
                  hit.space?.slug && hit.slugId
                    ? buildPageUrl(hit.space.slug, hit.slugId, title)
                    : undefined;
                return (
                  <Table.Tr key={hit.id}>
                    <Table.Td>
                      {href ? <Link to={href}>{title}</Link> : title}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {hits.length === 0 && (
                <Table.Tr>
                  <Table.Td>
                    <Text size="sm" c="dimmed">
                      No pages.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        )}
      </Stack>
    </NodeViewWrapper>
  );
}
