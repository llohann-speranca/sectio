// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Badge to the right of the author.
// A click verifies an unverified page, and unverifies a verified one.
// A human edit leaves it verified. An agent or API write clears it.
import { useState } from "react";
import { Badge, Menu, Tooltip, UnstyledButton } from "@mantine/core";
import { IconRosetteDiscountCheck } from "@tabler/icons-react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAtom } from "jotai";
import { usePageQuery } from "@/features/page/queries/page-query.ts";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { extractPageSlugId } from "@/lib";
import { useHasFeature } from "@/lt4/hooks/use-feature";
import { Feature } from "@/lt4/features";
import { setVerificationInfo, usePageVerificationInfo } from "../queries";
import {
  setupVerification,
  verificationAction,
} from "../services/page-verification-service";

function useCurrentPageId() {
  const { pageSlug } = useParams();
  const { data: page } = usePageQuery({ pageId: extractPageSlugId(pageSlug) });
  return page?.isBase ? undefined : page?.id;
}

export function PageVerificationBadge({ readOnly }: { readOnly?: boolean }) {
  const { t } = useTranslation();
  const enabled = useHasFeature(Feature.PAGE_VERIFICATION);
  const [user] = useAtom(userAtom);
  const pageId = useCurrentPageId();
  const { data: info } = usePageVerificationInfo(pageId);
  const [busy, setBusy] = useState(false);

  if (!enabled || !pageId) return null;

  const state = info?.verification?.state;
  const verified = state === "verified" || state === "approved";
  const label = verified ? "Verified" : "Unverified";

  const toggle = async () => {
    if (readOnly || busy || !user) return;
    if (!verified && info?.verification?.type === "qms") return;
    setBusy(true);
    try {
      if (verified) {
        setVerificationInfo(await verificationAction("unverify", pageId));
        return;
      }
      const reviewerIds = [
        ...new Set([
          ...(info?.verifiers ?? []).map((reviewer) => reviewer.id),
          user.id,
        ]),
      ];
      if (!info?.verification || !info.permissions.canVerify) {
        await setupVerification({
          pageId,
          type: "expiring",
          verifierIds: reviewerIds,
        });
      }
      setVerificationInfo(await verificationAction("verify", pageId));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Tooltip
      label={verified ? t("Mark as unverified") : t("Mark as verified")}
      withArrow
      openDelay={250}
    >
      <UnstyledButton
        onClick={() => void toggle()}
        aria-label={t(label)}
        aria-disabled={readOnly || busy}
        style={{ cursor: readOnly ? "default" : "pointer" }}
      >
        <Badge
          variant="light"
          color={verified ? "green" : "gray"}
          style={{ textTransform: "none" }}
        >
          {t(label)}
        </Badge>
      </UnstyledButton>
    </Tooltip>
  );
}

export function PageVerificationMenuItem({
  onClick,
}: {
  pageId?: string;
  onClick?: () => void;
}) {
  const { t } = useTranslation();
  const enabled = useHasFeature(Feature.PAGE_VERIFICATION);
  if (!enabled) return null;
  return (
    <Menu.Item leftSection={<IconRosetteDiscountCheck size={16} />} onClick={onClick}>
      {t("Page review")}
    </Menu.Item>
  );
}
