// The effective owner is the page's own owner, or the nearest visible ancestor's.
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { inheritedOwner, OwnerLink } from './current-rules';

@Injectable()
export class OwnerService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pages: PageRepo,
    private readonly access: PageAccessService,
  ) {}

  async getOwner(user: User, pageId: string) {
    const start = await this.pages.findById(pageId);
    if (!start || start.deletedAt) throw new NotFoundException('Page not found');
    await this.access.validateCanView(start, user);
    const chain: OwnerLink[] = [];
    const seen = new Set<string>();
    let current: any = start;
    while (current && !seen.has(current.id) && chain.length < 64) {
      seen.add(current.id);
      let canView = current.id === start.id;
      if (!canView) {
        try {
          await this.access.validateCanView(current, user);
          canView = true;
        } catch {
          canView = false;
        }
      }
      const owner = ownerOf(current);
      chain.push({
        id: current.id,
        owner: canView ? owner : undefined,
        canView,
      });
      if (!current.parentPageId) break;
      current = await this.pages.findById(current.parentPageId);
    }
    return inheritedOwner(chain);
  }

  /** System walk for the daily notice. Does not apply a caller's access. */
  async ownerUserId(workspaceId: string, pageId: string): Promise<string | null> {
    const seen = new Set<string>();
    let current: any = await this.pages.findById(pageId);
    while (current && !seen.has(current.id) && seen.size < 64) {
      seen.add(current.id);
      const owner = ownerOf(current);
      if (owner) {
        const email = await this.personEmail(workspaceId, owner);
        if (!email) return null;
        const account = await this.db
          .selectFrom('users')
          .select('id')
          .where('workspaceId', '=', workspaceId)
          .where('deletedAt', 'is', null)
          .where(sql`lower(email)`, '=', email.toLowerCase())
          .executeTakeFirst();
        return account?.id ?? null;
      }
      if (!current.parentPageId) return null;
      current = await this.pages.findById(current.parentPageId);
    }
    return null;
  }

  private async personEmail(workspaceId: string, sectioId: string): Promise<string> {
    const row = await this.db
      .selectFrom('pages')
      .select('properties')
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'id'`, '=', sectioId)
      .executeTakeFirst();
    const email = (row as any)?.properties?.email;
    return typeof email === 'string' ? email.trim() : '';
  }
}

function ownerOf(page: any): string {
  const value = page?.properties?.owner;
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value) && value[0]) return String(value[0]);
  return '';
}
