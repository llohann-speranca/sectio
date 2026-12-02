// Once a day, tell the owner when a page's end date is today.
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { QueueJob, QueueName } from '../../integrations/queue/constants';
import { NotificationType } from '../../core/notification/notification.constants';
import { duePageIds } from './current-rules';
import { OwnerService } from './owner.service';

const SCHEDULER_ID = 'leonardo-page-ended';
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class EndedSchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(EndedSchedulerService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    @InjectQueue(QueueName.NOTIFICATION_QUEUE)
    private readonly notifications: Queue,
    private readonly owners: OwnerService,
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.notifications.upsertJobScheduler(
        SCHEDULER_ID,
        { every: DAY_MS },
        { name: QueueJob.PAGE_ENDED_SCAN, data: {} },
      );
    } catch (err) {
      this.logger.error(`Ended-page scan could not be scheduled: ${err}`);
    }
  }

  async scan(today = new Date().toISOString().slice(0, 10)): Promise<number> {
    const rows = await this.db
      .selectFrom('pages')
      .select(['id', 'workspaceId', 'spaceId'])
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'actualEndDate'`, '=', today)
      .limit(500)
      .execute();
    const already = await this.alreadyNotified(
      rows.map((row) => row.id),
      today,
    );
    const due = duePageIds(
      rows.map((row) => ({ id: row.id, actualEndDate: today })),
      today,
      already,
    );
    let sent = 0;
    for (const pageId of due) {
      const row = rows.find((item) => item.id === pageId);
      if (!row) continue;
      const userId = await this.owners.ownerUserId(row.workspaceId, row.id);
      if (!userId) continue;
      await this.db
        .insertInto('notifications')
        .values({
          userId,
          workspaceId: row.workspaceId,
          type: NotificationType.PAGE_ENDED,
          pageId: row.id,
          spaceId: row.spaceId,
          data: { endedOn: today },
        } as any)
        .execute();
      sent += 1;
    }
    if (sent) this.logger.debug(`${sent} ended-page notices`);
    return sent;
  }

  private async alreadyNotified(pageIds: string[], today: string): Promise<Set<string>> {
    if (pageIds.length === 0) return new Set();
    const rows = await this.db
      .selectFrom('notifications')
      .select('pageId')
      .where('type', '=', NotificationType.PAGE_ENDED)
      .where('pageId', 'in', pageIds)
      .where(sql`created_at::date`, '=', today)
      .execute();
    return new Set(rows.map((row) => row.pageId).filter((id): id is string => !!id));
  }
}
