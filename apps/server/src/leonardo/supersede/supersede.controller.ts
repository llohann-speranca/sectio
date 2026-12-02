// Supersede writes both sides. A person does not edit supersededBy directly.
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ModuleRef } from '@nestjs/core';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { PageController } from '../../core/page/page.controller';
import { PropertyService } from '../properties/property.service';
import { LeonardoErrorCode, leonardoBadRequest } from '../errors';
import { SupersedeService } from './supersede.service';

class NewSupersedingPageDto {
  @IsString()
  @MaxLength(500)
  title: string;

  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsString()
  parentPageId?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsObject()
  properties?: Record<string, unknown>;
}

class SupersedeDto {
  @IsUUID()
  oldPageId: string;

  @IsOptional()
  @IsUUID()
  existingNewPageId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NewSupersedingPageDto)
  newPage?: NewSupersedingPageDto;

  @IsString()
  @MaxLength(200)
  reason: string;
}

class UnsupersedeDto {
  @IsUUID()
  oldPageId: string;

  @IsString()
  @MaxLength(200)
  reason: string;
}

class ChainDto {
  @IsUUID()
  pageId: string;
}

@UseGuards(JwtAuthGuard)
@Controller('pages')
export class SupersedeController {
  constructor(
    private readonly supersede: SupersedeService,
    private readonly properties: PropertyService,
    private readonly moduleRef: ModuleRef,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('supersede')
  async supersedePage(
    @Body() dto: SupersedeDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const newPageId = await this.resolveSuccessor(dto, user, workspace);
    return this.supersede.supersede(
      user,
      workspace.id,
      dto.oldPageId,
      newPageId,
      dto.reason,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('unsupersede')
  unsupersede(
    @Body() dto: UnsupersedeDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.supersede.unsupersede(
      user,
      workspace.id,
      dto.oldPageId,
      dto.reason,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('supersession-chain')
  chain(@Body() dto: ChainDto, @AuthUser() user: User) {
    return this.supersede.chain(user, dto.pageId);
  }

  private async resolveSuccessor(
    dto: SupersedeDto,
    user: User,
    workspace: Workspace,
  ): Promise<string> {
    if (dto.existingNewPageId && dto.newPage) {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_PROPERTY_VALUE,
        'Pass an existing page or a new page, not both',
      );
    }
    if (dto.existingNewPageId) return dto.existingNewPageId;
    if (!dto.newPage) {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_PROPERTY_VALUE,
        'Pass existingNewPageId or newPage',
      );
    }
    const pages = this.moduleRef.get(PageController, { strict: false });
    const created: any = await pages.create(
      {
        title: dto.newPage.title,
        spaceId: dto.newPage.spaceId,
        parentPageId: dto.newPage.parentPageId,
        content: dto.newPage.content ?? '',
        format: 'markdown',
        reason: dto.reason,
      } as any,
      user,
      workspace,
    );
    const extra = { ...(dto.newPage.properties ?? {}) };
    delete extra.supersededBy;
    delete extra.supersedes;
    if (Object.keys(extra).length > 0) {
      await this.properties.setProperties(user, created.id, extra, { merge: true });
    }
    return created.id;
  }
}
