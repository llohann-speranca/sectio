import { statfs } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import {
  HealthIndicatorResult,
  HealthIndicatorService,
} from '@nestjs/terminus';
import {
  DISK_CANDIDATES,
  diskIsFull,
  diskRatio,
  pickDiskPath,
} from './disk-rules';

@Injectable()
export class DiskHealthIndicator {
  private readonly logger = new Logger(DiskHealthIndicator.name);

  constructor(private readonly healthIndicatorService: HealthIndicatorService) {}

  async pingCheck(key: string): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicatorService.check(key);
    const configured = process.env.WIKI_DISK_PATH?.trim();
    const path = pickDiskPath(configured ? [configured] : DISK_CANDIDATES);
    if (!path) return indicator.up();
    const alert = Number(process.env.WIKI_DISK_ALERT_PERCENT ?? '90');
    try {
      const stats = await statfs(path);
      const ratio = diskRatio(Number(stats.blocks), Number(stats.bfree));
      if (diskIsFull(ratio, Number.isFinite(alert) ? alert : 90)) {
        this.logger.error(`Wiki disk ${path} is ${Math.round(ratio * 100)}% full`);
        return indicator.down('The wiki disk is nearly full');
      }
      return indicator.up();
    } catch (err) {
      this.logger.warn(`Disk check skipped for ${path}: ${err}`);
      return indicator.up();
    }
  }
}
