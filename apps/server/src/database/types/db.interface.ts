import { DB } from '@docmost/db/types/db';
import { PageEmbeddings } from '@docmost/db/types/embeddings.types';
import { Generated } from 'kysely';

export interface SavedQueriesTable {
  id: string;
  workspaceId: string;
  spaceId: string | null;
  name: string;
  filters: unknown;
  sort: unknown | null;
  columns: string[] | null;
  ownerId: string;
  visibility: string;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}

export interface PageAmendNotesTable {
  id: string;
  pageId: string;
  userId: string;
  reason: string;
  createdAt: Generated<Date>;
}

export interface DbInterface extends DB {
  pageEmbeddings: PageEmbeddings;
  savedQueries: SavedQueriesTable;
  pageAmendNotes: PageAmendNotesTable;
}
