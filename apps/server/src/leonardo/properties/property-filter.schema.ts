import { z } from 'zod';

const leafSchema = z.object({
  key: z.string(),
  op: z.enum(['eq', 'neq', 'in', 'contains', 'between', 'exists', 'missing']),
  value: z.any().optional(),
});

/** Same shape for search, query, and saved queries. A list is AND. */
export const propertyFilterListSchema = z
  .array(
    z.union([
      leafSchema,
      z.object({ any: z.array(leafSchema).min(1).max(20) }),
      z.object({ not: z.array(leafSchema).min(1).max(20) }),
    ]),
  )
  .max(20);
