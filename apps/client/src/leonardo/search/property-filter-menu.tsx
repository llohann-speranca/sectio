import { ReactNode, useMemo, useState } from "react";
import {
  Group,
  Menu,
  ScrollArea,
  Text,
  TextInput,
} from "@mantine/core";
import { IconCheck, IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { listPropertyDefinitions } from "@/leonardo/properties/property-service";
import { CheckboxMenuItem } from "@/components/ui/checkbox-menu-item";
import { RadioMenuItem } from "@/components/ui/radio-menu-item";
import type { PropertyFilter } from "@/features/search/types/search.types";

type Props = {
  propertyKey: string;
  label: string;
  /** Current filters for this key (0–1 for single-choice keys). */
  value: PropertyFilter[];
  onChange: (nextForKey: PropertyFilter[]) => void;
  /** Override options (virtual keys like kind, or Class labels). */
  optionsOverride?: string[];
  children: ReactNode;
  width?: number;
  position?:
    | "bottom-start"
    | "bottom-end"
    | "bottom"
    | "top-start"
    | "top-end"
    | "top";
  zIndex?: number;
  opened?: boolean;
  onOpenChange?: (opened: boolean) => void;
};

export function PropertyFilterMenu({
  propertyKey,
  label,
  value,
  onChange,
  optionsOverride,
  children,
  width = 250,
  position = "bottom-start",
  zIndex,
  opened,
  onOpenChange,
}: Props) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");

  const { data } = useQuery({
    queryKey: ["leonardo-property-definitions"],
    queryFn: listPropertyDefinitions,
  });
  const def = (data?.items ?? []).find((d) => d.key === propertyKey);
  const options = useMemo(() => {
    const opts =
      optionsOverride?.filter(Boolean) ?? def?.options?.filter(Boolean) ?? [];
    const q = searchQuery.trim().toLowerCase();
    return q ? opts.filter((o) => o.toLowerCase().includes(q)) : opts;
  }, [def, searchQuery, optionsOverride]);

  const selected = value.find((f) => f.key === propertyKey && f.op === "eq");
  const selectedValue =
    selected && "value" in selected ? String(selected.value) : null;

  const isMulti = def?.type === "text[]";
  const multiSelected = new Set(
    value
      .filter(
        (f) => f.key === propertyKey && (f.op === "contains" || f.op === "in"),
      )
      .flatMap((f) =>
        f.op === "in" && Array.isArray(f.value)
          ? f.value.map(String)
          : f.op === "contains"
            ? [String(f.value)]
            : [],
      ),
  );

  const pickSingle = (v: string | null) => {
    if (!v) {
      onChange([]);
      return;
    }
    onChange([{ key: propertyKey, op: "eq", value: v }]);
  };

  const toggleMulti = (v: string) => {
    const next = new Set(multiSelected);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    if (next.size === 0) {
      onChange([]);
      return;
    }
    onChange(
      [...next].map((item) => ({
        key: propertyKey,
        op: "contains" as const,
        value: item,
      })),
    );
  };

  return (
    <Menu
      shadow="md"
      width={width}
      position={position}
      zIndex={zIndex}
      opened={opened}
      onChange={onOpenChange}
      closeOnItemClick={!isMulti}
    >
      <Menu.Target>{children}</Menu.Target>
      <Menu.Dropdown>
        <TextInput
          placeholder={t("Find a value", { defaultValue: "Find a value" })}
          data-autofocus
          autoFocus
          leftSection={<IconSearch size={16} />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.currentTarget.value)}
          mb={6}
          size="xs"
        />
        <ScrollArea.Autosize mah={240}>
          {!isMulti && (
            <Menu.Item
              component={RadioMenuItem}
              aria-checked={!selectedValue}
              onClick={() => pickSingle(null)}
            >
              <Group flex="1" gap="xs">
                <Text size="sm" fw={500} style={{ flex: 1 }}>
                  {t("Any", { defaultValue: "Any" })}
                </Text>
                {!selectedValue && <IconCheck size={20} aria-hidden />}
              </Group>
            </Menu.Item>
          )}
          {options.map((opt) =>
            isMulti ? (
              <Menu.Item
                key={opt}
                type="button"
                component={CheckboxMenuItem}
                aria-checked={multiSelected.has(opt)}
                onClick={() => toggleMulti(opt)}
              >
                <Group flex="1" gap="xs">
                  <Text size="sm" fw={500} style={{ flex: 1 }} truncate>
                    {opt}
                  </Text>
                  {multiSelected.has(opt) && (
                    <IconCheck size={20} aria-hidden />
                  )}
                </Group>
              </Menu.Item>
            ) : (
              <Menu.Item
                key={opt}
                component={RadioMenuItem}
                aria-checked={selectedValue === opt}
                onClick={() => pickSingle(opt)}
              >
                <Group flex="1" gap="xs">
                  <Text size="sm" fw={500} style={{ flex: 1 }} truncate>
                    {opt}
                  </Text>
                  {selectedValue === opt && (
                    <IconCheck size={20} aria-hidden />
                  )}
                </Group>
              </Menu.Item>
            ),
          )}
          {options.length === 0 && (
            <Text size="xs" c="dimmed" px="sm" py="xs">
              {t("No values", { defaultValue: "No values" })}
            </Text>
          )}
        </ScrollArea.Autosize>
        {selectedValue && !isMulti && (
          <Group gap={4} px="sm" pt={4}>
            <Text size="xs" c="dimmed">
              {label}: {selectedValue}
            </Text>
          </Group>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}

export function VerificationFilterMenu({
  value,
  onChange,
  children,
  width = 250,
  position = "bottom-start",
  zIndex,
  opened,
  onOpenChange,
}: {
  value: "verified" | "unverified" | "expired" | null;
  onChange: (v: "verified" | "unverified" | "expired" | null) => void;
  children: ReactNode;
  width?: number;
  position?: Props["position"];
  zIndex?: number;
  opened?: boolean;
  onOpenChange?: (opened: boolean) => void;
}) {
  const { t } = useTranslation();
  const choices: Array<"verified" | "unverified" | "expired"> = [
    "verified",
    "unverified",
    "expired",
  ];
  return (
    <Menu
      shadow="md"
      width={width}
      position={position}
      zIndex={zIndex}
      opened={opened}
      onChange={onOpenChange}
    >
      <Menu.Target>{children}</Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          component={RadioMenuItem}
          aria-checked={value == null}
          onClick={() => onChange(null)}
        >
          <Group flex="1" gap="xs">
            <Text size="sm" fw={500} style={{ flex: 1 }}>
              {t("Any", { defaultValue: "Any" })}
            </Text>
            {value == null && <IconCheck size={20} aria-hidden />}
          </Group>
        </Menu.Item>
        {choices.map((c) => (
          <Menu.Item
            key={c}
            component={RadioMenuItem}
            aria-checked={value === c}
            onClick={() => onChange(c)}
          >
            <Group flex="1" gap="xs">
              <Text size="sm" fw={500} style={{ flex: 1 }}>
                {c}
              </Text>
              {value === c && <IconCheck size={20} aria-hidden />}
            </Group>
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
