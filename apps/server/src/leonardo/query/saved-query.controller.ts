import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { PropertyClause } from '../properties/property-filter.types';
import { SavedQueryService } from './saved-query.service';
import { QuerySort } from './browse-sort';

class QueryDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @IsBoolean()
  includeSuperseded?: boolean;

  @IsOptional()
  @IsBoolean()
  includeEnded?: boolean;

  @IsOptional()
  @IsArray()
  @IsIn(['page', 'decision', 'log'], { each: true })
  kinds?: Array<'page' | 'decision' | 'log'>;

  @IsOptional()
  @IsArray()
  @IsIn(['own', 'learned'], { each: true })
  scopes?: Array<'own' | 'learned'>;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  filters?: PropertyClause[];

  @IsOptional()
  @IsObject()
  sort?: QuerySort;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  columns?: string[];

  @IsOptional()
  @IsNumber()
  limit?: number;

  @IsOptional()
  @IsNumber()
  offset?: number;
}

class SaveQueryDto extends QueryDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsIn(['private', 'space'])
  visibility?: 'private' | 'space';
}

class IdDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsNumber()
  limit?: number;

  @IsOptional()
  @IsNumber()
  offset?: number;
}

class UpdateQueryDto extends QueryDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsIn(['private', 'space'])
  visibility?: 'private' | 'space';
}

@UseGuards(JwtAuthGuard)
@Controller()
export class SavedQueryController {
  constructor(private readonly saved: SavedQueryService) {}

  @HttpCode(HttpStatus.OK)
  @Post('pages/query')
  query(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: QueryDto,
  ) {
    return this.saved.query(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saved-queries/create')
  create(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: SaveQueryDto,
  ) {
    return this.saved.create(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saved-queries/update')
  update(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: UpdateQueryDto,
  ) {
    const { id, ...patch } = dto;
    return this.saved.update(user, workspace, id, patch);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saved-queries/delete')
  remove(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: IdDto,
  ) {
    return this.saved.remove(user, workspace, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saved-queries/list')
  list(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.saved.list(user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saved-queries/run')
  run(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: IdDto,
  ) {
    return this.saved.run(user, workspace, dto.id, dto.limit, dto.offset);
  }
}
