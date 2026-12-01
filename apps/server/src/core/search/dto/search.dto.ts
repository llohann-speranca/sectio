import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PropertyFilter } from '../../../leonardo/properties/property-filter.types';

export const SEARCH_QUERY_MAX_LENGTH = 200;

export class SearchDTO {
  @IsOptional()
  @IsString()
  @MaxLength(SEARCH_QUERY_MAX_LENGTH)
  query?: string;

  @IsOptional()
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsString()
  shareId?: string;

  @IsOptional()
  @IsUUID()
  creatorId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  labelIds?: string[];

  /** Leonardo: property filters (AND). */
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  filters?: PropertyFilter[];

  /** Leonardo: LT4 page-verification state filter. */
  @IsOptional()
  @IsIn(['verified', 'unverified', 'expired'])
  verification?: 'verified' | 'unverified' | 'expired';

  @IsOptional()
  @IsBoolean()
  titleOnly?: boolean;

  // searches without a spaceId leave archived spaces out unless this is set
  @IsOptional()
  @IsBoolean()
  includeArchived?: boolean;

  @IsOptional()
  @IsNumber()
  limit?: number;

  @IsOptional()
  @IsNumber()
  offset?: number;

  /** Leonardo: browse order. Ignored when a text query is ranked. */
  @IsOptional()
  @IsObject()
  sort?: { key?: string; dir?: 'asc' | 'desc' };
}

export class SearchShareDTO extends SearchDTO {
  @IsNotEmpty()
  @IsString()
  shareId: string;

  @IsOptional()
  @IsUUID()
  spaceId: string;
}

export class SearchPublicSpaceDTO extends SearchDTO {
  @IsNotEmpty()
  @IsString()
  spaceSlug: string;
}

export class SearchSuggestionDTO {
  @IsString()
  @MaxLength(SEARCH_QUERY_MAX_LENGTH)
  query: string;

  @IsOptional()
  @IsBoolean()
  includeUsers?: boolean;

  // Only applies when includeUsers is true; defaults to false.
  @IsOptional()
  @IsBoolean()
  includeDeactivatedUsers?: boolean;

  @IsOptional()
  @IsBoolean()
  includeGroups?: boolean;

  @IsOptional()
  @IsBoolean()
  includePages?: boolean;

  @IsOptional()
  @IsString()
  spaceId?: string;

  @IsOptional()
  @IsNumber()
  limit?: number;
}
