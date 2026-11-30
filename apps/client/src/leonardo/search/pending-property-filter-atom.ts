import { atom } from "jotai";
import type { PropertyFilter } from "@/features/search/types/search.types";

/** Set by property panel; consumed once by search spotlight filters. */
export const pendingPropertyFilterAtom = atom(
  null as PropertyFilter[] | null,
);
