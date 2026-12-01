import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  IsIn,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAgentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

export class GrantSpaceDto {
  @IsUUID()
  spaceId: string;

  @IsIn(['reader', 'writer', 'admin'])
  role: 'reader' | 'writer' | 'admin';
}

export class MintKeyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsIn(['read', 'write'])
  access?: 'read' | 'write';
}

export class AgentIdDto {
  @IsUUID()
  agentUserId: string;
}

export class BulkGrantDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrantSpaceDto)
  grants: GrantSpaceDto[];
}
