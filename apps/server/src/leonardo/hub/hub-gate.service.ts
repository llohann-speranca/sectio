import { Inject, Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';

export type HubRequest = {
  requestedBy?: string;
  request?: string;
};

/**
 * Agents (API key / MCP) may create hubs (root pages) only when a person asked.
 * UI sessions (no api key on the request) may create hubs freely.
 */
@Injectable()
export class HubGateService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    @Inject(AUDIT_SERVICE) private readonly audit: IAuditService,
  ) {}

  /** True when the caller authenticated with an API key (agent / automation). */
  isAgentUser(user: User): boolean {
    const u = user as any;
    return !!(u?.apiKey || u?.authType === 'api_key');
  }

  async assertHubAllowed(
    user: User,
    opts: {
      parentPageId?: string | null;
      requestedBy?: string;
      request?: string;
      isAgent: boolean;
      spaceId: string;
    },
  ): Promise<{ requestedByUserId?: string; request?: string } | void> {
    if (opts.parentPageId) return; // child page — no gate
    if (!opts.isAgent) return; // person in UI

    const requestedBy = (opts.requestedBy ?? '').trim();
    const request = (opts.request ?? '').trim();
    if (!requestedBy || !request) {
      throw leonardoBadRequest(
        LeonardoErrorCode.HUB_REQUEST_REQUIRED,
        'Creating a hub via API/MCP requires requested_by (person id or email) and request (their words).',
        { fields: ['requested_by', 'request'] },
      );
    }

    const person = await this.resolvePerson(user.workspaceId, requestedBy);
    if (!person) {
      throw leonardoBadRequest(
        LeonardoErrorCode.HUB_REQUEST_REQUIRED,
        'requested_by must be a workspace member id or email',
        { requested_by: requestedBy },
      );
    }

    return { requestedByUserId: person.id, request };
  }

  logHubCreated(opts: {
    pageId: string;
    spaceId: string;
    agentUserId: string;
    requestedByUserId: string;
    request: string;
  }) {
    this.audit.log({
      event: AuditEvent.PAGE_HUB_CREATED,
      resourceType: AuditResource.PAGE,
      resourceId: opts.pageId,
      spaceId: opts.spaceId,
      changes: {
        after: {
          hub: true,
          agentUserId: opts.agentUserId,
          requestedByUserId: opts.requestedByUserId,
          request: opts.request.slice(0, 2000),
        },
      },
    });
  }

  private async resolvePerson(workspaceId: string, idOrEmail: string) {
    // Only query by id when the token looks like a UUID — Postgres rejects
    // casting an email onto a uuid column (22P02) before we can fall through.
    const looksLikeUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrEmail,
      );
    if (looksLikeUuid) {
      const byId = await this.db
        .selectFrom('users')
        .select(['id', 'email', 'name'])
        .where('workspaceId', '=', workspaceId)
        .where('deletedAt', 'is', null)
        .where('id', '=', idOrEmail)
        .executeTakeFirst();
      if (byId) return byId;
    }
    return this.db
      .selectFrom('users')
      .select(['id', 'email', 'name'])
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where('email', '=', idOrEmail.toLowerCase())
      .executeTakeFirst();
  }
}
