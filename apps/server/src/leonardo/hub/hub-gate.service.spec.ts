import { HubGateService } from './hub-gate.service';

describe('HubGateService.isAgentUser', () => {
  const svc = Object.create(HubGateService.prototype) as HubGateService;

  it('detects apiKey stamp', () => {
    expect(svc.isAgentUser({ apiKey: { id: 'k' } } as any)).toBe(true);
  });

  it('detects authType api_key', () => {
    expect(svc.isAgentUser({ authType: 'api_key' } as any)).toBe(true);
  });

  it('treats UI session as human', () => {
    expect(svc.isAgentUser({ id: 'u1' } as any)).toBe(false);
  });
});
