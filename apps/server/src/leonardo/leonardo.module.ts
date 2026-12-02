import { Module } from '@nestjs/common';
import { PageAccessModule } from '../core/page/page-access/page-access.module';
import { TokenModule } from '../core/auth/token.module';
import { EnvironmentModule } from '../integrations/environment/environment.module';
import { PropertyController } from './properties/property.controller';
import { PropertyService } from './properties/property.service';
import { HubGateService } from './hub/hub-gate.service';
import { DeclareOntologyService } from './ontology/declare-ontology.service';
import { GlossaryService } from './ontology/glossary.service';
import { RefResolverService } from './properties/ref-resolver.service';
import { PageWriteService } from './page-write/page-write.service';
import { TreeSyncService } from './tree/tree-sync.service';
import { LeonardoMcpTools } from './mcp/leonardo-mcp-tools';
import { AgentService } from './agents/agent.service';
import { AgentController } from './agents/agent.controller';
import { SearchModule } from '../core/search/search.module';
import { SavedQueryService } from './query/saved-query.service';
import { SavedQueryController } from './query/saved-query.controller';
import { AmendmentController } from './amend/amendment.controller';
import { AmendmentService } from './amend/amendment.service';
import { SupersedeController } from './supersede/supersede.controller';
import { SupersedeService } from './supersede/supersede.service';
import { CurrentController } from './current/current.controller';
import { OwnerService } from './current/owner.service';
import { EndedSchedulerService } from './current/ended-scheduler.service';
import { ConflictController } from './conflict/conflict.controller';
import { ConflictService } from './conflict/conflict.service';
import { PageVerificationInvalidationModule } from '../core/page/verification/page-verification-invalidation.module';

@Module({
  imports: [
    PageAccessModule,
    TokenModule,
    EnvironmentModule,
    SearchModule,
    PageVerificationInvalidationModule,
  ],
  controllers: [
    PropertyController,
    AgentController,
    SavedQueryController,
    AmendmentController,
    SupersedeController,
    CurrentController,
    ConflictController,
  ],
  providers: [
    PropertyService,
    HubGateService,
    DeclareOntologyService,
    GlossaryService,
    RefResolverService,
    PageWriteService,
    TreeSyncService,
    LeonardoMcpTools,
    AgentService,
    SavedQueryService,
    AmendmentService,
    SupersedeService,
    OwnerService,
    EndedSchedulerService,
    ConflictService,
  ],
  exports: [
    PropertyService,
    HubGateService,
    RefResolverService,
    PageWriteService,
    TreeSyncService,
    LeonardoMcpTools,
    AgentService,
    GlossaryService,
    SavedQueryService,
    AmendmentService,
    SupersedeService,
    OwnerService,
  ],
})
export class LeonardoModule {}
