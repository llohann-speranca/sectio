// Conflicts are pages. An agent may open one. Closing one needs a person.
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
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { PropertyService } from '../properties/property.service';
import { HubGateService } from '../hub/hub-gate.service';
import { ConflictService } from './conflict.service';
import { asIdList } from './conflict-rules';

class PageIdDto {
  @IsUUID()
  pageId: string;
}

class ListDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsBoolean()
  includeResolved?: boolean;
}

class OpenDto {
  @IsUUID()
  pageId: string;

  @IsArray()
  @IsString({ each: true })
  contradicts: string[];
}

class ResolveDto {
  @IsUUID()
  pageId: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(320)
  requestedBy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  request?: string;
}

@UseGuards(JwtAuthGuard)
@Controller('pages/conflicts')
export class ConflictController {
  constructor(
    private readonly conflicts: ConflictService,
    private readonly properties: PropertyService,
    private readonly hubs: HubGateService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('for-page')
  forPage(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.conflicts.forPage(user, dto.pageId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('list')
  list(@Body() dto: ListDto, @AuthUser() user: User) {
    return this.conflicts.list(user, dto.spaceId, dto.includeResolved === true);
  }

  @HttpCode(HttpStatus.OK)
  @Post('open')
  async open(@Body() dto: OpenDto, @AuthUser() user: User) {
    const current = await this.properties.getProperties(user, dto.pageId);
    const merged = [
      ...new Set([...asIdList(current.properties.contradicts), ...dto.contradicts]),
    ];
    await this.properties.setProperties(
      user,
      dto.pageId,
      { contradicts: merged },
      { merge: true },
    );
    return this.conflicts.forPage(user, dto.pageId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('resolve')
  resolve(@Body() dto: ResolveDto, @AuthUser() user: User) {
    return this.conflicts.resolve(user, dto.pageId, {
      reason: dto.reason,
      requestedBy: dto.requestedBy,
      request: dto.request,
      viaAgent: this.hubs.isAgentUser(user),
    });
  }
}
