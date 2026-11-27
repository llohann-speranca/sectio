import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { PropertyService } from './property.service';
import {
  CreatePropertyDefinitionDto,
  DeletePropertyDefinitionDto,
  GetPropertiesDto,
  ListPropertyDefinitionsDto,
  SetPropertiesDto,
  UpdatePropertyDefinitionDto,
} from './property.dto';

@UseGuards(JwtAuthGuard)
@Controller('leonardo/properties')
export class PropertyController {
  constructor(private readonly properties: PropertyService) {}

  @HttpCode(HttpStatus.OK)
  @Post('definitions/list')
  async listDefinitions(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() _dto: ListPropertyDefinitionsDto,
  ) {
    return {
      items: await this.properties.listDefinitions(workspace.id),
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('definitions/create')
  async createDefinition(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: CreatePropertyDefinitionDto,
  ) {
    return this.properties.createDefinition(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('definitions/update')
  async updateDefinition(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: UpdatePropertyDefinitionDto,
  ) {
    return this.properties.updateDefinition(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('definitions/delete')
  async deleteDefinition(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: DeletePropertyDefinitionDto,
  ) {
    return this.properties.deleteDefinition(user, workspace, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('get')
  async get(
    @AuthUser() user: User,
    @Body() dto: GetPropertiesDto,
  ) {
    return this.properties.getProperties(user, dto.pageId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('set')
  async set(
    @AuthUser() user: User,
    @Body() dto: SetPropertiesDto,
  ) {
    return this.properties.setProperties(user, dto.pageId, dto.properties, {
      merge: dto.merge ?? true,
    });
  }
}
