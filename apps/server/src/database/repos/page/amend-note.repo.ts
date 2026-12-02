import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '../../types/kysely.types';

export type PendingAmendNote = {
  id: string;
  userId: string;
  name: string;
  reason: string;
  createdAt: Date;
};

@Injectable()
export class AmendNoteRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async insert(pageId: string, userId: string, reason: string) {
    const id = crypto.randomUUID();
    await this.db
      .insertInto('pageAmendNotes')
      .values({
        id,
        pageId,
        userId,
        reason,
        createdAt: new Date(),
      })
      .execute();
    return { id };
  }

  async listPending(pageId: string): Promise<PendingAmendNote[]> {
    const rows = await this.db
      .selectFrom('pageAmendNotes')
      .innerJoin('users', 'users.id', 'pageAmendNotes.userId')
      .select([
        'pageAmendNotes.id as id',
        'pageAmendNotes.userId as userId',
        'pageAmendNotes.reason as reason',
        'pageAmendNotes.createdAt as createdAt',
        'users.name as name',
      ])
      .where('pageAmendNotes.pageId', '=', pageId)
      .orderBy('pageAmendNotes.createdAt', 'asc')
      .execute();
    return rows as PendingAmendNote[];
  }

  async deleteByIds(ids: string[]) {
    if (!ids.length) return;
    await this.db.deleteFrom('pageAmendNotes').where('id', 'in', ids).execute();
  }
}
