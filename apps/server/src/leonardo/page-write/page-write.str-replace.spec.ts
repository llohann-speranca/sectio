import { PageWriteService } from './page-write.service';
import { LeonardoErrorCode } from '../errors';

describe('PageWriteService.strReplace', () => {
  const svc = new PageWriteService({} as any, {} as any);

  it('replaces a unique string', () => {
    const out = svc.strReplace('hello world', 'world', 'there');
    expect(out.body).toBe('hello there');
  });

  it('refuses missing match', () => {
    try {
      svc.strReplace('abc', 'zzz', 'x');
      fail('expected throw');
    } catch (err: any) {
      expect(err.getResponse().code).toBe(LeonardoErrorCode.NO_MATCH);
    }
  });

  it('refuses ambiguous match', () => {
    try {
      svc.strReplace('aa aa', 'aa', 'b');
      fail('expected throw');
    } catch (err: any) {
      expect(err.getResponse().code).toBe(LeonardoErrorCode.AMBIGUOUS_MATCH);
      expect(err.getResponse().details.count).toBe(2);
    }
  });

  it('handles multiline', () => {
    const body = 'line1\nfoo bar\nline3';
    const out = svc.strReplace(body, 'foo bar', 'baz');
    expect(out.body).toBe('line1\nbaz\nline3');
  });
});
