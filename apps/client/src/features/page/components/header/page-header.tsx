import classes from "./page-header.module.css";
import editorClasses from "@/features/editor/styles/editor.module.css";
import clsx from "clsx";
import PageHeaderMenu from "@/features/page/components/header/page-header-menu.tsx";
import { Badge, Group, Tooltip } from "@mantine/core";
import { IconExternalLink, IconHome, IconWorld } from "@tabler/icons-react";
import Breadcrumb from "@/features/page/components/breadcrumbs/breadcrumb.tsx";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api-client";
import { useTranslation } from "react-i18next";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { usePageQuery } from "@/features/page/queries/page-query.ts";
import { extractPageSlugId } from "@/lib";
import { buildPublicSpaceUrl } from "@/features/page/page.utils.ts";
import { isBetaPublicSpaces } from "@/lib/config.ts";

interface Props {
  readOnly?: boolean;
}
export default function PageHeader({ readOnly }: Props) {
  const { t } = useTranslation();
  const { spaceSlug, pageSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug);
  const { data: page } = usePageQuery({
    pageId: extractPageSlugId(pageSlug),
  });

  // Restricted pages are never publicly reachable, so the chip only shows on
  // pages the public site actually serves.
  const showPublicBadge =
    isBetaPublicSpaces() &&
    space?.isPublished &&
    page &&
    page.permissions?.hasRestriction !== true;

  const isSpaceHome = !!page && space?.homePageId === page.id;
  const owner = useQuery({
    queryKey: ["page-owner", page?.id],
    enabled: !!page?.id,
    queryFn: async () => {
      const res = await api.post<{
        owner: string | null;
        ownerInheritedFrom: string | null;
      }>("/pages/owner", { pageId: page!.id });
      return res.data;
    },
  });

  return (
    <div className={classes.header} data-page-header="true">
      <Group justify="space-between" h="100%" px="md" wrap="nowrap" className={clsx(classes.group, editorClasses.documentReveal)}>
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
          <Breadcrumb />

          {page &&
            typeof page.properties?.actualEndDate === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(page.properties.actualEndDate) &&
            page.properties.actualEndDate < new Date().toISOString().slice(0, 10) && (
            <Badge size="sm" variant="light" style={{ flexShrink: 0 }}>
              {t("Ended")}
            </Badge>
          )}

          {owner.data?.owner && (
            <Tooltip
              label={
                owner.data.ownerInheritedFrom
                  ? t("Inherited from") + " " + owner.data.ownerInheritedFrom
                  : t("Owner")
              }
              openDelay={250}
              withArrow
            >
              <Badge size="sm" variant="light" style={{ flexShrink: 0 }}>
                {owner.data.owner}
              </Badge>
            </Tooltip>
          )}

          {isSpaceHome && (
            <Tooltip
              label={t("The page people see when they open this space.")}
              openDelay={250}
              withArrow
            >
              <Badge
                size="sm"
                variant="light"
                leftSection={<IconHome size={12} />}
                style={{ flexShrink: 0 }}
              >
                {t("Home page")}
              </Badge>
            </Tooltip>
          )}

          {showPublicBadge && (
            <Tooltip label={t("Open public page")} openDelay={250} withArrow>
              <Badge
                component="a"
                href={buildPublicSpaceUrl({
                  spaceSlug: space.slug,
                  pageSlugId: page.slugId,
                  pageTitle: page.title,
                })}
                target="_blank"
                rel="noopener"
                size="sm"
                variant="light"
                leftSection={<IconWorld size={12} />}
                rightSection={<IconExternalLink size={11} />}
                style={{ flexShrink: 0, cursor: "pointer" }}
              >
                {t("Public")}
              </Badge>
            </Tooltip>
          )}
        </Group>

        <Group justify="flex-end" h="100%" px="md" wrap="nowrap" gap="var(--mantine-spacing-xs)">
          <PageHeaderMenu readOnly={readOnly} />
        </Group>
      </Group>
    </div>
  );
}
