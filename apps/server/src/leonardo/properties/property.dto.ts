import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { PROPERTY_TYPES } from './property.types';


export class CreatePropertyDefinitionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  key: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label: string;

  @IsIn(PROPERTY_TYPES as unknown as string[])
  type: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  /** Closed value list — only valid for text / text[]. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];
}

export class UpdatePropertyDefinitionDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @IsString({ each: true })
  options?: string[] | null;
}

export class DeletePropertyDefinitionDto {
  @IsUUID()
  id: string;
}

export class GetPropertiesDto {
  @IsUUID()
  pageId: string;
}

export class SetPropertiesDto {
  @IsUUID()
  pageId: string;

  @IsObject()
  properties: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  merge?: boolean;
}

export class ListPropertyDefinitionsDto {
  @IsOptional()
  @IsUUID()
  workspaceId?: string;
}
