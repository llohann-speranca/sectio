// How full a filesystem is, and which path the health check should look at.
import { existsSync } from 'node:fs';

export const DISK_CANDIDATES = [
  '/srv/leonardo-wiki',
  '/app/data/storage',
  '/home/leonardo.data/var/leonardo-wiki',
];

export function diskRatio(blocks: number, free: number): number {
  if (!Number.isFinite(blocks) || blocks <= 0) return 0;
  const used = blocks - free;
  if (!Number.isFinite(used) || used <= 0) return 0;
  return used / blocks;
}

export function diskIsFull(usedRatio: number, alertPercent = 90): boolean {
  return usedRatio >= alertPercent / 100;
}

export function pickDiskPath(
  paths: string[],
  exists: (path: string) => boolean = existsSync,
): string | null {
  for (const path of paths) {
    if (path && exists(path)) return path;
  }
  return null;
}
