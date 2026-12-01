import api from "@/lib/api-client";

export type PropertyType =
  | "text"
  | "text[]"
  | "date"
  | "page"
  | "page[]"
  | "url"
  | "url[]"
  | "bool"
  | "ref"
  | "ref[]"
  | "id";

export type PropertyDefinition = {
  id: string;
  workspaceId: string;
  key: string;
  label: string;
  type: PropertyType;
  required: boolean;
  sortOrder: number;
  options?: string[] | null;
};

export async function getPageProperties(pageId: string) {
  const { data } = await api.post("/leonardo/properties/get", { pageId });
  return data as {
    pageId: string;
    properties: Record<string, unknown>;
    definitions: PropertyDefinition[];
  };
}

export async function setPageProperties(
  pageId: string,
  properties: Record<string, unknown>,
  merge = true,
) {
  const { data } = await api.post("/leonardo/properties/set", {
    pageId,
    properties,
    merge,
  });
  return data as {
    pageId: string;
    properties: Record<string, unknown>;
    definitions: PropertyDefinition[];
  };
}

export async function listPropertyDefinitions() {
  const { data } = await api.post("/leonardo/properties/definitions/list", {});
  return data as { items: PropertyDefinition[] };
}

export async function createPropertyDefinition(input: {
  key: string;
  label: string;
  type: PropertyType;
  required?: boolean;
  sortOrder?: number;
  options?: string[];
}) {
  const { data } = await api.post("/leonardo/properties/definitions/create", input);
  return data as PropertyDefinition;
}
