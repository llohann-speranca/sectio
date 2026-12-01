import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AgentService } from './agent.service';
import {
  CreateAgentDto,
  GrantSpaceDto,
  MintKeyDto,
} from './agent.dto';
import { IsUUID } from 'class-validator';

class AgentUserIdDto {
  @IsUUID()
  agentUserId: string;
}

class RevokeKeyDto extends AgentUserIdDto {
  @IsUUID()
  keyId: string;
}

class GrantDto extends GrantSpaceDto {
  @IsUUID()
  agentUserId: string;
}

class MintDto extends MintKeyDto {
  @IsUUID()
  agentUserId: string;
}

@UseGuards(JwtAuthGuard)
@Controller('agents')
export class AgentController {
  constructor(private readonly agents: AgentService) {}

  @HttpCode(HttpStatus.OK)
  @Post('list')
  async list(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.agents.list(user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreateAgentDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.agents.create(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('grant-space')
  async grant(
    @Body() dto: GrantDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.agents.grantSpace(
      user,
      workspace,
      dto.agentUserId,
      dto.spaceId,
      dto.role,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('mint-key')
  async mint(
    @Body() dto: MintDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.agents.mintKey(user, workspace, dto.agentUserId, {
      name: dto.name,
      access: dto.access,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('revoke-key')
  async revoke(
    @Body() dto: RevokeKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.agents.revokeKey(
      user,
      workspace,
      dto.agentUserId,
      dto.keyId,
    );
    return { ok: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('retire')
  async retire(
    @Body() dto: AgentUserIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.agents.retire(user, workspace, dto.agentUserId);
  }
}
