import { Module } from '@nestjs/common';
import { PageAccessModule } from '../core/page/page-access/page-access.module';
import { TokenModule } from '../core/auth/token.module';
import { EnvironmentModule } from '../integrations/environment/environment.module';
import { PropertyController } from './properties/property.controller';
import { PropertyService } from './properties/property.service';
import { HubGateService } from './hub/hub-gate.service';
import { DeclareOntologyService } from './ontology/declare-ontology.service';
import { RefResolverService } from './properties/ref-resolver.service';
import { PageWriteService } from './page-write/page-write.service';
import { LeonardoMcpTools } from './mcp/leonardo-mcp-tools';
import { AgentService } from './agents/agent.service';
import { AgentController } from './agents/agent.controller';

@Module({
  imports: [PageAccessModule, TokenModule, EnvironmentModule],
  controllers: [PropertyController, AgentController],
  providers: [
    PropertyService,
    HubGateService,
    DeclareOntologyService,
    RefResolverService,
    PageWriteService,
    LeonardoMcpTools,
    AgentService,
  ],
  exports: [
    PropertyService,
    HubGateService,
    RefResolverService,
    PageWriteService,
    LeonardoMcpTools,
    AgentService,
  ],
})
export class LeonardoModule {}
