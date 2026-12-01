// Commissioned agent accounts that own API keys and appear as authors.
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { TokenService } from '../../core/auth/services/token.service';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
  leonardoForbidden,
} from '../errors';

const ROLE_RANK: Record<string, number> = {
  reader: 1,
  writer: 2,
  admin: 3,
};

const NO_EXPIRY_JWT = '3650d';

@Injectable()
export class AgentService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly tokenService: TokenService,
  ) {}

  async isAgentUserId(userId: string): Promise<boolean> {
    const row = await sql<{ userId: string }>`
      select user_id as "userId" from leonardo_agents
      where user_id = ${userId}::uuid and retired_at is null
    `.execute(this.db);
    return row.rows.length > 0;
  }

  async getAgent(userId: string) {
    const row = await sql<any>`
      select user_id as "userId", workspace_id as "workspaceId",
             owner_id as "ownerId", description, created_at as "createdAt",
             retired_at as "retiredAt"
      from leonardo_agents where user_id = ${userId}::uuid
    `.execute(this.db);
    return row.rows[0] ?? null;
  }

  async list(owner: User, workspace: Workspace) {
    const row = await sql<any>`
      select a.user_id as "userId", a.owner_id as "ownerId",
             a.description, a.created_at as "createdAt",
             a.retired_at as "retiredAt", u.name, u.email
      from leonardo_agents a
      join users u on u.id = a.user_id
      where a.workspace_id = ${workspace.id}::uuid
        and a.owner_id = ${owner.id}::uuid
      order by a.created_at desc
    `.execute(this.db);
    return row.rows;
  }

  async create(
    owner: User,
    workspace: Workspace,
    input: { name: string; description?: string },
  ) {
    const short = Math.random().toString(36).slice(2, 8);
    const email = `${slugify(input.name)}-${short}@agents.invalid`;
    let user: any;
    try {
      user = await this.db
        .insertInto('users')
        .values({
          name: input.name.trim(),
          email,
          workspaceId: workspace.id,
          role: 'member',
          password: null,
          emailVerifiedAt: new Date(),
        } as any)
        .returningAll()
        .executeTakeFirstOrThrow();
    } catch (err: any) {
      if (
        String(err?.message ?? err).includes('unique') ||
        err?.code === '23505'
      ) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_PROPERTY_VALUE,
          'Agent email already exists',
          { email },
        );
      }
      throw err;
    }

    await sql`
      insert into leonardo_agents (user_id, workspace_id, owner_id, description)
      values (${user.id}::uuid, ${workspace.id}::uuid, ${owner.id}::uuid, ${input.description ?? null})
    `.execute(this.db);

    return { userId: user.id, name: user.name, email: user.email };
  }

  async grantSpace(
    owner: User,
    workspace: Workspace,
    agentUserId: string,
    spaceId: string,
    role: 'reader' | 'writer' | 'admin',
  ) {
    await this.assertOwnedAgent(owner, workspace, agentUserId);
    const ownerMembership = await this.db
      .selectFrom('spaceMembers')
      .select(['role'])
      .where('userId', '=', owner.id)
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!ownerMembership) {
      throw leonardoForbidden(
        LeonardoErrorCode.AGENT_SCOPE_EXCEEDS_OWNER,
        'Owner is not a member of this space',
        { spaceId },
      );
    }
    const ownerRank = ROLE_RANK[String(ownerMembership.role)] ?? 0;
    const wantRank = ROLE_RANK[role] ?? 99;
    if (wantRank > ownerRank) {
      throw leonardoForbidden(
        LeonardoErrorCode.AGENT_SCOPE_EXCEEDS_OWNER,
        'Agent cannot exceed owner space role',
        { spaceId, ownerRole: ownerMembership.role, requested: role },
      );
    }

    const existing = await this.db
      .selectFrom('spaceMembers')
      .select(['id', 'role'])
      .where('userId', '=', agentUserId)
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (existing) {
      await this.db
        .updateTable('spaceMembers')
        .set({ role, updatedAt: new Date() } as any)
        .where('id', '=', existing.id)
        .execute();
    } else {
      await this.db
        .insertInto('spaceMembers')
        .values({
          userId: agentUserId,
          spaceId,
          role,
          addedById: owner.id,
        } as any)
        .execute();
    }
    return { agentUserId, spaceId, role };
  }

  async mintKey(
    owner: User,
    workspace: Workspace,
    agentUserId: string,
    input: { name: string; access?: 'read' | 'write' },
  ) {
    const agent = await this.assertOwnedAgent(owner, workspace, agentUserId);
    if (agent.retiredAt) {
      throw new UnauthorizedException('Agent retired');
    }
    const agentUser = await this.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', agentUserId)
      .executeTakeFirstOrThrow();

    const scopes =
      input.access === 'read' ? ['read'] : ['read', 'write'];
    const key = await this.db
      .insertInto('apiKeys')
      .values({
        name: input.name.trim(),
        creatorId: agentUser.id,
        workspaceId: workspace.id,
        expiresAt: null,
        scopes: sql`${JSON.stringify(scopes)}::text::jsonb` as any,
      } as any)
      .returning(['id', 'name', 'scopes', 'creatorId', 'expiresAt', 'createdAt'] as any)
      .executeTakeFirst();

    try {
      await sql`
        update api_keys set commissioned_by_id = ${owner.id}::uuid
        where id = ${(key as any).id}::uuid
      `.execute(this.db);
    } catch {
      /* column may not exist yet in some test DBs */
    }

    const token = await this.tokenService.generateApiToken({
      apiKeyId: (key as any).id,
      user: agentUser as any,
      workspaceId: workspace.id,
      expiresIn: NO_EXPIRY_JWT as any,
    });
    return { apiKey: key, token };
  }

  async revokeKey(
    owner: User,
    workspace: Workspace,
    agentUserId: string,
    keyId: string,
  ) {
    await this.assertOwnedAgent(owner, workspace, agentUserId);
    const key = await this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where('id', '=', keyId)
      .where('creatorId', '=', agentUserId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!key) throw new NotFoundException('API key not found');
    await this.db
      .updateTable('apiKeys')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('id', '=', keyId)
      .execute();
  }

  async retire(owner: User, workspace: Workspace, agentUserId: string) {
    await this.assertOwnedAgent(owner, workspace, agentUserId);
    await sql`
      update leonardo_agents set retired_at = now()
      where user_id = ${agentUserId}::uuid
    `.execute(this.db);
    await this.db
      .updateTable('apiKeys')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('creatorId', '=', agentUserId)
      .where('deletedAt', 'is', null)
      .execute();
    return { agentUserId, retired: true };
  }

  async assertAgentKeyAllowed(apiKeyCreatorId: string) {
    const agent = await this.getAgent(apiKeyCreatorId);
    if (!agent) return;
    if (agent.retiredAt) {
      throw new UnauthorizedException('Agent retired');
    }
    const owner = await this.db
      .selectFrom('users')
      .select(['id', 'deactivatedAt'])
      .where('id', '=', agent.ownerId)
      .executeTakeFirst();
    if (!owner || owner.deactivatedAt) {
      throw new UnauthorizedException('Agent owner deactivated');
    }
  }

  writesRequireAgent(workspace: Workspace): boolean {
    const settings = (workspace.settings as any) ?? {};
    if (settings?.api?.writesRequireAgent === false) return false;
    return true; // default on
  }

  private async assertOwnedAgent(
    owner: User,
    workspace: Workspace,
    agentUserId: string,
  ) {
    const agent = await this.getAgent(agentUserId);
    if (!agent || agent.workspaceId !== workspace.id) {
      throw new NotFoundException('Agent not found');
    }
    if (agent.ownerId !== owner.id) {
      throw leonardoForbidden('FORBIDDEN', 'Not the agent owner');
    }
    return agent;
  }
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'agent'
  );
}
