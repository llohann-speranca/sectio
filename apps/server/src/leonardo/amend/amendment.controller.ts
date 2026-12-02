import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AmendmentService } from './amendment.service';

class NoteDto {
  @IsUUID()
  pageId: string;

  @IsString()
  @MaxLength(200)
  reason: string;
}

class HistoryReasonDto {
  @IsUUID()
  historyId: string;

  @IsString()
  @MaxLength(200)
  reason: string;
}

class ListDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @IsUUID()
  pageId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsBoolean()
  hasReason?: boolean;

  @IsOptional()
  offset?: number;

  @IsOptional()
  limit?: number;
}

@UseGuards(JwtAuthGuard)
@Controller()
export class AmendmentController {
  constructor(private readonly amendments: AmendmentService) {}

  @HttpCode(HttpStatus.OK)
  @Post('pages/amend-note')
  note(
    @AuthUser() user: User,
    @Body() dto: NoteDto,
  ) {
    return this.amendments.addNote(user, dto.pageId, dto.reason);
  }

  @HttpCode(HttpStatus.OK)
  @Post('pages/history/reason')
  reason(@AuthUser() user: User, @Body() dto: HistoryReasonDto) {
    return this.amendments.setHistoryReason(user, dto.historyId, dto.reason);
  }

  @HttpCode(HttpStatus.OK)
  @Post('amendments/list')
  list(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: ListDto,
  ) {
    return this.amendments.list(user, workspace.id, dto);
  }
}
