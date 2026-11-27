import { Module } from '@nestjs/common';
import { PageAccessModule } from '../core/page/page-access/page-access.module';
import { PropertyController } from './properties/property.controller';
import { PropertyService } from './properties/property.service';
import { HubGateService } from './hub/hub-gate.service';

@Module({
  imports: [PageAccessModule],
  controllers: [PropertyController],
  providers: [PropertyService, HubGateService],
  exports: [PropertyService, HubGateService],
})
export class LeonardoModule {}
