import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Button,
  Checkbox,
  Group,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import api from "@/lib/api-client";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query";
import { queryRequest, QueryJoin, QueryOp } from "./query-request";

type Hit = {
  id: string;
  title: string;
  slugId?: string;
  space?: { slug?: string };
};

type Saved = {
  id: string;
  name: string;
  visibility: "private" | "space";
};

const OPS: QueryOp[] = [
  "eq",
  "neq",
  "in",
  "contains",
  "between",
  "exists",
  "missing",
];

export function QueryPage() {
  const { spaceSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug ?? "");
  const [key, setKey] = useState("type");
  const [op, setOp] = useState<QueryOp>("eq");
  const [value, setValue] = useState("Hub");
  const [alsoKey, setAlsoKey] = useState("");
  const [alsoOp, setAlsoOp] = useState<QueryOp>("eq");
  const [alsoValue, setAlsoValue] = useState("");
  const [join, setJoin] = useState<QueryJoin>("all");
  const [sortKey, setSortKey] = useState("updatedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"private" | "space">("private");
  const [hits, setHits] = useState<Hit[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [includeSuperseded, setIncludeSuperseded] = useState(false);
  const [includeEnded, setIncludeEnded] = useState(false);
  const [includeDecisions, setIncludeDecisions] = useState(false);
  const [includeLogs, setIncludeLogs] = useState(false);
  const [includeLearned, setIncludeLearned] = useState(false);

  const draft = {
    spaceId: space?.id,
    key,
    op,
    value,
    alsoKey,
    alsoOp,
    alsoValue,
    join,
    sortKey,
    sortDir,
    includeSuperseded,
    includeEnded,
    kinds: [
      "page" as const,
      ...(includeDecisions ? (["decision"] as const) : []),
      ...(includeLogs ? (["log"] as const) : []),
    ],
    scopes: includeLearned
      ? (["own", "learned"] as const)
      : (["own"] as const),
  };

  const loadSaved = useCallback(async () => {
    const { data } = await api.post<{ items: Saved[] }>("/saved-queries/list", {});
    setSaved(data.items ?? []);
  }, []);

  useEffect(() => {
    void loadSaved().catch((err: any) =>
      setError(err?.response?.data?.message ?? err?.message ?? "List failed"),
    );
  }, [loadSaved]);

  const runBody = async (body: ReturnType<typeof queryRequest>) => {
    if (!body.filters.length) {
      setError("Add a property key before running.");
      return;
    }
    const { data } = await api.post<{ items: Hit[] }>("/pages/query", body);
    setHits(data.items ?? []);
    setError(null);
  };

  const run = async () => {
    try {
      await runBody(queryRequest(draft));
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? "Query failed");
    }
  };

  const save = async () => {
    try {
      const body = queryRequest(draft);
      await api.post("/saved-queries/create", {
        ...body,
        name: name.trim() || `${key} ${op}`,
        visibility,
      });
      setName("");
      await loadSaved();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? "Save failed");
    }
  };

  const runSaved = async (id: string) => {
    try {
      const { data } = await api.post<{ items: Hit[] }>("/saved-queries/run", {
        id,
      });
      setHits(data.items ?? []);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? err?.message ?? "Run failed");
    }
  };

  return (
    <Stack p="md" maw={880}>
      <Title order={2}>Query</Title>
      <Text size="sm" c="dimmed">
        Same filters as an agent <code>query_pages</code> call. A restricted page
        is left out.
        {space ? ` Limited to ${space.name}.` : " All spaces you can read."}
      </Text>
      {error && (
        <Text c="red" size="sm">
          {error}
        </Text>
      )}
      <Group align="end">
        <TextInput label="Property" value={key} onChange={(e) => setKey(e.currentTarget.value)} />
        <Select
          label="Operator"
          data={OPS}
          value={op}
          onChange={(next) => next && setOp(next as QueryOp)}
        />
        <TextInput
          label="Value"
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
          disabled={op === "exists" || op === "missing"}
        />
        <TextInput label="Sort" value={sortKey} onChange={(e) => setSortKey(e.currentTarget.value)} />
        <Select
          label="Direction"
          data={["asc", "desc"]}
          value={sortDir}
          onChange={(next) => next && setSortDir(next as "asc" | "desc")}
        />
        <Button onClick={() => void run()}>Run</Button>
        <Checkbox
          label="Include superseded"
          checked={includeSuperseded}
          onChange={(event) => setIncludeSuperseded(event.currentTarget.checked)}
          mb={8}
        />
        <Checkbox
          label="Include ended"
          checked={includeEnded}
          onChange={(event) => setIncludeEnded(event.currentTarget.checked)}
          mb={8}
        />
        <Checkbox
          label="Include decisions"
          checked={includeDecisions}
          onChange={(event) => setIncludeDecisions(event.currentTarget.checked)}
          mb={8}
        />
        <Checkbox
          label="Include logs"
          checked={includeLogs}
          onChange={(event) => setIncludeLogs(event.currentTarget.checked)}
          mb={8}
        />
        <Checkbox
          label="Include learned"
          checked={includeLearned}
          onChange={(event) => setIncludeLearned(event.currentTarget.checked)}
          mb={8}
        />
      </Group>
      <Group align="end">
        <Select
          label="Match"
          data={[
            { value: "all", label: "All of these" },
            { value: "any", label: "Any of these" },
            { value: "none", label: "None of these" },
          ]}
          value={join}
          onChange={(next) => next && setJoin(next as QueryJoin)}
        />
        <TextInput
          label="Also"
          value={alsoKey}
          onChange={(e) => setAlsoKey(e.currentTarget.value)}
        />
        <Select
          label="Operator"
          data={OPS}
          value={alsoOp}
          onChange={(next) => next && setAlsoOp(next as QueryOp)}
        />
        <TextInput
          label="Value"
          value={alsoValue}
          onChange={(e) => setAlsoValue(e.currentTarget.value)}
          disabled={alsoOp === "exists" || alsoOp === "missing"}
        />
      </Group>
      <Group align="end">
        <TextInput
          label="Save as"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
        />
        <Select
          label="Who can run it"
          data={[
            { value: "private", label: "Only me" },
            {
              value: "space",
              label: space
                ? `Members of ${space.name}`
                : "Everyone in the workspace",
            },
          ]}
          value={visibility}
          onChange={(next) => next && setVisibility(next as "private" | "space")}
        />
        <Button variant="default" onClick={() => void save()}>
          Save
        </Button>
      </Group>
      <Table highlightOnHover>
        <Table.Tbody>
          {hits.length === 0 && (
            <Table.Tr>
              <Table.Td>
                <Text size="sm" c="dimmed">
                  No pages yet. Run a query to list them.
                </Text>
              </Table.Td>
            </Table.Tr>
          )}
          {hits.map((hit) => {
            const href =
              hit.space?.slug && hit.slugId
                ? `/s/${hit.space.slug}/p/${hit.slugId}`
                : undefined;
            return (
              <Table.Tr key={hit.id}>
                <Table.Td>
                  {href ? <Link to={href}>{hit.title || "Untitled"}</Link> : hit.title}
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Title order={4}>Saved</Title>
      {saved.map((item) => (
        <Group key={item.id}>
          <Text>
            {item.name} ({item.visibility})
          </Text>
          <Button size="xs" variant="light" onClick={() => void runSaved(item.id)}>
            Run
          </Button>
        </Group>
      ))}
    </Stack>
  );
}
