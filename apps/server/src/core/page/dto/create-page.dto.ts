import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export type ContentFormat = 'json' | 'markdown' | 'html';

export class CreatePageDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  parentPageId?: string;

  @IsUUID()
  spaceId: string;

  @IsOptional()
  content?: string | object;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'json')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'json';

  /** Leonardo: person who asked an agent to create a hub (root page). */
  @IsOptional()
  @IsString()
  requestedBy?: string;

  /** Leonardo: the person's request text (required with requestedBy for agent hubs). */
  @IsOptional()
  @IsString()
  request?: string;

  /** Leonardo / Sectio write parameter: amendment reason (never stored in page body). */
  @IsOptional()
  @IsString()
  reason?: string;

  /** Per-write provenance. Stored on page_history when reason is also set. */
  @IsOptional()
  provenance?: {
    tool?: string;
    host?: string;
    workspace?: string;
    conversationId?: string;
    title?: string;
  };
}
