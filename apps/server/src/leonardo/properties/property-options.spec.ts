import { PropertyService } from './property.service';
import { PropertyDefinition } from './property.types';
import { BadRequestException } from '@nestjs/common';

function svc() {
  return new PropertyService(
    null as any,
    null as any,
    null as any,
    null as any,
    null as any,
    null as any,
    null as any,
    null as any,
    null as any,
  );
}

const kindDef: PropertyDefinition = {
  id: '1',
  workspaceId: 'w',
  key: 'kind',
  label: 'Kind',
  type: 'text',
  required: false,
  sortOrder: 0,
  options: ['page', 'decision', 'log'],
};

const tagsDef: PropertyDefinition = {
  id: '2',
  workspaceId: 'w',
  key: 'tags',
  label: 'Tags',
  type: 'text[]',
  required: false,
  sortOrder: 1,
  options: ['a', 'b'],
};

describe('property options validation', () => {
  it('rejects text value outside options', () => {
    const s = svc();
    expect(() =>
      s.validateAgainstSchema({ kind: 'concept' }, [kindDef], {}, true),
    ).toThrow(BadRequestException);
    try {
      s.validateAgainstSchema({ kind: 'concept' }, [kindDef], {}, true);
    } catch (e: any) {
      expect(e.getResponse().details.allowed).toEqual([
        'page',
        'decision',
        'log',
      ]);
    }
  });

  it('accepts text value in options', () => {
    const s = svc();
    const next = s.validateAgainstSchema(
      { kind: 'decision' },
      [kindDef],
      {},
      true,
    );
    expect(next.kind).toBe('decision');
  });

  it('rejects text[] item outside options', () => {
    const s = svc();
    expect(() =>
      s.validateAgainstSchema({ tags: ['a', 'z'] }, [tagsDef], {}, true),
    ).toThrow(BadRequestException);
  });

  it('accepts text[] items in options', () => {
    const s = svc();
    const next = s.validateAgainstSchema(
      { tags: ['a', 'b'] },
      [tagsDef],
      {},
      true,
    );
    expect(next.tags).toEqual(['a', 'b']);
  });
});
