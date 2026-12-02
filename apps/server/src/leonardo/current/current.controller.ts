import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { OwnerService } from './owner.service';

class PageIdDto {
  @IsUUID()
  pageId: string;
}

@UseGuards(JwtAuthGuard)
@Controller('pages')
export class CurrentController {
  constructor(private readonly owners: OwnerService) {}

  @HttpCode(HttpStatus.OK)
  @Post('owner')
  owner(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.owners.getOwner(user, dto.pageId);
  }
}
