import { diskIsFull, diskRatio, pickDiskPath } from './disk-rules';

describe('disk health', () => {
  it('treats 90 percent full as an alert and leaves a missing path alone', () => {
    expect(diskRatio(100, 20)).toBeCloseTo(0.8);
    expect(diskIsFull(0.8)).toBe(false);
    expect(diskIsFull(0.9)).toBe(true);
    expect(diskRatio(0, 0)).toBe(0);
    expect(pickDiskPath(['/missing', '/present'], (path) => path === '/present')).toBe(
      '/present',
    );
    expect(pickDiskPath(['/missing'], () => false)).toBeNull();
  });
});
